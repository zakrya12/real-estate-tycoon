import { useState } from "react";
import { EQUIPMENT, LOTS, MAX_WORKERS, UPGRADES, WORKER_HIRE, WORKER_WAGE, ZONE_LEVEL, lotById, type EquipmentId, type UpgradeId } from "../game/data";
import {
  BANKS, LOAN_TERMS, applyForBankLoan, repayBankLoan, BRANCHES, DEPARTMENTS, MISSIONS, buildSpeed, buyAuctionLand, buyEquipment, claimMission, hire, hireDepartment, openBranch, landPrice, level, money, netWorth,
  sellEquipment, upgrade, type BankId, type DepartmentId, type GameState, type Result,
} from "../game/economy";
import { apply } from "../game/store";
import { cn } from "../utils/cn";
import { Bar, Button, Panel, Row } from "./common";

export type CompanyTab = "projects" | "company" | "bank" | "equipment" | "missions" | "empire" | "auction";
export const TABS: [CompanyTab, string, string][] = [
  ["projects", "🏘️", "العقارات"],
  ["company", "🏢", "الشركة"],
  ["bank", "🏦", "البنوك"],
  ["equipment", "🚜", "المعدات"],
  ["missions", "🎯", "المهام"],
  ["empire", "🌍", "التوسع"],
  ["auction", "🔨", "المزاد"],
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
  const [bankId, setBankId] = useState<BankId>("riyadh");
  const [loanAmount, setLoanAmount] = useState("1000000");
  const [termYears, setTermYears] = useState<number>(5);
  const [signature, setSignature] = useState(state.company);
  const list = LOTS.filter((l) => (filter === "mine" ? !!state.lots[l.id] : !state.lots[l.id]));

  return (
    <Panel title={TABS.find((t) => t[0] === tab)![2]} onClose={onClose}>
      <div className="grid grid-cols-7 gap-1">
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
          {state.marketEvent && (
            <div className="rounded-2xl border border-amber-300/25 bg-amber-300/5 p-3">
              <p className="text-sm font-bold text-amber-200">📰 {state.marketEvent.title}</p>
              <p className="mt-1 text-xs text-slate-300">{state.marketEvent.description}</p>
              <p className="mt-1 text-[11px] text-slate-400">يستمر حتى اليوم {state.marketEvent.endsDay}</p>
            </div>
          )}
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


      {tab === "bank" && (
        <>
          <div className="rounded-2xl border border-amber-300/25 bg-gradient-to-br from-amber-400/10 to-transparent p-4">
            <p className="text-lg font-black text-amber-200">🏦 المركز المصرفي</p>
            <p className="mt-1 text-xs leading-5 text-slate-300">اختر بنكاً، وحدد مبلغ التمويل ومدته، ثم راجع عقد التمويل ووقّع الشيك إلكترونياً داخل اللعبة.</p>
            <Row label="النقد المتاح" value={money(state.cash)} />
            <Row label="إجمالي الدين" value={money(state.bankLoan?.balance ?? state.loan)} tone={state.loan ? "bad" : "good"} />
            <Row label="الحد الأعلى للقرض" value="200 مليار ر.س" />
          </div>
          {state.inJailUntilDay > state.day && (
            <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-3 text-rose-200">
              <b>🚔 أنت في السجن</b>
              <p className="mt-1 text-xs">باقي {state.inJailUntilDay - state.day} يوم من أيام اللعبة. لا يمكنك توقيع قرض جديد حتى انتهاء المدة.</p>
            </div>
          )}
          {state.bankLoan && state.bankLoan.balance > 0 ? (
            <div className="space-y-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/5 p-3">
              <p className="font-bold text-emerald-200">📄 عقد التمويل النشط</p>
              <Row label="البنك" value={BANKS[state.bankLoan.bankId as BankId]?.name ?? state.bankLoan.bankId} />
              <Row label="أصل القرض" value={money(state.bankLoan.principal)} />
              <Row label="المتبقي" value={money(state.bankLoan.balance)} tone="bad" />
              <Row label="الفائدة السنوية" value={(state.bankLoan.annualRate * 100).toFixed(2) + "%"} />
              <Row label="مدة العقد" value={state.bankLoan.termYears + " سنة"} />
              <Row label="القسط الشهري" value={money(state.bankLoan.monthlyPayment)} />
              <Row label="موعد القسط القادم" value={"يوم " + state.bankLoan.nextPaymentDay} />
              <Row label="الشيك الموقع" value={state.bankLoan.checkNo} />
              <Row label="التوقيع" value={state.bankLoan.signedBy} />
              <Row label="الأقساط المتعثرة" value={state.bankLoan.missedPayments + " / 3"} tone={state.bankLoan.missedPayments ? "bad" : undefined} />
              <div className="rounded-xl border border-white/10 bg-slate-950/70 p-3">
                <p className="text-center text-xs text-slate-400">سند سداد مبكر</p>
                <input aria-label="مبلغ السداد" type="number" min="1" max={state.bankLoan.balance} defaultValue={Math.min(state.bankLoan.balance, 1000000)} id="bank-repay-amount" className="mt-2 w-full rounded-lg border border-white/10 bg-white/10 px-3 py-2 text-white" />
                <Button className="mt-2 w-full" onClick={() => {
                  const el = document.getElementById("bank-repay-amount") as HTMLInputElement | null;
                  run(repayBankLoan(state, Number(el?.value ?? 0)));
                }}>💳 سداد المبلغ المحدد</Button>
                <Button variant="danger" className="mt-2 w-full" onClick={() => run(repayBankLoan(state, state.bankLoan!.balance))}>إغلاق القرض بالكامل • {money(state.bankLoan.balance)}</Button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <p className="text-sm font-bold text-white">اختر البنك</p>
                {(Object.entries(BANKS) as [BankId, typeof BANKS[BankId]][]).map(([id, bank]) => (
                  <button type="button" key={id} onClick={() => setBankId(id)} className={"w-full rounded-xl border p-3 text-right " + (bankId === id ? "border-amber-300/60 bg-amber-300/10" : "border-white/10 bg-white/5")}>
                    <b>{bank.name}</b>
                    <p className="mt-1 text-xs text-slate-400">فائدة سنوية {(bank.annualRate * 100).toFixed(2)}% • تمويل حتى {money(bank.max)}</p>
                  </button>
                ))}
              </div>
              <div className="space-y-3 rounded-2xl bg-white/5 p-3">
                <label className="block text-sm font-semibold">مبلغ القرض (من مليون إلى 200 مليار ريال)</label>
                <input type="number" min="1000000" max="200000000000" step="1000000" value={loanAmount} onChange={(e) => setLoanAmount(e.target.value)} className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-3 text-lg font-bold text-white" />
                <label className="block text-sm font-semibold">مدة السداد</label>
                <div className="grid grid-cols-5 gap-1">
                  {LOAN_TERMS.map((years) => <Button key={years} className="px-1" variant={termYears === years ? "primary" : "default"} onClick={() => setTermYears(years)}>{years}س</Button>)}
                </div>
                <label className="block text-sm font-semibold">الاسم والتوقيع الإلكتروني على الشيك</label>
                <input value={signature} onChange={(e) => setSignature(e.target.value)} maxLength={40} placeholder="اسم صاحب الشركة" className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-3 text-white" />
                <div className="rounded-xl border border-amber-300/30 bg-amber-300/5 p-3">
                  <p className="text-center text-xs font-bold text-amber-200">معاينة شيك مصرفي — غير قابل للتحويل</p>
                  <p className="mt-2 text-xs text-slate-300">المستفيد: {signature || "اسم صاحب الشركة"}</p>
                  <p className="mt-1 text-xl font-black text-white">{Number(loanAmount) > 0 ? money(Number(loanAmount)) : "أدخل مبلغ القرض"}</p>
                  <p className="mt-1 text-xs text-slate-400">البنك: {BANKS[bankId].name} • المدة: {termYears} سنة</p>
                  <p className="mt-3 border-t border-dashed border-amber-300/40 pt-2 text-left text-sm italic text-amber-200">{signature || "التوقيع الإلكتروني"}</p>
                </div>
                <p className="text-xs leading-5 text-slate-400">القسط يُخصم كل 30 يوماً داخل اللعبة. عند عدم توفر المبلغ لثلاثة أقساط متتالية، تتدخل الشرطة وتبدأ عقوبة سجن داخل اللعبة.</p>
                <Button variant="primary" className="w-full" disabled={Number(loanAmount) < 1000000 || Number(loanAmount) > BANKS[bankId].max || !Number.isFinite(Number(loanAmount)) || !signature.trim() || state.inJailUntilDay > state.day} onClick={() => run(applyForBankLoan(state, bankId, Number(loanAmount), termYears, signature))}>✍️ أوافق وأوقّع عقد القرض</Button>
              </div>
            </>
          )}
        </>
      )}

      {tab === "auction" && (
        <>
          <div className="rounded-2xl border border-amber-300/30 bg-gradient-to-br from-amber-400/10 to-transparent p-4">
            <p className="text-lg font-black text-amber-200">🔨 مزاد الأراضي الأسبوعي</p>
            <p className="mt-1 text-xs text-slate-300">فرصة لشراء أرض بسعر أقل من السوق. تتجدد العروض تلقائياً مع تقدم أيام اللعبة.</p>
          </div>
          {state.auction ? (() => {
            const lot = lotById(state.auction.lotId);
            const marketPrice = landPrice(state, lot.id);
            const auctionPrice = Math.round(marketPrice * (1 - state.auction.discount));
            return (
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/5 p-3">
                <div className="flex items-center justify-between">
                  <b>{lot.zone === "villa" ? "🏡" : lot.zone === "tower" ? "🏙️" : "🏨"} {lot.name}</b>
                  <span className="rounded-lg bg-emerald-400/15 px-2 py-1 text-xs text-emerald-300">خصم {Math.round(state.auction.discount * 100)}٪</span>
                </div>
                <p className="mt-2 text-xs text-slate-400">المساحة {lot.w} × {lot.d} م • ينتهي العرض في اليوم {state.auction.endsDay}</p>
                <div className="mt-3 flex items-center justify-between text-sm">
                  <span className="text-slate-400 line-through">{money(marketPrice)}</span>
                  <b className="text-lg text-emerald-300">{money(auctionPrice)}</b>
                </div>
                <Button variant="primary" className="mt-3 w-full" disabled={state.cash < auctionPrice || !!state.lots[lot.id]} onClick={() => run(buyAuctionLand(state))}>🏆 اشترِ عبر المزاد</Button>
              </div>
            );
          })() : <p className="rounded-xl bg-white/5 p-4 text-center text-sm text-slate-400">لا توجد أرض معروضة حالياً. سيظهر مزاد جديد قريباً.</p>}
        </>
      )}

      {tab === "empire" && (
        <>
          <div className="rounded-2xl border border-amber-300/20 bg-amber-300/5 p-3">
            <p className="text-sm font-bold text-amber-200">🌍 إمبراطورية الشركة</p>
            <p className="mt-1 text-xs text-slate-300">أدر الفروع الدولية وطوّر الأقسام المتخصصة. دخل الفروع ومصاريفها يُحتسب تلقائياً كل يوم داخل اقتصاد اللعبة.</p>
            <Row label="عدد الفروع" value={state.branches.length} />
            <Row label="دخل الفروع اليومي" value={money(state.branches.reduce((sum, id) => sum + (BRANCHES[id]?.dailyIncome ?? 0), 0))} tone="good" />
            <Row label="تكاليف الفروع اليومية" value={money(state.branches.reduce((sum, id) => sum + (BRANCHES[id]?.dailyCost ?? 0), 0))} />
          </div>
          <p className="text-sm font-bold text-white">🏙️ شبكة الفروع</p>
          <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/5 p-3">
            <div className="flex items-center justify-between"><b>🇸🇦 المقر الرئيسي — الرياض</b><span className="text-xs text-emerald-300">نشط</span></div>
            <p className="mt-1 text-xs text-slate-400">المركز الإداري للشركة وإدارة جميع المشاريع.</p>
          </div>
          {Object.entries(BRANCHES).map(([id, b]) => {
            const owned = state.branches.includes(id);
            const locked = level(state.xp) < b.requiredLevel;
            return (
              <div key={id} className="rounded-2xl bg-white/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <b className="text-sm">{id === "dubai" ? "🇦🇪" : id === "london" ? "🇬🇧" : "🇺🇸"} {b.name}</b>
                  <span className={owned ? "text-xs text-emerald-300" : "text-xs text-amber-300"}>{owned ? "مفتوح" : locked ? `مستوى ${b.requiredLevel}` : money(b.cost)}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{b.country} • دخل {money(b.dailyIncome)}/يوم • تشغيل {money(b.dailyCost)}/يوم</p>
                {!owned && <Button className="mt-2 w-full" disabled={locked || state.cash < b.cost} onClick={() => run(openBranch(state, id))}>{locked ? "ارفع مستوى الشركة لفتح الفرع" : `افتتاح الفرع • ${money(b.cost)}`}</Button>}
              </div>
            );
          })}
          <p className="mt-2 text-sm font-bold text-white">👥 الأقسام المتخصصة</p>
          <p className="text-xs text-slate-400">كل ترقية تزيد كفاءة الشركة، وتضيف راتباً يومياً للقسم.</p>
          {(Object.keys(DEPARTMENTS) as DepartmentId[]).map((id) => {
            const d = DEPARTMENTS[id], lv = state.departments[id];
            const cost = d.cost * (lv + 1);
            return (
              <div key={id} className="rounded-2xl bg-white/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <b className="text-sm">{d.icon} {d.name}</b>
                  <span className="text-xs text-amber-300">المستوى {lv}/{d.max}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{d.desc}</p>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                  <span>راتب يومي: {money(d.wage * lv)}</span>
                  <span>{lv >= d.max ? "مكتمل" : money(cost)}</span>
                </div>
                <Button className="mt-2 w-full" disabled={lv >= d.max || state.cash < cost} onClick={() => run(hireDepartment(state, id))}>{lv >= d.max ? "وصل للحد الأقصى" : "تطوير القسم"}</Button>
              </div>
            );
          })}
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
