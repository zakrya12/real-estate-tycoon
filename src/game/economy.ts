import {
  BUILD_BASE, EQUIPMENT, FEATURES, FLOOR_RANGE, LEVELS, LOTS, MAX_WORKERS, QUALITIES, START_CASH, UPGRADES,
  WORKER_HIRE, WORKER_WAGE, ZONE_LEVEL, lotById, type Design, type EquipmentId, type UpgradeId, type Zone,
} from "./data";

export type LotStatus = "owned" | "building" | "ready" | "listed" | "rented" | "sold";

export interface LotState {
  status: LotStatus;
  design?: Design;
  progress: number; // 0..1
  buildDays: number;
  invested: number;
  askFactor?: number;
  daysListed?: number;
  occupancy?: number;
  rentFactor?: number;
  earned: number;
}

export interface Stats {
  landBought: number;
  started: number;
  completed: Record<Zone, number>;
  sold: number;
  rented: number;
  rentIncome: number;
  profit: number;
}

export interface GameState {
  version: 1;
  company: string;
  cash: number;
  loan: number;
  bankLoan: { bankId: string; principal: number; balance: number; annualRate: number; termYears: number; issuedDay: number; nextPaymentDay: number; monthlyPayment: number; missedPayments: number; checkNo: string; signedBy: string } | null;
  inJailUntilDay: number;
  day: number;
  market: number;
  marketHistory: number[];
  reputation: number;
  xp: number;
  lots: Record<string, LotState>;
  equipment: Record<EquipmentId, number>;
  workers: number;
  upgrades: Record<UpgradeId, number>;
  claimed: string[];
  stats: Stats;
  log: { day: number; text: string; kind: "good" | "bad" | "info" }[];
  dailyNet: number;
  departments: { engineering: number; sales: number; finance: number; operations: number; legal: number };
  branches: string[];
  marketEvent: { id: string; title: string; description: string; marketShift: number; endsDay: number } | null;
  auction: { lotId: string; discount: number; endsDay: number } | null;
}

export interface Result {
  state: GameState;
  ok: boolean;
  message: string;
}

export function newGame(company = "شركتي العقارية"): GameState {
  return {
    version: 1,
    company,
    cash: START_CASH,
    loan: 0,
    bankLoan: null,
    inJailUntilDay: 0,
    day: 1,
    market: 1,
    marketHistory: [1],
    reputation: 50,
    xp: 0,
    lots: {},
    equipment: { excavator: 0, mixer: 0, crane: 0, bulldozer: 0 },
    workers: 8,
    upgrades: { architects: 0, marketing: 0, management: 0, procurement: 0 },
    claimed: [],
    stats: { landBought: 0, started: 0, completed: { villa: 0, tower: 0, hotel: 0 }, sold: 0, rented: 0, rentIncome: 0, profit: 0 },
    log: [{ day: 1, text: "مرحباً بك! ابدأ بشراء أرض سكنية.", kind: "info" }],
    dailyNet: 0,
    departments: { engineering: 0, sales: 0, finance: 0, operations: 0, legal: 0 },
    branches: ["riyadh"],
    marketEvent: null,
    auction: { lotId: "villa-7", discount: 0.14, endsDay: 8 },
  };
}

export const money = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1e6 ? (a / 1e6).toFixed(a >= 1e8 ? 0 : 2) + " م" : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e5 ? 0 : 1) + " ألف" : a.toFixed(0);
  return (n < 0 ? "-" : "") + s + " ر.س";
};

export const level = (xp: number) => LEVELS.filter((l) => xp >= l).length;

export const landPrice = (s: GameState, lotId: string) => Math.round(lotById(lotId).price * s.market);

export function defaultDesign(zone: Zone): Design {
  return { style: "modern", color: 0xf2efe8, floors: FLOOR_RANGE[zone][2], quality: "standard", features: [] };
}

export function buildCost(s: GameState, zone: Zone, d: Design) {
  const b = BUILD_BASE[zone];
  const feat = d.features.reduce((a, f) => a + FEATURES[f].cost, 0);
  return Math.round((b.fixed + b.perFloor * d.floors) * QUALITIES[d.quality].cost * (1 + feat) * (1 - 0.04 * s.upgrades.procurement));
}

