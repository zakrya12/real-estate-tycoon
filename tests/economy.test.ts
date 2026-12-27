import { describe, expect, it } from "vitest";
import { LOTS } from "../src/game/data";
import {
  BRANCHES, MISSIONS, buildCost, buyAuctionLand, buyEquipment, buyLand, claimMission, defaultDesign, hire, hireDepartment, listForSale, netWorth, newGame, openBranch,
  parseSave, propertyValue, rentOut, startBuild, takeLoan, tick, type GameState, type Result,
} from "../src/game/economy";

const ok = (r: Result) => {
  expect(r.message && r.ok, r.message).toBeTruthy();
  return r.state;
};
const rng = () => {
  let s = 7;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
};
const run = (s: GameState, until: (s: GameState) => boolean, max = 600) => {
  const r = rng();
  for (let i = 0; i < max && !until(s); i++) s = tick(s, r);
  expect(until(s)).toBe(true);
  return s;
};

describe("economy", () => {
  it("has 20 lots", () => expect(LOTS).toHaveLength(20));

  it("buy → build → sell makes a profit", () => {
    let s = newGame();
    const start = s.cash;
    s = ok(buyLand(s, "villa-0"));
    s = ok(startBuild(s, "villa-0", defaultDesign("villa")));
    s = run(s, (x) => x.lots["villa-0"].status === "ready");
    s = ok(listForSale(s, "villa-0", 1));
    s = run(s, (x) => x.lots["villa-0"].status === "sold");
    console.log("villa cycle: days", s.day, "cash", start, "->", s.cash, "xp", s.xp);
    expect(s.cash).toBeGreaterThan(start * 1.1);
    expect(s.stats.sold).toBe(1);
    expect(buyLand(s, "villa-0").ok).toBe(false);
  });

  it("renting produces income", () => {
    let s = newGame();
    s = ok(buyLand(s, "villa-1"));
    s = ok(startBuild(s, "villa-1", defaultDesign("villa")));
    s = run(s, (x) => x.lots["villa-1"].status === "ready");
    s = ok(rentOut(s, "villa-1", 1));
    const before = s.cash;
    const r = rng();
    for (let i = 0; i < 100; i++) s = tick(s, r);
    console.log("villa rent per 100 days (net):", s.cash - before);
    expect(s.cash).toBeGreaterThan(before);
  });

  it("locks towers and hotels by level and rejects invalid actions without mutating", () => {
    const s = newGame();
    expect(buyLand(s, "tower-0").ok).toBe(false);
    expect(buyLand(s, "hotel-0").ok).toBe(false);
    expect(startBuild(s, "villa-0", defaultDesign("villa")).ok).toBe(false);
    expect(takeLoan(s, 100_000_000).ok).toBe(false);
    expect(hire(s, -100).ok).toBe(false);
    expect(s.cash).toBe(newGame().cash);
  });

  it("can progress to a tower and a hotel", () => {
    let s = newGame();
    const r = rng();
    const claim = () => MISSIONS.forEach((m) => { const c = claimMission(s, m.id); if (c.ok) s = c.state; });
    const flip = (id: string) => {
      const zone = LOTS.find((l) => l.id === id)!.zone;
      const need = () => LOTS.find((l) => l.id === id)!.price * 1.35 + buildCost(s, zone, defaultDesign(zone));
      while (s.cash < need() && s.loan < 4_000_000) {
        const l = takeLoan(s, 1_000_000);
        if (!l.ok) break;
        s = l.state;
      }
      s = ok(buyLand(s, id));
      s = ok(startBuild(s, id, defaultDesign(zone)));
      while (s.lots[id].status === "building") s = tick(s, r);
      s = ok(listForSale(s, id, 1));
      while (s.lots[id].status === "listed") s = tick(s, r);
      claim();
      console.log(id, "day", s.day, "cash", Math.round(s.cash), "loan", s.loan, "xp", s.xp);
    };
    s = ok(buyEquipment(s, "excavator"));
    for (const id of ["villa-0", "villa-1", "villa-2", "villa-3", "villa-4", "tower-0", "tower-1", "hotel-0"]) flip(id);
    expect(s.stats.completed.hotel).toBe(1);
    expect(netWorth(s)).toBeGreaterThan(15_000_000);
  });

  it("premium amenities increase construction cost and property value", () => {
    const s = newGame();
    const basic = defaultDesign("villa");
    const premium = { ...basic, features: ["pool", "gym", "cinema", "spa", "restaurant", "rooftop", "security", "evcharger"] as const };
    expect(buildCost(s, "villa", premium as never)).toBeGreaterThan(buildCost(s, "villa", basic));
    const owned = ok(buyLand(s, "villa-2"));
    const withDesign = { ...owned, lots: { ...owned.lots, "villa-2": { ...owned.lots["villa-2"], design: premium as never, status: "ready" as const } } };
    const baseDesign = { ...owned, lots: { ...owned.lots, "villa-2": { ...owned.lots["villa-2"], design: basic, status: "ready" as const } } };
    expect(propertyValue(withDesign, "villa-2")).toBeGreaterThan(propertyValue(baseDesign, "villa-2"));
  });

  it("department upgrades are paid, persistent and affect operating costs", () => {
    let s = newGame();
    const before = s.cash;
    s = ok(hireDepartment(s, "engineering"));
    expect(s.departments.engineering).toBe(1);
    expect(s.cash).toBeLessThan(before);
    expect(parseSave(JSON.stringify(s))?.departments).toEqual(s.departments);
  });

  it("international branches unlock at company level and generate daily net revenue", () => {
    let s = { ...newGame(), xp: 5200, cash: 100_000_000 };
    const branch = BRANCHES.dubai;
    s = ok(openBranch(s, "dubai"));
    expect(s.branches).toContain("dubai");
    const before = s.cash;
    const next = tick(s, () => 0.5);
    expect(next.cash - before).toBeGreaterThan(0);
    expect(openBranch(next, "dubai").ok).toBe(false);
    expect(parseSave(JSON.stringify(s))?.branches).toContain("dubai");
    expect(branch.dailyIncome).toBeGreaterThan(branch.dailyCost);
  });

  it("land auction offers a discount and transfers the selected lot", () => {
    const s = newGame();
    const lotId = s.auction!.lotId;
    const before = s.cash;
    const next = ok(buyAuctionLand(s));
    expect(next.lots[lotId].status).toBe("owned");
    expect(next.cash).toBeGreaterThan(before - 1_000_000);
    expect(next.cash).toBeLessThan(before);
    expect(next.auction).toBeNull();
  });

  it("market events are generated and persisted", () => {
    let s = newGame();
    for (let i = 0; i < 18; i++) s = tick(s, () => 0.5);
    expect(s.marketEvent).not.toBeNull();
    expect(parseSave(JSON.stringify(s))?.marketEvent).toEqual(s.marketEvent);
  });

  it("save round-trips and rejects garbage", () => {
    let s = ok(buyLand(newGame(), "villa-2"));
    expect(parseSave(JSON.stringify(s))).toEqual(s);
    expect(parseSave("{bad")).toBeNull();
    expect(parseSave('{"version":2}')).toBeNull();
    expect(propertyValue(s, "villa-2")).toBeGreaterThan(0);
  });
});
