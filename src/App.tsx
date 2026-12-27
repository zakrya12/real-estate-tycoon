import { useCallback, useEffect, useRef, useState } from "react";
import { LEVELS, lotById, type Design } from "./game/data";
import { MISSIONS, level, money, parseSave, type Result } from "./game/economy";
import { getState, hasSave, reset, save, setState, startClock, subscribe, useGame } from "./game/store";
import { World, type Near, type TimeMode } from "./three/world";
import CompanyPanel, { TABS, type CompanyTab } from "./ui/CompanyPanel";
import LotPanel from "./ui/LotPanel";
import { Bar, Button, Panel } from "./ui/common";
import { Joystick, Minimap, Speedometer } from "./ui/Controls";
import { playError, playSuccess, setSoundEnabled } from "./three/audio";

type Open = { type: "lot"; id: string } | { type: "company"; tab: CompanyTab } | { type: "settings" } | null;

export default function App() {
  const state = useGame();
  const host = useRef<HTMLDivElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [error, setError] = useState("");
  const [started, setStarted] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [menuExpanded, setMenuExpanded] = useState(false);
  const [near, setNear] = useState<Near>(null);
  const [toast, setToast] = useState<{ text: string; ok: boolean; id: number } | null>(null);
  const [speed, setSpeed] = useState(1);
  const [low, setLow] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const [time, setTime] = useState<TimeMode>("day");
  const [weather, setWeather] = useState<"clear" | "rain">("clear");
  const [confirmReset, setConfirmReset] = useState(false);
  const [sound, setSound] = useState(true);
  const [name, setName] = useState(() => getState().company);
  const [driving, setDriving] = useState(false);
  const touch = useRef(window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window).current;
  const speedRef = useRef(0);
  speedRef.current = started ? speed : 0;

  const notify = useCallback((r: Result | { ok: boolean; message: string }) => {
    if (r.ok) playSuccess(); else playError();
    setToast({ text: r.message, ok: r.ok, id: Date.now() });
  }, []);

  // create the 3D world once
  useEffect(() => {
    let w: World | null = null;
    let unsub = () => {};
    const id = setTimeout(() => {
      try {
        w = new World(host.current!, { onNear: setNear, onPick: (lot) => setOpen({ type: "lot", id: lot }) }, low);
        w.sync(getState());
        unsub = subscribe(() => w!.sync(getState()));
        (window as unknown as { __ret: unknown }).__ret = w;
        setWorld(w);
      } catch (e) {
        console.error(e);
        setError("تعذّر تشغيل الرسوميات ثلاثية الأبعاد. تأكد أن المتصفح يدعم WebGL 2.");
      }
    }, 50);
    return () => {
      clearTimeout(id);
      unsub();
      w?.dispose();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => startClock(() => speedRef.current), []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  // announce simulation events (completions, sales)
  const lastLog = useRef(state.log[0]);
  useEffect(() => {
    const top = state.log[0];
    if (top && (top.text !== lastLog.current?.text || top.day !== lastLog.current?.day)) notify({ ok: top.kind !== "bad", message: top.text });
    lastLog.current = top;
  }, [state.log, notify]);

  // camera focus follows the opened property
  const openLot = open?.type === "lot" ? open.id : null;
  useEffect(() => {
    if (!world) return;
    if (!openLot) world.setPreview(null);
    world.setFocus(openLot);
  }, [world, openLot]);

  useEffect(() => {
    if (!world) return;
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === "Escape") setOpen(null);
      if (e.code === "KeyE" && world.isInside) { world.exitBuilding(); return; }
      if (e.code === "KeyE" && near) {
        if (near.type === "lot") setOpen({ type: "lot", id: near.id });
        else world.toggleCar();
      }
    };
    window.addEventListener("keydown", key);
    const poll = setInterval(() => setDriving(world.driving), 150);
    return () => {
      window.removeEventListener("keydown", key);
      clearInterval(poll);
    };
  }, [world, near]);

  const onPreview = useCallback((d: Design | null) => {
    if (!world || !openLot) return;
    if (d) world.setPreview(openLot, d);
    else {
      world.setPreview(null);
      world.setFocus(openLot);
    }
  }, [world, openLot]);

  const lv = level(state.xp);
  const prevXp = LEVELS[lv - 1], nextXp = LEVELS[lv] ?? state.xp;
  const claimable = MISSIONS.filter((m) => !state.claimed.includes(m.id) && m.value(state) >= m.goal).length;
  const nextMission = MISSIONS.find((m) => !state.claimed.includes(m.id));

  const begin = (fresh: boolean) => {
    if (fresh) reset();
    setState({ ...getState(), company: name.trim() || "شركتي العقارية" });
    save();
    setStarted(true);
  };

  const exportSave = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(getState())], { type: "application/json" }));
    a.download = "real-estate-tycoon-save.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const importSave = async (f: File) => {
    const s = parseSave(await f.text());
    if (!s) return notify({ ok: false, message: "ملف الحفظ غير صالح" });
    setState(s);
    save();
    notify({ ok: true, message: "تم تحميل الحفظ" });
  };

  return (
    <div dir="rtl" className="fixed inset-0 select-none overflow-hidden bg-slate-900 font-sans">
      <div ref={host} className="absolute inset-0" />

      {!started && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-slate-950/80 p-6 text-center text-white backdrop-blur">
            <p className="text-sm tracking-[0.4em] text-amber-300">REAL ESTATE</p>
            <h1 className="text-5xl font-black tracking-tight">TYCOON</h1>
            <p className="mt-2 text-sm text-slate-300">اشترِ الأراضي، صمّم الفلل والأبراج والفنادق، ابنِها، ثم بِعها أو أجّرها.</p>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} aria-label="اسم الشركة"
              className="mt-4 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-center outline-none focus:border-amber-400" />
            {error ? <p className="mt-4 text-rose-300">{error}</p> : !world ? (
              <p className="mt-4 animate-pulse text-amber-200">جارٍ تشييد المدينة…</p>
            ) : (
              <div className="mt-4 grid gap-2">
                {hasSave() && <Button variant="primary" onClick={() => begin(false)}>▶ متابعة (يوم {state.day})</Button>}
                <Button variant={hasSave() ? "default" : "primary"} onClick={() => begin(true)}>✨ لعبة جديدة</Button>
              </div>
            )}
            <p className="mt-4 text-xs leading-6 text-slate-400">
              {touch ? "عصا التحكم للمشي والقيادة • اسحب للنظر • قرّب بإصبعين" : "WASD للحركة • Shift للجري • السحب للنظر • E تفاعل • F السيارة • M الخريطة"}
            </p>
          </div>
        </div>
      )}

      {started && world && (
        <div className="pointer-events-none absolute inset-0 z-10">
          {/* top bar */}
          <header className="pointer-events-auto m-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-white/10 bg-slate-950/75 px-3 py-2 text-white backdrop-blur">
            <div className="hidden text-sm font-bold text-amber-300 md:block">{state.company}</div>
            <div>
              <b className="text-lg tabular-nums" data-testid="cash">💰 {money(state.cash)}</b>
              <span className={`mr-2 text-xs ${state.dailyNet >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{state.dailyNet >= 0 ? "+" : ""}{money(state.dailyNet)}/يوم</span>
            </div>
            <div className="w-28 text-xs">
              <p>المستوى {lv}</p>
              <Bar value={nextXp === prevXp ? 1 : (state.xp - prevXp) / (nextXp - prevXp)} />
            </div>
            <div className="text-xs">⭐ {Math.round(state.reputation)}</div>
            <div className="text-xs">📅 يوم {state.day}</div>
            <div className="mr-auto flex gap-1" dir="ltr">
              {[[0, "⏸"], [1, "▶"], [3, "⏩"]].map(([s, icon]) => (
                <Button key={s} variant={speed === s ? "primary" : "default"} className="px-2 py-1" onClick={() => setSpeed(s as number)} title={s === 0 ? "إيقاف" : `سرعة ×${s}`}>{icon}</Button>
              ))}
              <Button className="px-2 py-1" onClick={() => setOpen({ type: "settings" })} title="الإعدادات">⚙️</Button>
            </div>
          </header>


          {state.inJailUntilDay > state.day && (
            <div className="pointer-events-auto absolute inset-x-0 bottom-0 top-20 z-40 flex items-center justify-center bg-slate-950/80 p-5 backdrop-blur-sm">
              <div className="w-full max-w-sm rounded-3xl border border-rose-400/30 bg-slate-950 p-6 text-center text-white shadow-2xl">
                <div className="text-5xl">🚔</div>
                <h2 className="mt-3 text-2xl font-black text-rose-200">تم توقيفك بسبب تعثر القرض</h2>
                <p className="mt-2 text-sm text-slate-300">أنت الآن في السجن داخل اللعبة. تنتهي العقوبة بعد مرور الأيام المحددة.</p>
                <p className="mt-4 text-3xl font-black tabular-nums text-amber-300">{state.inJailUntilDay - state.day}</p>
                <p className="text-xs text-slate-400">يوم متبقٍ • استخدم أزرار سرعة الوقت بالأعلى لانتظار انتهاء العقوبة.</p>
              </div>
            </div>
          )}

          {/* قائمة الإدارة الجانبية */}
          <nav aria-label="القائمة الرئيسية" className={`pointer-events-auto absolute right-2 top-24 z-20 flex max-h-[calc(100%-8rem)] flex-col gap-1.5 overflow-y-auto rounded-2xl border border-white/10 bg-slate-950/85 p-2 text-white shadow-2xl backdrop-blur-xl transition-all duration-200 ${menuExpanded ? "w-48" : "w-[60px]"} ${open ? "max-sm:hidden" : ""}`}>
            <button type="button" onClick={() => setMenuExpanded(v => !v)} aria-label={menuExpanded ? "طي القائمة" : "توسيع القائمة"}
              className="mb-1 flex h-10 items-center justify-center gap-2 rounded-xl border border-amber-300/20 bg-amber-300/10 text-amber-200 hover:bg-amber-300/20">
              <span className="text-lg">{menuExpanded ? "✕" : "☰"}</span>
              {menuExpanded && <span className="text-xs font-bold">قائمة الإمبراطورية</span>}
            </button>
            {TABS.map(([k, icon, label]) => (
              <button key={k} type="button" onClick={() => setOpen({ type: "company", tab: k })}
                className={`relative flex min-h-12 items-center gap-3 rounded-xl border px-2 text-right transition-colors ${menuExpanded ? "justify-start" : "justify-center"} ${open?.type === "company" && open.tab === k ? "border-amber-300/40 bg-amber-300/15 text-amber-100" : "border-transparent bg-white/[0.04] hover:bg-white/10"}`}>
                <span className="w-8 shrink-0 text-center text-xl">{icon}</span>
                {menuExpanded && <span className="text-xs font-semibold">{label}</span>}
                {k === "missions" && claimable > 0 && <span className="absolute -left-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px]">{claimable}</span>}
              </button>
            ))}
            <div className="my-1 border-t border-white/10" />
            <button type="button" onClick={() => (world.overview = !world.overview)} className={`flex min-h-12 items-center gap-3 rounded-xl bg-white/[0.04] px-2 hover:bg-white/10 ${menuExpanded ? "justify-start" : "justify-center"}`} title="منظر جوي">
              <span className="w-8 text-center text-xl">🛰️</span>{menuExpanded && <span className="text-xs font-semibold">المنظر الجوي</span>}
            </button>
            <button type="button" onClick={() => { setOpen(null); if (world.driving) world.toggleCar(true); else world.summonCar(); }}
              className={`flex min-h-12 items-center gap-3 rounded-xl bg-white/[0.04] px-2 hover:bg-white/10 ${menuExpanded ? "justify-start" : "justify-center"}`} title="استدعاء السيارة / النزول">
              <span className="w-8 text-center text-xl">{driving ? "🚶" : "🚗"}</span>{menuExpanded && <span className="text-xs font-semibold">{driving ? "النزول من السيارة" : "استدعاء السيارة"}</span>}
            </button>
          </nav>

          {!open && world.isInside && (
            <button type="button" onClick={() => world.exitBuilding()} className="pointer-events-auto absolute right-1/2 top-20 translate-x-1/2 rounded-xl border border-amber-300/40 bg-slate-950/85 px-4 py-2 text-sm font-bold text-amber-100 shadow-xl">🚪 الخروج من المبنى</button>
          )}

          {!open && nextMission && (
            <button type="button" onClick={() => setOpen({ type: "company", tab: "missions" })}
              className="pointer-events-auto absolute left-2 top-28 max-w-[48%] rounded-2xl border border-white/10 bg-slate-950/75 px-3 py-2 text-right text-xs text-white shadow-lg backdrop-blur sm:top-20">
              🎯 {nextMission.title}
            </button>
          )}

          {!open && near && (
            <div className="absolute inset-x-0 bottom-44 flex flex-wrap justify-center gap-2 px-3 sm:bottom-10">
              <Button variant="primary" className="pointer-events-auto shadow-2xl" onClick={() => (near.type === "lot" ? setOpen({ type: "lot", id: near.id }) : world.toggleCar())}>
                {near.type === "lot" ? `E • ${lotById(near.id).name}` : "F • قيادة السيارة"}
              </Button>
              {near.type === "lot" && state.lots[near.id]?.design && state.lots[near.id]?.status !== "building" && (
                <Button variant="default" className="pointer-events-auto shadow-2xl" onClick={() => world.enterBuilding(near.id)}>
                  🏠 دخول المبنى
                </Button>
              )}
            </div>
          )}

          {!open && (
            <>
              {touch && <div className="absolute bottom-4 left-4"><Joystick onMove={(x, y) => world.setJoystick(x, y)} /></div>}
              <div className={`absolute bottom-3 right-3 flex flex-col items-end gap-2`}>
                {driving && <Speedometer world={world} />}
                <Minimap world={world} state={state} onClick={() => (world.overview = !world.overview)} />
              </div>
            </>
          )}

          {toast && (
            <div key={toast.id} role="status" className={`absolute left-1/2 top-24 z-50 w-max max-w-[90%] -translate-x-1/2 rounded-2xl px-4 py-2 text-sm font-semibold text-white shadow-xl sm:top-20 ${toast.ok ? "bg-emerald-600/95" : "bg-rose-600/95"}`}>
              {toast.text}
            </div>
          )}

          {open?.type === "lot" && (
            <LotPanel key={open.id} lotId={open.id} state={state} onClose={() => setOpen(null)} onToast={notify} onPreview={onPreview}
              onTravel={() => { world.travelTo(open.id); setOpen(null); }} />
          )}
          {open?.type === "company" && (
            <CompanyPanel tab={open.tab} state={state} onClose={() => setOpen(null)} onToast={notify}
              onSelectLot={(id) => setOpen({ type: "lot", id })} onTab={(tab) => setOpen({ type: "company", tab })} />
          )}
          {open?.type === "settings" && (
            <Panel title="الإعدادات والحفظ" onClose={() => { setOpen(null); setConfirmReset(false); }}>
              <p className="text-sm text-slate-400">جودة الرسوميات</p>
              <div className="grid grid-cols-2 gap-2">
                {[[false, "عالية (ظلال)"], [true, "أداء"]].map(([v, n]) => (
                  <Button key={String(n)} variant={low === v ? "primary" : "default"} onClick={() => { setLow(v as boolean); world.setQuality(v as boolean); }}>{n}</Button>
                ))}
              </div>
              <p className="text-sm text-slate-400">الصوت والمؤثرات</p>
              <Button className="w-full" variant={sound ? "primary" : "default"} onClick={() => { const next = !sound; setSound(next); setSoundEnabled(next); }}>{sound ? "🔊 المؤثرات الصوتية مفعلة" : "🔇 المؤثرات الصوتية متوقفة"}</Button>
              <p className="text-sm text-slate-400">الطقس الديناميكي</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant={weather === "clear" ? "primary" : "default"} onClick={() => { setWeather("clear"); world.setWeather("clear"); }}>☀️ صحو</Button>
                <Button variant={weather === "rain" ? "primary" : "default"} onClick={() => { setWeather("rain"); world.setWeather("rain"); }}>🌧️ أمطار</Button>
              </div>
              <p className="text-sm text-slate-400">وقت اليوم</p>
              <div className="grid grid-cols-4 gap-2">
                {([["auto", "دورة"], ["day", "نهار"], ["sunset", "غروب"], ["night", "ليل"]] as [TimeMode, string][]).map(([v, n]) => (
                  <Button key={v} variant={time === v ? "primary" : "default"} onClick={() => { setTime(v); world.timeMode = v; }}>{n}</Button>
                ))}
              </div>
              <p className="text-sm text-slate-400">الحفظ تلقائي على هذا الجهاز</p>
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => notify({ ok: save(), message: "تم الحفظ" })}>💾 حفظ الآن</Button>
                <Button onClick={exportSave}>⬇️ تصدير</Button>
              </div>
              <label className="block cursor-pointer rounded-xl bg-white/10 px-3 py-2 text-center text-sm font-semibold hover:bg-white/20">
                ⬆️ استيراد ملف حفظ
                <input type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importSave(f); e.target.value = ""; }} />
              </label>
              <Button variant="danger" className="w-full" onClick={() => {
                if (!confirmReset) return setConfirmReset(true);
                reset();
                setConfirmReset(false);
                setOpen(null);
              }}>{confirmReset ? "اضغط مرة أخرى للتأكيد" : "🗑️ بدء من جديد"}</Button>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