export function buildDays(zone: Zone, d: Design) {
  const b = BUILD_BASE[zone];
  return Math.round((b.days + b.daysPerFloor * d.floors) * QUALITIES[d.quality].time);
}

/** Speed multiplier from workforce and equipment, shared by all active sites */
export function buildSpeed(s: GameState) {
  const active = Math.max(1, Object.values(s.lots).filter((l) => l.status === "building").length);
  const workerFactor = Math.min(2, Math.max(0.25, s.workers / (active * 8)));
  const equip = (Object.keys(EQUIPMENT) as EquipmentId[]).reduce(
    (a, k) => a + EQUIPMENT[k].speed * Math.min(1, s.equipment[k] / active), 0);
  return workerFactor * (1 + equip + (s.departments?.engineering ?? 0) * 0.045);
}

/** Market value of the land plus finished building */
export function propertyValue(s: GameState, lotId: string) {
  const lot = lotById(lotId);
  const ls = s.lots[lotId];
  if (!ls?.design) return landPrice(s, lotId);
  const d = ls.design;
  const b = BUILD_BASE[lot.zone];
  const feat = d.features.reduce((a, f) => a + FEATURES[f].value, 0);
  const construction = (b.fixed + b.perFloor * d.floors) * QUALITIES[d.quality].value * (1 + feat) * b.margin;
  const rep = 0.92 + s.reputation / 600;
  return Math.round((lot.price * 1.1 + construction) * s.market * rep * (1 + 0.04 * s.upgrades.architects));
}

export function dailyRent(s: GameState, lotId: string) {
  const lot = lotById(lotId);
  const ls = s.lots[lotId];
  if (!ls?.design) return 0;
  const yieldRate = lot.zone === "villa" ? 0.0034 : lot.zone === "tower" ? 0.0043 : 0.0056;
  const gross = propertyValue(s, lotId) * yieldRate * (ls.rentFactor ?? 1) * (ls.occupancy ?? 0);
  return Math.round(gross * (1 + 0.06 * s.upgrades.management));
}

export function netWorth(s: GameState) {
  let v = s.cash - s.loan;
  for (const [id, l] of Object.entries(s.lots)) {
    if (l.status === "sold") continue;
    if (l.status === "owned") v += landPrice(s, id);
    else if (l.status === "building") v += landPrice(s, id) + l.invested * l.progress;
    else v += propertyValue(s, id);
  }
  for (const k of Object.keys(EQUIPMENT) as EquipmentId[]) v += s.equipment[k] * EQUIPMENT[k].price * 0.6;
  return Math.round(v);
}

export const loanLimit = (_s: GameState) => 200_000_000_000;
export const BANKS = {
  riyadh: { name: "بنك الرياض التجاري", annualRate: 0.075, max: 200_000_000_000 },
  national: { name: "البنك الوطني للاستثمار", annualRate: 0.068, max: 150_000_000_000 },
  almadar: { name: "بنك المدار العقاري", annualRate: 0.082, max: 200_000_000_000 },
} as const;
export type BankId = keyof typeof BANKS;
export const LOAN_TERMS = [1, 5, 10, 15, 20] as const;
export function monthlyInstallment(principal: number, annualRate: number, years: number) {
  const months = years * 12, rate = annualRate / 12;
  return Math.round(principal * rate / (1 - Math.pow(1 + rate, -months)));
}
export const applyForBankLoan = (state: GameState, bankId: BankId, amount: number, years: number, signedBy: string) =>
  act(state, (s) => {
    const bank = BANKS[bankId];
    if (!bank) return { error: "البنك غير متاح" };
    if (s.inJailUntilDay > s.day) return { error: "لا يمكنك توقيع عقد قرض أثناء وجودك في السجن" };
    if (s.bankLoan && s.bankLoan.balance > 0) return { error: "يجب تسوية القرض الحالي قبل طلب قرض جديد" };
    if (!Number.isFinite(amount) || amount < 1_000_000 || amount > bank.max) return { error: "مبلغ القرض يجب أن يكون بين مليون و200 مليار ريال" };
    if (!(LOAN_TERMS as readonly number[]).includes(years)) return { error: "اختر مدة 1 أو 5 أو 10 أو 15 أو 20 سنة" };
    if (!signedBy.trim()) return { error: "وقّع الشيك باسم صاحب الشركة" };
    const payment = monthlyInstallment(amount, bank.annualRate, years);
    const serial = String(s.day).padStart(5, "0") + "-" + String(Math.floor((s.xp + s.cash) % 99999)).padStart(5, "0");
    s.bankLoan = { bankId, principal: amount, balance: amount, annualRate: bank.annualRate, termYears: years, issuedDay: s.day, nextPaymentDay: s.day + 30, monthlyPayment: payment, missedPayments: 0, checkNo: "RET-" + serial, signedBy: signedBy.trim() };
    s.loan = amount;
    s.cash += amount;
    return "وافق " + bank.name + " على قرض " + money(amount) + " لمدة " + years + " سنة. تم توقيع الشيك رقم " + s.bankLoan.checkNo;
  });
