import type { App } from "obsidian";
import type { SoundProfile } from "../types.ts";

export interface SoundOptions {
  enabled: boolean;
  volume?: number; // 0..100
  profile?: SoundProfile;
}

export type SoundCueName =
  | "complete"
  | "roll-tick"
  | "coin"
  | "win"
  | "big-win"
  | "loss"
  | "big-loss"
  | "star-up"
  | "tier-up"
  | "prestige"
  | "click"
  | "start"
  | "stop";

interface ToneSpec {
  freq: number;
  endFreq?: number;
  duration: number;
  gain: number;
  type?: OscillatorType;
  delay?: number;
  attack?: number;
}

interface NoiseBurstSpec {
  centerFreq: number;
  q: number;
  duration: number;
  gain: number;
  delay?: number;
}

let sharedCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let customApp: App | null = null;
let customFolder = "";
const sampleCache = new Map<string, AudioBuffer | null>();
const samplePending = new Set<string>();

export function configureCustomSoundFolder(app: App | null, folder: string): void {
  const clean = String(folder || "").trim().replace(/\/+$/, "");
  if (customApp !== app || customFolder !== clean) {
    customApp = app;
    customFolder = clean;
    sampleCache.clear();
    samplePending.clear();
  }
}

function normalizeOpts(input: SoundOptions | boolean): { enabled: boolean; volScale: number; profile: SoundProfile } {
  if (typeof input === "boolean") {
    return { enabled: input, volScale: 0.75, profile: "soft" };
  }
  const vol = Number.isFinite(Number(input.volume)) ? Math.min(100, Math.max(0, Number(input.volume))) : 75;
  return {
    enabled: Boolean(input.enabled) && vol > 0,
    volScale: vol / 100,
    profile: input.profile === "arcade" ? "arcade" : "soft",
  };
}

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

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    ch[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

function hasFocusForUiCue(): boolean {
  if (typeof document === "undefined") return true;
  return typeof document.hasFocus === "function" ? document.hasFocus() : true;
}

function tryPlayCustomSample(cue: SoundCueName, ctx: AudioContext, volScale: number): boolean {
  if (!customApp || !customFolder) return false;
  const cacheKey = `${customFolder}/${cue}`;
  if (sampleCache.has(cacheKey)) {
    const buf = sampleCache.get(cacheKey);
    if (!buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(0.95, 0.7 * volScale);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    return true;
  }

  // Lazy load in background for next trigger; current call falls back to DSP synth cleanly
  if (!samplePending.has(cacheKey)) {
    samplePending.add(cacheKey);
    void (async () => {
      try {
        const adapter = customApp?.vault?.adapter;
        if (!adapter) {
          sampleCache.set(cacheKey, null);
          return;
        }
        for (const ext of ["wav", "mp3", "ogg"]) {
          const path = `${customFolder}/${cue}.${ext}`;
          if (await adapter.exists(path)) {
            const bin = await adapter.readBinary(path);
            const decoded = await ctx.decodeAudioData(bin.slice(0));
            sampleCache.set(cacheKey, decoded);
            return;
          }
        }
        sampleCache.set(cacheKey, null);
      } catch {
        sampleCache.set(cacheKey, null);
      } finally {
        samplePending.delete(cacheKey);
      }
    })();
  }

  return false;
}

function playSynth(
  optsInput: SoundOptions | boolean,
  cue: SoundCueName,
  tones: ToneSpec[],
  noises: NoiseBurstSpec[] = [],
  requireFocus = false,
): void {
  const opts = normalizeOpts(optsInput);
  if (!opts.enabled) return;
  if (requireFocus && !hasFocusForUiCue()) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (tryPlayCustomSample(cue, ctx, opts.volScale)) return;

    const base = ctx.currentTime;
    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = "lowpass";
    masterFilter.frequency.setValueAtTime(opts.profile === "arcade" ? 4200 : 2600, base);
    masterFilter.Q.setValueAtTime(0.7, base);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1.85 * opts.volScale, base);

    masterFilter.connect(masterGain);
    masterGain.connect(ctx.destination);

    for (const t of tones) {
      const start = base + (t.delay ?? 0);
      const atk = Math.min(t.duration * 0.4, t.attack ?? 0.01);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = t.type ?? "sine";
      osc.frequency.setValueAtTime(t.freq, start);
      if (t.endFreq) {
        osc.frequency.exponentialRampToValueAtTime(t.endFreq, start + t.duration);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(t.gain, start + atk);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + t.duration);
      osc.connect(gain);
      gain.connect(masterFilter);
      osc.start(start);
      osc.stop(start + t.duration + 0.02);
    }

    if (noises.length > 0) {
      const buf = getNoiseBuffer(ctx);
      for (const n of noises) {
        const start = base + (n.delay ?? 0);
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(n.centerFreq, start);
        bp.Q.setValueAtTime(n.q, start);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(n.gain, start + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + n.duration);

        src.connect(bp);
        bp.connect(gain);
        gain.connect(masterFilter);
        src.start(start);
        src.stop(start + n.duration + 0.01);
      }
    }
  } catch {
    // ignore Web Audio failures on restricted environments
  }
}

