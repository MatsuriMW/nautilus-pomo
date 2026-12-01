import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PomodoroTimer } from "../src/engine/timer.ts";

describe("PomodoroTimer wall-clock behavior", () => {
  it("tracks running, pause, resume, and completion accurately without drift", () => {
    const timer = new PomodoroTimer(25, 5);
    const t0 = 1_000_000;

    timer.toggleStartPause(t0);
    // Simulate 10 minutes elapsed (even across sleep)
    const snap10 = timer.getSnapshot(t0 + 10 * 60_000);
    assert.equal(snap10.status, "running");
    assert.equal(snap10.phase, "work");
    assert.equal(snap10.remainingMs, 15 * 60_000);

    // Pause at +10m, wait 30m real time, resume
    timer.toggleStartPause(t0 + 10 * 60_000);
    const snapPaused = timer.getSnapshot(t0 + 40 * 60_000);
    assert.equal(snapPaused.status, "paused");
    assert.equal(snapPaused.remainingMs, 15 * 60_000);

    timer.toggleStartPause(t0 + 40 * 60_000);
    assert.equal(timer.tick(t0 + 54 * 60_000), null);

    const done = timer.tick(t0 + 55 * 60_000);
    assert.deepEqual(done, { completedPhase: "work", elapsedMinutes: 25 });

    // Transitions cleanly into break phase
    const snapBreak = timer.getSnapshot(t0 + 55 * 60_000);
    assert.equal(snapBreak.phase, "break");
    assert.equal(snapBreak.status, "idle");
    assert.equal(snapBreak.remainingMs, 5 * 60_000);
  });

  it("returns partial work minutes on reset/switch when >= 1 minute elapsed", () => {
    const timer = new PomodoroTimer(25, 5);
    const t0 = 5_000_000;

    timer.toggleStartPause(t0);
    const partial = timer.reset(t0 + 7 * 60_000 + 20_000);
    assert.deepEqual(partial, { phase: "work", elapsedMinutes: 7 });

    // Switching from break yields no work coins
    timer.switchPhase(t0 + 8 * 60_000);
    timer.toggleStartPause(t0 + 8 * 60_000);
    assert.equal(timer.reset(t0 + 10 * 60_000), null);
  });
});