export const repayBankLoan = (state: GameState, amount: number) =>
  act(state, (s) => {
    if (!s.bankLoan || s.bankLoan.balance <= 0) return { error: "لا يوجد قرض بنكي قائم" };
    if (!Number.isFinite(amount) || amount <= 0) return { error: "أدخل مبلغ سداد صحيحاً" };
    const paid = Math.min(Math.floor(amount), s.bankLoan.balance);
    if (s.cash < paid) return { error: "الرصيد النقدي لا يكفي للسداد" };
    s.cash -= paid;
    s.bankLoan.balance -= paid;
    s.loan = s.bankLoan.balance;
    s.bankLoan.missedPayments = 0;
    return "سددت " + money(paid) + " من القرض";
  });

function addLog(s: GameState, text: string, kind: "good" | "bad" | "info" = "info") {
  s.log = [{ day: s.day, text, kind }, ...s.log].slice(0, 30);
}

function act(state: GameState, fn: (s: GameState) => string | { error: string }): Result {
  const s = structuredClone(state);
  const r = fn(s);
  if (typeof r !== "string") return { state, ok: false, message: r.error };
  addLog(s, r, "good");
  return { state: s, ok: true, message: r };
}

export const buyLand = (state: GameState, lotId: string) =>
  act(state, (s) => {
    const cur = s.lots[lotId];
    if (cur && cur.status !== "sold") return { error: "الأرض مملوكة بالفعل" };
    if (cur?.status === "sold") return { error: "تم بيع هذا العقار لعميل" };
    const lot = lotById(lotId);
    if (level(s.xp) < ZONE_LEVEL[lot.zone]) return { error: `تحتاج مستوى الشركة ${ZONE_LEVEL[lot.zone]}` };
    const price = landPrice(s, lotId);
    if (s.cash < price) return { error: "السيولة غير كافية" };
    s.cash -= price;
    s.lots[lotId] = { status: "owned", progress: 0, buildDays: 0, invested: price, earned: 0 };
    s.stats.landBought++;
    s.xp += 20;
    return `اشتريت ${lot.name} بمبلغ ${money(price)}`;
  });

export const startBuild = (state: GameState, lotId: string, design: Design) =>
  act(state, (s) => {
    const ls = s.lots[lotId];
    const lot = lotById(lotId);
    if (!ls || ls.status !== "owned") return { error: "يجب امتلاك أرض فارغة" };
    const [min, max] = FLOOR_RANGE[lot.zone];
    if (design.floors < min || design.floors > max) return { error: "عدد الأدوار غير مسموح" };
    const cost = buildCost(s, lot.zone, design);
    if (s.cash < cost) return { error: "السيولة غير كافية، جرّب قرضاً بنكياً" };
    s.cash -= cost;
    s.lots[lotId] = { ...ls, status: "building", design: structuredClone(design), progress: 0, buildDays: buildDays(lot.zone, design), invested: ls.invested + cost };
    s.stats.started++;
    s.xp += 20;
    return `بدأ البناء في ${lot.name}`;
  });

