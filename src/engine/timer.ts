import type { TimerPhase, TimerStatus } from "../types.ts";

export interface TimerSnapshot {
  phase: TimerPhase;
  status: TimerStatus;
  remainingMs: number;
  totalMs: number;
  progress: number;
}

export interface TimerCompletion {
  completedPhase: TimerPhase;
  elapsedMinutes: number;
}

export interface TimerStopResult {
  phase: TimerPhase;
  elapsedMinutes: number;
}

export class PomodoroTimer {
  private workMinutes: number;
  private breakMinutes: number;
  private phase: TimerPhase = "work";
  private status: TimerStatus = "idle";
  private startedAtMs: number | null = null;
  private endAtMs: number | null = null;
  private pausedRemainingMs: number | null = null;
  private accumulatedWorkMs = 0;

  constructor(workMinutes = 25, breakMinutes = 5) {
    this.workMinutes = Math.max(1, Math.round(workMinutes));
    this.breakMinutes = Math.max(1, Math.round(breakMinutes));
  }

  updateDurations(workMinutes: number, breakMinutes: number): void {
    this.workMinutes = Math.max(1, Math.round(workMinutes));
    this.breakMinutes = Math.max(1, Math.round(breakMinutes));
    if (this.status === "idle") {
      this.pausedRemainingMs = null;
    }
  }

  private phaseTotalMs(phase: TimerPhase = this.phase): number {
    return (phase === "work" ? this.workMinutes : this.breakMinutes) * 60_000;
  }

  toggleStartPause(now = Date.now()): TimerStatus {
    if (this.status === "running") {
      const rem = this.endAtMs !== null ? Math.max(0, this.endAtMs - now) : this.phaseTotalMs();
      if (this.phase === "work" && this.startedAtMs !== null) {
        this.accumulatedWorkMs += Math.max(0, now - this.startedAtMs);
      }
      this.pausedRemainingMs = rem;
      this.startedAtMs = null;
      this.endAtMs = null;
      this.status = "paused";
      return this.status;
    }

    const rem = this.status === "paused" && this.pausedRemainingMs !== null
      ? Math.max(1000, this.pausedRemainingMs)
      : this.phaseTotalMs();

    this.startedAtMs = now;
    this.endAtMs = now + rem;
    this.pausedRemainingMs = null;
    this.status = "running";
    return this.status;
  }

  switchPhase(now = Date.now()): TimerStopResult | null {
    const partial = this.collectPartialWork(now);
    this.phase = this.phase === "work" ? "break" : "work";
    this.clearClock();
    return partial;
  }

  reset(now = Date.now()): TimerStopResult | null {
    const partial = this.collectPartialWork(now);
    this.clearClock();
    return partial;
  }

  tick(now = Date.now()): TimerCompletion | null {
    if (this.status !== "running" || this.endAtMs === null) return null;
    if (now < this.endAtMs) return null;

    const completedPhase = this.phase;
    const elapsedMinutes = completedPhase === "work" ? this.workMinutes : this.breakMinutes;

    this.phase = completedPhase === "work" ? "break" : "work";
    this.clearClock();

    return { completedPhase, elapsedMinutes };
  }

  getSnapshot(now = Date.now()): TimerSnapshot {
    const totalMs = this.phaseTotalMs();
    let remainingMs = totalMs;

    if (this.status === "running" && this.endAtMs !== null) {
      remainingMs = Math.max(0, this.endAtMs - now);
    } else if (this.status === "paused" && this.pausedRemainingMs !== null) {
      remainingMs = Math.max(0, this.pausedRemainingMs);
    }

    const progress = totalMs > 0 ? Math.min(1, Math.max(0, (totalMs - remainingMs) / totalMs)) : 0;
    return {
      phase: this.phase,
      status: this.status,
      remainingMs,
      totalMs,
      progress,
    };
  }

  private collectPartialWork(now: number): TimerStopResult | null {
    if (this.phase !== "work") return null;
    let totalElapsedMs = this.accumulatedWorkMs;
    if (this.status === "running" && this.startedAtMs !== null) {
      totalElapsedMs += Math.max(0, now - this.startedAtMs);
    }
    const elapsedMinutes = Math.floor(totalElapsedMs / 60_000);
    if (elapsedMinutes < 1) return null;
    return { phase: "work", elapsedMinutes };
  }

  private clearClock(): void {
    this.status = "idle";
    this.startedAtMs = null;
    this.endAtMs = null;
    this.pausedRemainingMs = null;
    this.accumulatedWorkMs = 0;
  }
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
