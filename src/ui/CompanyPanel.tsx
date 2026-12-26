import { useState } from "react";
import { EQUIPMENT, LOTS, MAX_WORKERS, UPGRADES, WORKER_HIRE, WORKER_WAGE, ZONE_LEVEL, type EquipmentId, type UpgradeId } from "../game/data";
import {
  MISSIONS, buildSpeed, buyEquipment, claimMission, hire, landPrice, level, loanLimit, money, netWorth, repayLoan,
  sellEquipment, takeLoan, upgrade, type GameState, type Result,
} from "../game/economy";
import { apply } from "../game/store";
import { cn } from "../utils/cn";
import { Bar, Button, Panel, Row } from "./common";

export type CompanyTab = "projects" | "company" | "equipment" | "missions";
export const TABS: [CompanyTab, string, string][] = [
  ["projects", "🏘️", "العقارات"],
  ["company", "🏢", "الشركة"],
  ["equipment", "🚜", "المعدات"],
  ["missions", "🎯", "المهام"],
];

const STATUS = { owned: "أرض فارغة", building: "قيد البناء", ready: "جاهز", listed: "معروض للبيع", rented: "مؤجّر", sold: "مُباع" };

export default function CompanyPanel({ tab, state, onClose, onToast, onSelectLot, onTab }: {
  tab: CompanyTab;
  state: GameState;
  onClose: () => void;
  onToast: (r: Result) => void;
  onSelectLot: (id: string) => void;
  onTab: (t: CompanyTab) => void;
}) {
  const run = (r: Result) => onToast(apply(r));
  const [filter, setFilter] = useState<"mine" | "market">(Object.keys(state.lots).length ? "mine" : "market");
  const list = LOTS.filter((l) => (filter === "mine" ? !!state.lots[l.id] : !state.lots[l.id]));

  return (
    <Panel title={TABS.find((t) => t[0] === tab)![2]} onClose={onClose}>
      <div className="grid grid-cols-4 gap-1">
        {TABS.map(([k, icon, name]) => (
          <Button key={k} variant={tab === k ? "primary" : "default"} onClick={() => onTab(k)} className="px-1 text-xs">{icon} {name}</Button>
        ))}
      </div>

      {tab === "projects" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Button variant={filter === "mine" ? "primary" : "default"} onClick={() => setFilter("mine")}>ممتلكاتي</Button>
            <Button variant={filter === "market" ? "primary" : "default"} onClick={() => setFilter("market")}>سوق الأراضي</Button>
          </div>
          {!list.length && <p className="text-center text-sm text-slate-400">لا توجد عقارات بعد.</p>}
          {list.map((l) => {
            const ls = state.lots[l.id];
            const locked = !ls && level(state.xp) < ZONE_LEVEL[l.zone];
            return (
              <button key={l.id} type="button" onClick={() => onSelectLot(l.id)} className="block w-full rounded-2xl bg-white/5 p-3 text-right hover:bg-white/10">
                <div className="flex justify-between text-sm font-semibold">
                  <span>{l.zone === "villa" ? "🏡" : l.zone === "tower" ? "🏙️" : "🏨"} {l.name}</span>
                  <span className={cn(ls ? "text-emerald-300" : "text-amber-300")}>{ls ? STATUS[ls.status] : locked ? `🔒 مستوى ${ZONE_LEVEL[l.zone]}` : money(landPrice(state, l.id))}</span>
                </div>
                {ls?.status === "building" && <div className="mt-2"><Bar value={ls.progress} /></div>}
              </button>
            );
          })}
        </>
      )}

      {tab === "company" && (
        <>
          <div className="space-y-1 rounded-2xl bg-white/5 p-3">
            <Row label="صافي الثروة" value={money(netWorth(state))} tone="good" />
            <Row label="السمعة" value={`${Math.round(state.reputation)} / 100`} />
            <Row label="عقارات مباعة" value={state.stats.sold} />
            <Row label="أرباح المبيعات" value={money(state.stats.profit)} />
            <Row label="إيجارات محصلة" value={money(state.stats.rentIncome)} />
          </div>
          <div>
            <p className="mb-1 text-sm text-slate-400">مؤشر أسعار السوق ({Math.round(state.market * 100)}%)</p>
            <svg viewBox="0 0 100 30" className="h-16 w-full rounded-xl bg-white/5" preserveAspectRatio="none">
              <polyline fill="none" stroke="#fbbf24" strokeWidth="1" vectorEffect="non-scaling-stroke"
                points={[...state.marketHistory, state.market].map((m, i, a) => `${(i / Math.max(1, a.length - 1)) * 100},${30 - ((m - 0.78) / 0.54) * 30}`).join(" ")} />
            </svg>
          </div>
          <div className="space-y-2 rounded-2xl bg-white/5 p-3">
            <Row label="القرض البنكي" value={`${money(state.loan)} / ${money(loanLimit(state))}`} tone={state.loan ? "bad" : undefined} />
            <p className="text-xs text-slate-400">فائدة 0.06% يومياً</p>
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => run(takeLoan(state, 1_000_000))}>اقترض مليون</Button>
              <Button disabled={!state.loan} onClick={() => run(repayLoan(state, 1_000_000))}>سدّد مليون</Button>
            </div>
          </div>
          <div className="space-y-2 rounded-2xl bg-white/5 p-3">
            <Row label="👷 العمال" value={`${state.workers} / ${MAX_WORKERS}`} />
            <Row label="الرواتب اليومية" value={money(state.workers * WORKER_WAGE)} />
            <Row label="سرعة البناء الحالية" value={`×${buildSpeed(state).toFixed(2)}`} />
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => run(hire(state, 4))}>وظّف 4 ({money(4 * WORKER_HIRE)})</Button>
              <Button disabled={state.workers < 4} onClick={() => run(hire(state, -4))}>استغنِ عن 4</Button>
            </div>
          </div>
          {(Object.keys(UPGRADES) as UpgradeId[]).map((k) => {
            const u = UPGRADES[k], lv = state.upgrades[k];
            return (
              <div key={k} className="flex items-center justify-between gap-2 rounded-2xl bg-white/5 p-3">
                <div>
                  <p className="text-sm font-semibold">{u.name} <span className="text-amber-300">{"★".repeat(lv)}{"☆".repeat(u.costs.length - lv)}</span></p>
                  <p className="text-xs text-slate-400">{u.desc}</p>
                </div>
                <Button disabled={lv >= u.costs.length || state.cash < u.costs[lv]} onClick={() => run(upgrade(state, k))}>
                  {lv >= u.costs.length ? "مكتمل" : money(u.costs[lv])}
                </Button>
              </div>
            );
          })}
          <div>
            <p className="mb-1 text-sm text-slate-400">سجل الأحداث</p>
            {state.log.slice(0, 8).map((l, i) => (
              <p key={i} className={cn("text-xs leading-6", l.kind === "bad" ? "text-rose-300" : "text-slate-300")}>يوم {l.day}: {l.text}</p>
            ))}
          </div>
        </>
      )}

      {tab === "equipment" && (
        <>
          <p className="text-xs text-slate-400">المعدات تسرّع البناء وتظهر في ساحة المعدات بالمدينة. البيع يسترد 60%.</p>
          {(Object.keys(EQUIPMENT) as EquipmentId[]).map((k) => {
            const e = EQUIPMENT[k];
            return (
              <div key={k} className="rounded-2xl bg-white/5 p-3">
                <div className="flex justify-between font-semibold"><span>{e.icon} {e.name}</span><span className="text-amber-300">×{state.equipment[k]}</span></div>
                <p className="text-xs text-slate-400">{e.desc} • سرعة +{Math.round(e.speed * 100)}% • صيانة {money(e.upkeep)}/يوم</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button variant="primary" disabled={state.cash < e.price} onClick={() => run(buyEquipment(state, k))}>شراء {money(e.price)}</Button>
                  <Button disabled={!state.equipment[k]} onClick={() => run(sellEquipment(state, k))}>بيع</Button>
                </div>
              </div>
            );
          })}
        </>
      )}

      {tab === "missions" &&
        [...MISSIONS].sort((a, b) => +state.claimed.includes(a.id) - +state.claimed.includes(b.id)).map((m) => {
          const v = m.value(state), done = v >= m.goal, claimed = state.claimed.includes(m.id);
          return (
            <div key={m.id} className={cn("rounded-2xl bg-white/5 p-3", claimed && "opacity-50")}>
              <p className="text-sm font-semibold">{claimed ? "✅" : done ? "🎁" : "🎯"} {m.title}</p>
              <p className="mb-2 text-xs text-slate-400">المكافأة: {money(m.reward)} + {m.xp} خبرة</p>
              {!claimed && <Bar value={v / m.goal} />}
              {done && !claimed && <Button variant="primary" className="mt-2 w-full" onClick={() => run(claimMission(state, m.id))}>استلم المكافأة</Button>}
            </div>
          );
        })}
    </Panel>
  );
}