export const listForSale = (state: GameState, lotId: string, askFactor: number) =>
  act(state, (s) => {
    const ls = s.lots[lotId];
    if (!ls || (ls.status !== "ready" && ls.status !== "rented")) return { error: "العقار غير جاهز" };
    Object.assign(ls, { status: "listed", askFactor, daysListed: 0, occupancy: 0 });
    return `عُرض العقار للبيع بسعر ${money(propertyValue(s, lotId) * askFactor)}`;
  });

export const rentOut = (state: GameState, lotId: string, rentFactor: number) =>
  act(state, (s) => {
    const ls = s.lots[lotId];
    if (!ls || (ls.status !== "ready" && ls.status !== "listed" && ls.status !== "rented")) return { error: "العقار غير جاهز" };
    if (ls.status !== "rented") {
      ls.occupancy = 0.15;
      s.stats.rented++;
    }
    ls.status = "rented";
    ls.rentFactor = rentFactor;
    return lotById(lotId).zone === "hotel" ? "افتُتح الفندق للنزلاء" : "عُرض العقار للإيجار";
  });

export const cancelListing = (state: GameState, lotId: string) =>
  act(state, (s) => {
    const ls = s.lots[lotId];
    if (!ls || (ls.status !== "listed" && ls.status !== "rented")) return { error: "لا يوجد عرض" };
    ls.status = "ready";
    ls.occupancy = 0;
    return "تم إلغاء العرض";
  });

export const sellLand = (state: GameState, lotId: string) =>
  act(state, (s) => {
    const ls = s.lots[lotId];
    if (!ls || ls.status !== "owned") return { error: "لا يمكن بيع هذه الأرض" };
    const price = Math.round(landPrice(s, lotId) * 0.95);
    s.cash += price;
    delete s.lots[lotId];
    return `بعت الأرض بمبلغ ${money(price)}`;
  });

export const buyEquipment = (state: GameState, id: EquipmentId) =>
  act(state, (s) => {
    const e = EQUIPMENT[id];
    if (s.cash < e.price) return { error: "السيولة غير كافية" };
    if (s.equipment[id] >= 5) return { error: "وصلت الحد الأقصى" };
    s.cash -= e.price;
    s.equipment[id]++;
    return `اشتريت ${e.name}`;
  });

export const sellEquipment = (state: GameState, id: EquipmentId) =>
  act(state, (s) => {
    if (s.equipment[id] <= 0) return { error: "لا تملك هذه المعدة" };
    s.equipment[id]--;
    s.cash += EQUIPMENT[id].price * 0.6;
    return `بعت ${EQUIPMENT[id].name}`;
  });

export const hire = (state: GameState, n: number) =>
  act(state, (s) => {
    const next = s.workers + n;
    if (next < 0 || next > MAX_WORKERS) return { error: "عدد العمال خارج الحدود" };
    if (n > 0 && s.cash < n * WORKER_HIRE) return { error: "السيولة غير كافية" };
    if (n > 0) s.cash -= n * WORKER_HIRE;
    s.workers = next;
    return n > 0 ? `وظّفت ${n} عمال` : `استغنيت عن ${-n} عمال`;
  });

export const upgrade = (state: GameState, id: UpgradeId) =>
  act(state, (s) => {
    const u = UPGRADES[id];
    const lv = s.upgrades[id];
    if (lv >= u.costs.length) return { error: "أعلى مستوى" };
    if (s.cash < u.costs[lv]) return { error: "السيولة غير كافية" };
    s.cash -= u.costs[lv];
    s.upgrades[id]++;
    s.xp += 40;
    return `طوّرت ${u.name} إلى المستوى ${lv + 1}`;
  });

export const takeLoan = (state: GameState, amount: number) =>
  act(state, (s) => {
    if (s.loan + amount > loanLimit(s)) return { error: "تجاوزت الحد الائتماني" };
    s.loan += amount;
    s.cash += amount;
    return `حصلت على قرض ${money(amount)}`;
  });

