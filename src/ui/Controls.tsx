import { useEffect, useRef, useState } from "react";
import { BLOCKS, BLOCK, HALF, LOTS, blockCenter } from "../game/data";
import type { GameState } from "../game/economy";
import type { World } from "../three/world";

export function Joystick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const id = useRef<number | null>(null);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (id.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    setKnob({ x, y });
    onMove(x, y);
  };
  const end = () => {
    id.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };
  useEffect(() => () => onMove(0, 0), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div
      dir="ltr"
      onPointerDown={(e) => {
        id.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      className="pointer-events-auto relative h-32 w-32 touch-none select-none rounded-full border-2 border-white/30 bg-black/30"
    >
      <div className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-white/70 shadow-lg" style={{ transform: `translate(calc(-50% + ${knob.x * 40}px), calc(-50% + ${knob.y * 40}px))` }} />
    </div>
  );
}

export function Minimap({ world, state, onClick }: { world: World; state: GameState; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const draw = () => {
      const g = ref.current?.getContext("2d");
      if (!g) return;
      const S = 512, unit = S / 160, k = S / (HALF * 2), t = (v: number) => (v + HALF) * k;
      g.fillStyle = "#3a3d42";
      g.fillRect(0, 0, S, S);
      BLOCKS.forEach((row, j) =>
        row.forEach((kind, i) => {
          g.fillStyle = kind === "park" ? "#4f7d46" : kind === "hq" ? "#2b6cb0" : "#8d877b";
          g.fillRect(t(blockCenter(i) - BLOCK / 2), t(blockCenter(j) - BLOCK / 2), BLOCK * k, BLOCK * k);
        }),
      );
      for (const l of LOTS) {
        const s = stateRef.current.lots[l.id];
        g.fillStyle = !s ? "#35d07f" : s.status === "building" ? "#fb923c" : s.status === "sold" ? "#94a3b8" : s.status === "rented" ? "#38bdf8" : "#fbbf24";
        g.fillRect(t(l.x - l.w / 2) + 1, t(l.z - l.d / 2) + 1, l.w * k - 2, l.d * k - 2);
      }
      const p = world.getMapInfo();
      g.save();
      g.translate(t(p.x), t(p.z));
      g.rotate(-p.heading + Math.PI);
      g.beginPath();
      g.moveTo(0, -7 * unit);
      g.lineTo(5 * unit, 5 * unit);
      g.lineTo(-5 * unit, 5 * unit);
      g.closePath();
      g.fillStyle = "#fff";
      g.strokeStyle = "#e11d48";
      g.lineWidth = 2 * unit;
      g.stroke();
      g.fill();
      g.restore();
    };
    draw();
    const id = setInterval(draw, 150);
    return () => clearInterval(id);
  }, [world]);
  return (
    <button type="button" onClick={onClick} title="خريطة المدينة (M)" className="pointer-events-auto overflow-hidden rounded-2xl border-2 border-white/30 shadow-xl">
      <canvas ref={ref} width={160} height={160} className="block h-28 w-28 sm:h-40 sm:w-40" />
    </button>
  );
}

export function Speedometer({ world }: { world: World }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setV(Math.round(world.getMapInfo().speed)), 120);
    return () => clearInterval(id);
  }, [world]);
  return <div className="rounded-2xl bg-slate-950/70 px-4 py-2 text-center text-white"><b className="text-2xl tabular-nums">{v}</b> <span className="text-xs">كم/س</span></div>;
}
