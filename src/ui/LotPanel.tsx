import { useEffect, useState } from "react";
import { COLORS, FEATURES, FLOOR_RANGE, QUALITIES, STYLES, ZONE_LEVEL, ZONE_NAMES, lotById, type Design, type FeatureId, type Quality, type Style } from "../game/data";
import {
  buildCost, buildDays, buildSpeed, buyLand, cancelListing, dailyRent, defaultDesign, landPrice, level, listForSale, money,
  propertyValue, rentOut, sellLand, startBuild, type GameState, type Result,
} from "../game/economy";
import { apply } from "../game/store";
import { cn } from "../utils/cn";
import { Bar, Button, Panel, Row } from "./common";

interface Props {
  lotId: string;
  state: GameState;
  onClose: () => void;
  onToast: (r: Result) => void;
  onPreview: (design: Design | null) => void;
  onTravel: () => void;
}

export default function LotPanel({ lotId, state, onClose, onToast, onPreview, onTravel }: Props) {
  const lot = lotById(lotId);
  const ls = state.lots[lotId];
  const [design, setDesign] = useState<Design>(() => defaultDesign(lot.zone));
  const designing = ls?.status === "owned";
  const run = (r: Result) => onToast(apply(r));
  const designKey = JSON.stringify(design);

  useEffect(() => {
    onPreview(designing ? JSON.parse(designKey) : null);
  }, [designing, designKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<Design>) => setDesign((d) => ({ ...d, ...p }));
  const [minF, maxF] = FLOOR_RANGE[lot.zone];
  const cost = buildCost(state, lot.zone, design);
  const projected = propertyValue({ ...state, lots: { ...state.lots, [lotId]: { status: "ready", design, progress: 1, buildDays: 0, invested: 0, earned: 0 } } }, lotId);

  return (
    <Panel title={<>{lot.name} <span className="text-xs font-normal text-amber-300">• {ZONE_NAMES[lot.zone]}</span></>} onClose={onClose}>
      <Button onClick={onTravel} className="w-full">📍 انتقل إلى الموقع</Button>

      {!ls && (
        <>
          <Row label="سعر الأرض" value={money(landPrice(state, lotId))} />
          <Row label="المساحة" value={`${lot.w} × ${lot.d} م`} />
          <Row label="مؤشر السوق" value={`${Math.round(state.market * 100)}%`} tone={state.market <= 1 ? "good" : "bad"} />
          {level(state.xp) < ZONE_LEVEL[lot.zone] ? (
            <p className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">🔒 تُفتح عند مستوى الشركة {ZONE_LEVEL[lot.zone]}. أنجز المهام والمشاريع لرفع المستوى.</p>
          ) : (
            <Button variant="primary" className="w-full" disabled={state.cash < landPrice(state, lotId)} onClick={() => run(buyLand(state, lotId))}>
              شراء الأرض
            </Button>
          )}
        </>
      )}

      {designing && (
        <>
          <p className="text-xs text-slate-400">المعاينة ثلاثية الأبعاد تتحدث مباشرة. اسحب على المشهد للدوران حول المبنى.</p>
          <Choice label="الطراز المعماري" options={Object.entries(STYLES)} value={design.style} onChange={(v) => set({ style: v as Style })} />
          <div>
            <p className="mb-1 text-sm text-slate-400">لون الواجهة</p>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button key={c} type="button" aria-label={`لون ${c.toString(16)}`} onClick={() => set({ color: c })}
                  className={cn("h-8 w-8 rounded-full border-2", design.color === c ? "scale-110 border-amber-300" : "border-white/20")}
                  style={{ background: `#${c.toString(16).padStart(6, "0")}` }} />
              ))}
            </div>
          </div>
          <label className="block text-sm text-slate-400">
            عدد الأدوار: <b className="text-white">{design.floors}</b>
            <input type="range" min={minF} max={maxF} value={design.floors} onChange={(e) => set({ floors: +e.target.value })} className="w-full accent-amber-400" />
          </label>
          <Choice label="مستوى التشطيب" options={Object.entries(QUALITIES).map(([k, q]) => [k, q.name])} value={design.quality} onChange={(v) => set({ quality: v as Quality })} />
          <div>
            <p className="mb-1 text-sm text-slate-400">الإضافات</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(FEATURES) as FeatureId[]).map((f) => {
                const on = design.features.includes(f);
                return (
                  <Button key={f} variant={on ? "primary" : "default"} onClick={() => set({ features: on ? design.features.filter((x) => x !== f) : [...design.features, f] })}>
                    {FEATURES[f].icon} {FEATURES[f].name}
                  </Button>
                );
              })}
            </div>
          </div>
          <div className="space-y-1 rounded-2xl bg-white/5 p-3">
            <Row label="تكلفة البناء" value={money(cost)} tone={state.cash >= cost ? undefined : "bad"} />
            <Row label="مدة التنفيذ التقريبية" value={`${Math.ceil(buildDays(lot.zone, design) / buildSpeed(state))} يوم`} />
            <Row label="القيمة المتوقعة" value={money(projected)} tone="good" />
            <Row label="الربح المتوقع" value={money(projected - cost - ls.invested)} tone={projected > cost + ls.invested ? "good" : "bad"} />
          </div>
          <Button variant="primary" className="w-full" disabled={state.cash < cost} onClick={() => run(startBuild(state, lotId, design))}>🏗️ ابدأ البناء</Button>
          <Button variant="ghost" className="w-full" onClick={() => run(sellLand(state, lotId))}>بيع الأرض ({money(landPrice(state, lotId) * 0.95)})</Button>
        </>
      )}

      {ls?.status === "building" && (
        <>
          <p className="text-sm font-semibold">{stageName(ls.progress)}</p>
          <Bar value={ls.progress} />
          <Row label="نسبة الإنجاز" value={`${Math.floor(ls.progress * 100)}%`} />
          <Row label="المتبقي" value={`${Math.ceil(((1 - ls.progress) * ls.buildDays) / buildSpeed(state))} يوم`} />
          <Row label="سرعة التنفيذ" value={`×${buildSpeed(state).toFixed(2)}`} />
          <p className="text-xs text-slate-400">وظّف عمالاً واشترِ معدات من لوحة الشركة لتسريع البناء.</p>
        </>
      )}

      {ls && ls.design && (ls.status === "ready" || ls.status === "rented" || ls.status === "listed") && (
        <>
          <div className="space-y-1 rounded-2xl bg-white/5 p-3">
            <Row label="القيمة السوقية" value={money(propertyValue(state, lotId))} tone="good" />
            <Row label="إجمالي استثمارك" value={money(ls.invested)} />
            <Row label="صافي الإيجار المجموع" value={money(ls.earned)} />
          </div>

          {ls.status === "listed" && (
            <div className="rounded-2xl border border-amber-400/40 p-3">
              <p className="text-sm">⏳ معروض للبيع منذ {ls.daysListed} يوم بسعر <b>{money(propertyValue(state, lotId) * (ls.askFactor ?? 1))}</b></p>
              <Button className="mt-2 w-full" onClick={() => run(cancelListing(state, lotId))}>إلغاء العرض</Button>
            </div>
          )}

          {ls.status === "rented" && (
            <div className="space-y-2 rounded-2xl border border-emerald-400/40 p-3">
              <Row label={lot.zone === "hotel" ? "إشغال الغرف" : "نسبة التأجير"} value={`${Math.round((ls.occupancy ?? 0) * 100)}%`} />
              <Bar value={ls.occupancy ?? 0} color="bg-emerald-400" />
              <Row label="الدخل اليومي" value={money(dailyRent(state, lotId))} tone="good" />
              <Button className="w-full" onClick={() => run(cancelListing(state, lotId))}>إنهاء التأجير</Button>
            </div>
          )}

          {ls.status !== "listed" && (
            <div>
              <p className="mb-1 text-sm text-slate-400">{lot.zone === "hotel" ? "سعر الليلة" : "مستوى الإيجار"} (الأغلى = إشغال أقل)</p>
              <div className="grid grid-cols-3 gap-2">
                {[[0.85, "اقتصادي"], [1, "السوق"], [1.2, "مرتفع"]].map(([f, n]) => (
                  <Button key={f} variant={ls.status === "rented" && ls.rentFactor === f ? "primary" : "default"} onClick={() => run(rentOut(state, lotId, f as number))}>{n}</Button>
                ))}
              </div>
              <p className="mb-1 mt-3 text-sm text-slate-400">عرض للبيع (الأغلى = أبطأ)</p>
              <div className="grid grid-cols-3 gap-2">
                {[[0.92, "سريع"], [1, "عادل"], [1.12, "طموح"]].map(([f, n]) => (
                  <Button key={f} onClick={() => run(listForSale(state, lotId, f as number))}>
                    {n}
                    <span className="block text-[10px] font-normal text-slate-300">{money(propertyValue(state, lotId) * (f as number))}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {ls?.status === "sold" && <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300">✅ بعت هذا العقار. يبقى في المدينة شاهداً على إنجازك.</p>}
    </Panel>
  );
}

export const stageName = (p: number) =>
  p < 0.16 ? "🚜 الحفر وتجهيز الموقع" : p < 0.3 ? "🧱 صب الأساسات" : p < 0.75 ? "🏗️ الهيكل الخرساني" : "🪟 الواجهات والتشطيب";

function Choice({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <p className="mb-1 text-sm text-slate-400">{label}</p>
      <div className="grid grid-cols-3 gap-2">
        {options.map(([k, n]) => (
          <Button key={k} pressed={value === k} variant={value === k ? "primary" : "default"} onClick={() => onChange(k)}>{n}</Button>
        ))}
      </div>
    </div>
  );
}