export const repayLoan = (state: GameState, amount: number) =>
  act(state, (s) => {
    const a = Math.min(amount, s.loan);
    if (a <= 0) return { error: "لا يوجد قرض" };
    if (s.cash < a) return { error: "السيولة غير كافية" };
    s.cash -= a;
    s.loan -= a;
    return `سددت ${money(a)}`;
  });

// ---------------- Company departments and international branches ----------------
export type DepartmentId = keyof GameState["departments"];
export const DEPARTMENTS: Record<DepartmentId, { name: string; icon: string; desc: string; cost: number; wage: number; max: number }> = {
  engineering: { name: "الهندسة والتصميم", icon: "📐", desc: "تسرّع إنجاز المشاريع وتزيد جودة التطوير.", cost: 260_000, wage: 1_650, max: 5 },
  sales: { name: "المبيعات والتسويق", icon: "🤝", desc: "ترفع فرص البيع والإشغال وتحسن التفاوض.", cost: 220_000, wage: 1_450, max: 5 },
  finance: { name: "الإدارة المالية", icon: "📊", desc: "تقلل تكلفة فوائد القروض.", cost: 300_000, wage: 1_800, max: 5 },
  operations: { name: "التشغيل والصيانة", icon: "⚙️", desc: "تخفض مصروفات تشغيل العقارات والمعدات.", cost: 240_000, wage: 1_500, max: 5 },
  legal: { name: "الشؤون القانونية", icon: "⚖️", desc: "تحسن قيمة الصفقات وسمعة الشركة.", cost: 280_000, wage: 1_600, max: 5 },
};
export const BRANCHES: Record<string, { name: string; city: string; country: string; cost: number; dailyIncome: number; dailyCost: number; requiredLevel: number }> = {
  dubai: { name: "فرع دبي", city: "دبي", country: "الإمارات", cost: 12_000_000, dailyIncome: 34_000, dailyCost: 9_000, requiredLevel: 4 },
  london: { name: "فرع لندن", city: "لندن", country: "المملكة المتحدة", cost: 26_000_000, dailyIncome: 68_000, dailyCost: 21_000, requiredLevel: 6 },
  newyork: { name: "فرع نيويورك", city: "نيويورك", country: "الولايات المتحدة", cost: 38_000_000, dailyIncome: 92_000, dailyCost: 31_000, requiredLevel: 7 },
};
export const hireDepartment = (state: GameState, id: DepartmentId) =>
  act(state, (s) => {
    const role = DEPARTMENTS[id];
    if ((s.departments?.[id] ?? 0) >= role.max) return { error: "وصل القسم إلى الحد الأقصى" };
    const cost = role.cost * ((s.departments?.[id] ?? 0) + 1);
    if (s.cash < cost) return { error: "السيولة غير كافية لتوظيف القسم" };
    s.cash -= cost;
    s.departments[id] = (s.departments[id] ?? 0) + 1;
    s.xp += 25;
    return `تم توسيع قسم ${role.name} إلى المستوى ${s.departments[id]}`;
  });
export const openBranch = (state: GameState, id: string) =>
  act(state, (s) => {
    const branch = BRANCHES[id];
    if (!branch) return { error: "الفرع غير متاح" };
    if (s.branches?.includes(id)) return { error: "هذا الفرع مفتوح بالفعل" };
    if (level(s.xp) < branch.requiredLevel) return { error: `تحتاج مستوى الشركة ${branch.requiredLevel}` };
    if (s.cash < branch.cost) return { error: "السيولة غير كافية لافتتاح الفرع" };
    s.cash -= branch.cost;
    s.branches = [...(s.branches ?? ["riyadh"]), id];
    s.xp += 180;
    s.reputation = Math.min(100, s.reputation + 3);
    return `تم افتتاح ${branch.name} بنجاح`;
  });

