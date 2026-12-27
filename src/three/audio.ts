let context: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(value: boolean) {
  enabled = value;
}

function tone(frequency: number, duration = 0.12, wave: OscillatorType = "sine", volume = 0.035, delay = 0) {
  if (!enabled || typeof window === "undefined") return;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  } catch {
    // Audio is optional; the game must remain playable when sound is unavailable.
  }
}

export function playSuccess() {
  tone(660, 0.1, "sine", 0.025);
  tone(880, 0.14, "sine", 0.025, 0.09);
}
export function playError() {
  tone(190, 0.18, "triangle", 0.035);
}
export function playEnter() {
  tone(330, 0.16, "sine", 0.025);
  tone(495, 0.2, "sine", 0.025, 0.12);
}
export function playExit() {
  tone(495, 0.12, "sine", 0.022);
  tone(330, 0.16, "sine", 0.022, 0.1);
}
export function playEngine() {
  tone(95, 0.28, "sawtooth", 0.018);
  tone(145, 0.2, "triangle", 0.018, 0.08);
}
