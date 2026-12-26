import type { ReactNode } from "react";
import { cn } from "../utils/cn";

export function Button({ children, onClick, disabled, variant = "default", className, title, pressed }: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "default" | "primary" | "danger" | "ghost";
  className?: string;
  title?: string;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "rounded-xl px-3 py-2 text-sm font-semibold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40",
        variant === "default" && "bg-white/10 text-white hover:bg-white/20",
        variant === "primary" && "bg-amber-400 text-slate-950 hover:bg-amber-300",
        variant === "danger" && "bg-rose-600/80 text-white hover:bg-rose-500",
        variant === "ghost" && "text-slate-300 hover:bg-white/10",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Panel({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex max-h-[62%] flex-col rounded-t-3xl border border-white/10 bg-slate-950/90 text-white shadow-2xl backdrop-blur-md sm:inset-x-auto sm:bottom-3 sm:right-3 sm:top-20 sm:max-h-none sm:w-96 sm:rounded-3xl">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <h2 className="text-lg font-bold">{title}</h2>
        <Button variant="ghost" onClick={onClose} title="إغلاق">✕</Button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
    </div>
  );
}

export const Row = ({ label, value, tone }: { label: string; value: ReactNode; tone?: "good" | "bad" }) => (
  <div className="flex items-center justify-between gap-3 text-sm">
    <span className="text-slate-400">{label}</span>
    <span className={cn("font-semibold tabular-nums", tone === "good" && "text-emerald-400", tone === "bad" && "text-rose-400")}>{value}</span>
  </div>
);

export const Bar = ({ value, color = "bg-amber-400" }: { value: number; color?: string }) => (
  <div className="h-2 overflow-hidden rounded-full bg-white/10">
    <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
  </div>
);