export const buyAuctionLand = (state: GameState) =>
  act(state, (s) => {
    const offer = s.auction;
    if (!offer || offer.endsDay < s.day) return { error: "انتهى المزاد، انتظر العرض التالي" };
    const lot = LOTS.find((item) => item.id === offer.lotId);
    if (!lot || s.lots[lot.id]) return { error: "الأرض لم تعد متاحة في المزاد" };
    if (level(s.xp) < ZONE_LEVEL[lot.zone]) return { error: `تحتاج مستوى الشركة ${ZONE_LEVEL[lot.zone]}` };
    const price = Math.round(landPrice(s, lot.id) * (1 - offer.discount));
    if (s.cash < price) return { error: "السيولة غير كافية للفوز بالمزاد" };
    s.cash -= price;
    s.lots[lot.id] = { status: "owned", progress: 0, buildDays: 0, invested: price, earned: 0 };
    s.stats.landBought++;
    s.xp += 25;
    s.auction = null;
    return `فزت بالمزاد على ${lot.name} بخصم ${Math.round(offer.discount * 100)}٪`;
  });

// ---------------- Missions ----------------
export interface Mission {
  id: string;
  title: string;
  reward: number;
  xp: number;
  goal: number;
  value: (s: GameState) => number;
}

export const MISSIONS: Mission[] = [
  { id: "land", title: "اشترِ أول قطعة أرض", reward: 100_000, xp: 20, goal: 1, value: (s) => s.stats.landBought },
  { id: "start", title: "صمّم وابدأ أول مشروع بناء", reward: 120_000, xp: 30, goal: 1, value: (s) => s.stats.started },
  { id: "villa", title: "أكمل بناء أول فيلا", reward: 200_000, xp: 80, goal: 1, value: (s) => s.stats.completed.villa },
  { id: "sell", title: "بع أول عقار مبني", reward: 250_000, xp: 60, goal: 1, value: (s) => s.stats.sold },
  { id: "rent", title: "أجّر عقاراً", reward: 150_000, xp: 40, goal: 1, value: (s) => s.stats.rented },
  { id: "equip", title: "امتلك معدتين ثقيلتين", reward: 200_000, xp: 50, goal: 2, value: (s) => Object.values(s.equipment).reduce((a, b) => a + b, 0) },
  { id: "workers", title: "وظّف 16 عاملاً", reward: 100_000, xp: 30, goal: 16, value: (s) => s.workers },
  { id: "tower", title: "ابنِ أول برج", reward: 800_000, xp: 150, goal: 1, value: (s) => s.stats.completed.tower },
  { id: "rentinc", title: "اجمع 3 ملايين من الإيجارات", reward: 600_000, xp: 120, goal: 3_000_000, value: (s) => s.stats.rentIncome },
  { id: "hotel", title: "ابنِ أول فندق", reward: 1_500_000, xp: 250, goal: 1, value: (s) => s.stats.completed.hotel },
  { id: "tycoon", title: "صافي ثروة 60 مليون", reward: 5_000_000, xp: 500, goal: 60_000_000, value: netWorth },
];

export const claimMission = (state: GameState, id: string) =>
  act(state, (s) => {
    const m = MISSIONS.find((x) => x.id === id);
    if (!m || s.claimed.includes(id) || m.value(s) < m.goal) return { error: "المهمة غير مكتملة" };
    s.claimed.push(id);
    s.cash += m.reward;
    s.xp += m.xp;
    return `أنجزت المهمة: ${m.title} (+${money(m.reward)})`;
  });

