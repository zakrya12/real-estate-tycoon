import { useSyncExternalStore } from "react";
import { newGame, parseSave, tick, type GameState, type Result } from "./economy";

const KEY = "ret-save-v1";
export const DAY_SECONDS = 4;

function load(): GameState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return parseSave(raw) ?? newGame();
  } catch {
    /* storage unavailable */
  }
  return newGame();
}

export const hasSave = () => {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
};

let state = load();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const getState = () => state;
export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useGame = () => useSyncExternalStore(subscribe, getState);

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function setState(next: GameState) {
  state = next;
  emit();
}

export function apply(r: Result) {
  if (r.ok) {
    setState(r.state);
    save();
  }
  return r;
}

export function reset() {
  setState(newGame());
  save();
}

/** Runs the simulation clock. speed 0 = paused */
export function startClock(getSpeed: () => number) {
  let acc = 0;
  let last = performance.now();
  const id = window.setInterval(() => {
    const now = performance.now();
    const dt = Math.min(1, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    acc += dt * getSpeed();
    while (acc >= DAY_SECONDS) {
      acc -= DAY_SECONDS;
      setState(tick(state));
      if (state.day % 3 === 0) save();
    }
  }, 200);
  const onHide = () => void save();
  window.addEventListener("pagehide", onHide);
  document.addEventListener("visibilitychange", onHide);
  return () => {
    clearInterval(id);
    window.removeEventListener("pagehide", onHide);
    document.removeEventListener("visibilitychange", onHide);
  };
}