export function playChipClickSound(opts: SoundOptions | boolean): void {
  playSynth(
    opts,
    "click",
    [{ freq: 520, endFreq: 340, duration: 0.03, gain: 0.055, type: "sine", attack: 0.004 }],
    [{ centerFreq: 1900, q: 2.0, duration: 0.012, gain: 0.025 }],
    true,
  );
}

export function playStartSound(opts: SoundOptions | boolean): void {
  playSynth(
    opts,
    "start",
    [
      { freq: 392.0, duration: 0.08, gain: 0.07, type: "sine", delay: 0 },
      { freq: 523.25, duration: 0.08, gain: 0.075, type: "sine", delay: 0.055 },
      { freq: 783.99, duration: 0.16, gain: 0.08, type: "triangle", delay: 0.11 },
    ],
    [],
    true,
  );
}

export function playStopSound(opts: SoundOptions | boolean): void {
  playSynth(
    opts,
    "stop",
    [
      { freq: 587.33, duration: 0.08, gain: 0.065, type: "sine", delay: 0 },
      { freq: 392.0, duration: 0.16, gain: 0.07, type: "sine", delay: 0.06 },
    ],
    [],
    true,
  );
}

export function playCompleteSound(opts: SoundOptions | boolean): void {
  playSynth(opts, "complete", [
    { freq: 523.25, duration: 0.14, gain: 0.085, type: "triangle", delay: 0, attack: 0.015 },
    { freq: 659.25, duration: 0.16, gain: 0.085, type: "triangle", delay: 0.095, attack: 0.015 },
    { freq: 783.99, duration: 0.28, gain: 0.095, type: "sine", delay: 0.19, attack: 0.018 },
  ]);
}

export function playRollTickSound(opts: SoundOptions | boolean, step = 0, totalSteps = 12): void {
  const { profile } = normalizeOpts(opts);
  const ratio = totalSteps > 1 ? Math.min(1, Math.max(0, step / (totalSteps - 1))) : 0.5;
  const fStart = profile === "arcade" ? 440 : 380;
  const fEnd = profile === "arcade" ? 820 : 680;
  const bodyFreq = fStart + (fEnd - fStart) * ratio;

  playSynth(
    opts,
    "roll-tick",
    [
      {
        freq: bodyFreq,
        endFreq: bodyFreq * 0.72,
        duration: 0.036,
        gain: 0.05,
        type: "triangle",
        attack: 0.003,
      },
    ],
    [
      {
        centerFreq: 2100 + ratio * 700,
        q: 2.2,
        duration: 0.014,
        gain: 0.04,
      },
    ],
    true,
  );
}

export function playCoinSound(opts: SoundOptions | boolean): void {
  playSynth(opts, "coin", [
    // Primary metallic clink
    { freq: 1975.53, duration: 0.11, gain: 0.075, type: "sine", delay: 0, attack: 0.005 },
    { freq: 2960.0, duration: 0.09, gain: 0.04, type: "sine", delay: 0, attack: 0.005 },
    // Secondary bounce clink
    { freq: 2349.32, duration: 0.16, gain: 0.065, type: "sine", delay: 0.068, attack: 0.005 },
    { freq: 3520.0, duration: 0.12, gain: 0.03, type: "sine", delay: 0.068, attack: 0.005 },
  ]);
}