// ---------------- Daily simulation ----------------
export function tick(state: GameState, rng: () => number = Math.random): GameState {
  const s = structuredClone(state);
  s.day++;
  if (s.marketEvent && s.marketEvent.endsDay < s.day) s.marketEvent = null;
  if (!s.marketEvent && s.day % 18 === 0 && rng() < 0.65) {
    const events = [
      { id: "boom", title: "طفرة استثمارية", description: "ارتفاع الطلب على العقارات والمشاريع الجديدة.", marketShift: 0.018 },
      { id: "tourism", title: "موسم سياحي نشط", description: "زيادة الإقبال على الفنادق والعقارات الفاخرة.", marketShift: 0.012 },
      { id: "slowdown", title: "تباطؤ السوق", description: "انخفاض مؤقت في حركة البيع والشراء.", marketShift: -0.016 },
      { id: "infrastructure", title: "مشاريع بنية تحتية", description: "تحسن جاذبية المناطق القريبة من الخدمات.", marketShift: 0.01 },
    ];
    const event = events[Math.floor(rng() * events.length)];
    s.marketEvent = { ...event, endsDay: s.day + 9 };
    addLog(s, `📰 حدث السوق: ${event.title}`, "info");
  }
  if (!s.auction || s.auction.endsDay < s.day || s.lots[s.auction.lotId]) {
    const available = LOTS.filter((lot) => !s.lots[lot.id] && level(s.xp) >= ZONE_LEVEL[lot.zone]);
    const lot = available.length ? available[Math.floor(rng() * available.length)] : null;
    s.auction = lot ? { lotId: lot.id, discount: 0.08 + rng() * 0.14, endsDay: s.day + 6 } : null;
  }
  // market random walk with mean reversion
  s.market = Math.min(1.3, Math.max(0.8, s.market + (rng() - 0.5) * 0.025 + (1 - s.market) * 0.02 + (s.marketEvent?.marketShift ?? 0)));
  if (s.day % 5 === 0) s.marketHistory = [...s.marketHistory, s.market].slice(-30);

  let income = 0;
  let expenses = s.workers * WORKER_WAGE;

  if (s.bankLoan && s.bankLoan.balance > 0 && s.day >= s.bankLoan.nextPaymentDay) {
    s.bankLoan.balance = Math.round(s.bankLoan.balance * (1 + s.bankLoan.annualRate / 12));
    const due = Math.min(s.bankLoan.monthlyPayment, s.bankLoan.balance);
    if (s.cash >= due) {
      s.cash -= due;
      s.bankLoan.balance = Math.max(0, s.bankLoan.balance - due);
      s.bankLoan.missedPayments = 0;
      s.bankLoan.nextPaymentDay += 30;
      addLog(s, "🏦 تم خصم القسط الشهري " + money(due) + " بنجاح.", "info");
    } else {
      s.bankLoan.missedPayments += 1;
      s.bankLoan.nextPaymentDay += 30;
      addLog(s, "⚠️ تعثر سداد القسط رقم " + s.bankLoan.missedPayments + ". أمهلك البنك 30 يوماً.", "bad");
      if (s.bankLoan.missedPayments >= 3) {
        const jailDays = Math.min(90, 15 + s.bankLoan.missedPayments * 15);
        s.inJailUntilDay = s.day + jailDays;
        s.reputation = Math.max(0, s.reputation - 18);
        addLog(s, "🚔 حضرت الشرطة وتم توقيفك بسبب التعثر. مدة السجن داخل اللعبة " + jailDays + " يوماً.", "bad");
        s.bankLoan.missedPayments = 0;
      }
    }
    s.loan = s.bankLoan.balance;
  }
  if (s.inJailUntilDay > 0 && s.day >= s.inJailUntilDay) {
    s.inJailUntilDay = 0;
    addLog(s, "🔓 انتهت مدة السجن وعدت إلى إدارة إمبراطوريتك.", "good");
  }

  for (const id of Object.keys(DEPARTMENTS) as DepartmentId[]) expenses += (s.departments?.[id] ?? 0) * DEPARTMENTS[id].wage;
  for (const id of s.branches ?? []) { const b = BRANCHES[id]; if (b) { income += b.dailyIncome; expenses += b.dailyCost; } }
  for (const k of Object.keys(EQUIPMENT) as EquipmentId[]) expenses += s.equipment[k] * EQUIPMENT[k].upkeep;
  if (!s.bankLoan) expenses += Math.round(s.loan * Math.max(0.0003, 0.0006 - (s.departments?.finance ?? 0) * 0.000055));

  const speed = buildSpeed(s);
  for (const lot of LOTS) {
    const ls = s.lots[lot.id];
    if (!ls) continue;
    if (ls.status === "building") {
      ls.progress = Math.min(1, ls.progress + speed / ls.buildDays);
      if (ls.progress >= 1) {
        ls.status = "ready";
        s.stats.completed[lot.zone]++;
        s.xp += lot.zone === "villa" ? 80 : lot.zone === "tower" ? 200 : 300;
        s.reputation = Math.min(100, s.reputation + (ls.design!.quality === "elite" ? 6 : ls.design!.quality === "luxury" ? 4 : 2));
        addLog(s, `🎉 اكتمل البناء في ${lot.name}`, "good");
      }
    } else if (ls.status === "listed") {
      ls.daysListed = (ls.daysListed ?? 0) + 1;
      const ask = ls.askFactor ?? 1;
      const chance = Math.max(0.01, (0.16 - (ask - 1) * 0.7) * (1 + 0.3 * s.upgrades.marketing + (s.departments?.sales ?? 0) * 0.08) * (0.6 + s.reputation / 125));
      if (ls.daysListed >= 2 && (rng() < chance || (ls.daysListed > 45 && ask <= 1))) {
        const price = Math.round(propertyValue(s, lot.id) * ask * (1 + (s.departments?.legal ?? 0) * 0.012));
        const profit = price + ls.earned - ls.invested;
        s.cash += price;
        s.stats.sold++;
        s.stats.profit += profit;
        s.xp += 60;
        s.reputation = Math.min(100, s.reputation + 1);
        ls.status = "sold";
        addLog(s, `💰 بيع ${lot.name} بـ ${money(price)} (ربح ${money(profit)})`, "good");
      }
    } else if (ls.status === "rented") {
      const factor = ls.rentFactor ?? 1;
      const target = Math.min(1, Math.max(0.1, 0.9 - (factor - 1) * 1.6 + (s.reputation - 50) / 250 + s.upgrades.marketing * 0.03 + (s.departments?.sales ?? 0) * 0.018));
      const occ = ls.occupancy ?? 0;
      ls.occupancy = Math.min(1, Math.max(0, occ + (target - occ) * (0.08 + 0.02 * s.upgrades.marketing) + (rng() - 0.5) * 0.02));
      const rent = dailyRent(s, lot.id);
      const upkeep = Math.round(propertyValue(s, lot.id) * 0.00025 * Math.max(0.65, 1 - (s.departments?.operations ?? 0) * 0.07));
      income += rent;
      expenses += upkeep;
      ls.earned += rent - upkeep;
      s.stats.rentIncome += rent;
    }
  }

  s.dailyNet = income - expenses;
  s.cash += s.dailyNet;
  if (s.cash < 0) {
    // overdraft becomes debt and hurts reputation
    s.loan += -s.cash;
    s.cash = 0;
    if (s.day % 5 === 0) {
      s.reputation = Math.max(0, s.reputation - 1);
      addLog(s, "⚠️ عجز في السيولة! أُضيف إلى القرض", "bad");
    }
  }
  return s;
}

