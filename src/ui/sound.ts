type ToneSpec = {
  freq: number;
  endFreq?: number;
  duration: number;
  gain: number;
  type?: OscillatorType;
  delay?: number;
};

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTones(enabled: boolean, tones: ToneSpec[]): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const base = ctx.currentTime;
    for (const t of tones) {
      const start = base + (t.delay ?? 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = t.type ?? "sine";
      osc.frequency.setValueAtTime(t.freq, start);
      if (t.endFreq) {
        osc.frequency.exponentialRampToValueAtTime(t.endFreq, start + t.duration);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(t.gain, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + t.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + t.duration + 0.02);
    }
  } catch {
    // ignore Web Audio failures on restricted environments
  }
}

export function playCompleteSound(enabled: boolean): void {
  playTones(enabled, [
    { freq: 523.25, duration: 0.14, gain: 0.07, type: "triangle", delay: 0 },
    { freq: 659.25, duration: 0.16, gain: 0.07, type: "triangle", delay: 0.1 },
    { freq: 783.99, duration: 0.28, gain: 0.08, type: "triangle", delay: 0.2 },
  ]);
}

export function playRollTickSound(enabled: boolean): void {
  playTones(enabled, [
    { freq: 420, endFreq: 560, duration: 0.045, gain: 0.03, type: "sine" },
  ]);
}

export function playDiceOutcomeSound(enabled: boolean, multiplier: number): void {
  if (multiplier >= 2) {
    playTones(enabled, [
      { freq: 587.33, duration: 0.12, gain: 0.07, type: "triangle", delay: 0 },
      { freq: 739.99, duration: 0.12, gain: 0.07, type: "triangle", delay: 0.08 },
      { freq: 880, duration: 0.14, gain: 0.08, type: "triangle", delay: 0.16 },
      { freq: 1174.66, duration: 0.3, gain: 0.08, type: "triangle", delay: 0.24 },
    ]);
  } else if (multiplier > 0) {
    playTones(enabled, [
      { freq: 523.25, duration: 0.12, gain: 0.06, type: "triangle", delay: 0 },
      { freq: 659.25, duration: 0.2, gain: 0.06, type: "triangle", delay: 0.09 },
    ]);
  } else if (multiplier <= -2) {
    playTones(enabled, [
      { freq: 293.66, endFreq: 220, duration: 0.18, gain: 0.07, type: "sawtooth", delay: 0 },
      { freq: 220, endFreq: 146.83, duration: 0.28, gain: 0.06, type: "sawtooth", delay: 0.14 },
    ]);
  } else {
    playTones(enabled, [
      { freq: 349.23, endFreq: 261.63, duration: 0.2, gain: 0.05, type: "triangle" },
    ]);
  }
}

export function playPrestigeSound(enabled: boolean): void {
  playTones(enabled, [
    { freq: 523.25, duration: 0.15, gain: 0.07, type: "triangle", delay: 0 },
    { freq: 659.25, duration: 0.15, gain: 0.07, type: "triangle", delay: 0.1 },
    { freq: 783.99, duration: 0.15, gain: 0.07, type: "triangle", delay: 0.2 },
    { freq: 1046.5, duration: 0.42, gain: 0.09, type: "triangle", delay: 0.3 },
  ]);
}