export function playDiceOutcomeSound(opts: SoundOptions | boolean, multiplier: number): void {
  if (multiplier >= 2) {
    playSynth(opts, "big-win", [
      { freq: 523.25, duration: 0.11, gain: 0.08, type: "triangle", delay: 0 },
      { freq: 659.25, duration: 0.11, gain: 0.08, type: "triangle", delay: 0.075 },
      { freq: 783.99, duration: 0.13, gain: 0.085, type: "triangle", delay: 0.15 },
      { freq: 1046.5, duration: 0.3, gain: 0.095, type: "sine", delay: 0.225 },
      // Coin cascade tail
      { freq: 2093.0, duration: 0.11, gain: 0.05, type: "sine", delay: 0.26, attack: 0.005 },
      { freq: 2637.02, duration: 0.15, gain: 0.045, type: "sine", delay: 0.33, attack: 0.005 },
    ]);
  } else if (multiplier > 0) {
    playSynth(opts, "win", [
      { freq: 523.25, duration: 0.11, gain: 0.075, type: "triangle", delay: 0 },
      { freq: 659.25, duration: 0.19, gain: 0.08, type: "sine", delay: 0.08 },
      { freq: 1975.53, duration: 0.1, gain: 0.04, type: "sine", delay: 0.14, attack: 0.005 },
    ]);
  } else if (multiplier <= -2) {
    // Deep warm muted thud + gentle descending sigh (zero sawtooth buzz)
    playSynth(
      opts,
      "big-loss",
      [
        { freq: 145, endFreq: 78, duration: 0.18, gain: 0.12, type: "triangle", delay: 0, attack: 0.008 },
        { freq: 293.66, endFreq: 220.0, duration: 0.24, gain: 0.075, type: "sine", delay: 0.06, attack: 0.015 },
        { freq: 220.0, endFreq: 164.81, duration: 0.28, gain: 0.07, type: "sine", delay: 0.16, attack: 0.015 },
      ],
      [{ centerFreq: 520, q: 1.4, duration: 0.025, gain: 0.035 }],
    );
  } else {
    playSynth(opts, "loss", [
      { freq: 280, endFreq: 210, duration: 0.15, gain: 0.08, type: "triangle", delay: 0, attack: 0.008 },
      { freq: 220, endFreq: 185, duration: 0.18, gain: 0.06, type: "sine", delay: 0.07, attack: 0.012 },
    ]);
  }
}

export function playStarUpSound(opts: SoundOptions | boolean): void {
  playSynth(opts, "star-up", [
    { freq: 659.25, duration: 0.12, gain: 0.075, type: "sine", delay: 0 },
    { freq: 987.77, duration: 0.22, gain: 0.085, type: "sine", delay: 0.09 },
  ]);
}

export function playTierUpSound(opts: SoundOptions | boolean): void {
  playSynth(opts, "tier-up", [
    { freq: 523.25, duration: 0.13, gain: 0.08, type: "triangle", delay: 0 },
    { freq: 659.25, duration: 0.13, gain: 0.08, type: "triangle", delay: 0.08 },
    { freq: 783.99, duration: 0.15, gain: 0.085, type: "triangle", delay: 0.16 },
    { freq: 1174.66, duration: 0.34, gain: 0.095, type: "sine", delay: 0.24 },
  ]);
}

export function playPrestigeSound(opts: SoundOptions | boolean): void {
  playSynth(opts, "prestige", [
    { freq: 261.63, duration: 0.45, gain: 0.07, type: "triangle", delay: 0, attack: 0.02 },
    { freq: 523.25, duration: 0.15, gain: 0.08, type: "triangle", delay: 0 },
    { freq: 659.25, duration: 0.15, gain: 0.08, type: "triangle", delay: 0.09 },
    { freq: 783.99, duration: 0.17, gain: 0.085, type: "triangle", delay: 0.18 },
    { freq: 1046.5, duration: 0.44, gain: 0.1, type: "sine", delay: 0.27 },
  ]);
}