// ---------------- Persistence ----------------
export function parseSave(raw: string): GameState | null {
  try {
    const d = JSON.parse(raw);
    if (!d || d.version !== 1 || typeof d.cash !== "number" || !Number.isFinite(d.cash) || typeof d.lots !== "object") return null;
    const base = newGame();
    const lots = Object.fromEntries(Object.entries(d.lots as Record<string, LotState>).filter(([id]) => LOTS.some((l) => l.id === id)));
    return {
      ...base, ...d, lots,
      bankLoan: d.bankLoan && typeof d.bankLoan.balance === "number" ? d.bankLoan : null,
      inJailUntilDay: Number.isFinite(d.inJailUntilDay) ? d.inJailUntilDay : 0,
      departments: { ...base.departments, ...d.departments },
      marketEvent: d.marketEvent && typeof d.marketEvent.title === "string" ? d.marketEvent : null,
      auction: d.auction && LOTS.some((lot) => lot.id === d.auction.lotId) ? d.auction : base.auction,
      branches: Array.isArray(d.branches) ? [...new Set(["riyadh", ...d.branches.filter((id: string) => id in BRANCHES)])] : base.branches,
      equipment: { ...base.equipment, ...d.equipment },
      upgrades: { ...base.upgrades, ...d.upgrades },
      stats: { ...base.stats, ...d.stats, completed: { ...base.stats.completed, ...d.stats?.completed } },
    };
  } catch {
    return null;
  }
}
