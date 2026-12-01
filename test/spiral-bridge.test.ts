import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createDefaultData, createEmptySpiralSyncState } from "../src/types.ts";
import {
  checkMainlineClearReward,
  collectMainlineLabelsFromSnapshot,
  computeSpiralSyncDelta,
  extractSpiralTaskCandidates,
  findSpiralTaskItem,
  importTodayFocus,
  mergeIntervals,
  msSpanToDayMinutes,
  spiralWorkKey,
  syncWorkLogBaseline,
  type SpiralExternalState,
} from "../src/bridge/nautilus-spiral.ts";

describe("Nautilus Spiral bridge", () => {
  it("merges overlapping intervals cleanly", () => {
    const res = mergeIntervals([
      [600, 625],
      [620, 640],
      [700, 715],
    ]);
    assert.deepEqual(res.merged, [
      [600, 640],
      [700, 715],
    ]);
    assert.equal(res.totalMinutes, 55);
  });

  it("initializes baseline without retroactively minting old history", () => {
    const startMs = new Date(2026, 11, 1, 10, 0, 0).getTime();
    const endMs = startMs + 25 * 60_000;

    const first = computeSpiralSyncDelta({
      mode: "spiral-pomodoro",
      state: {
        pomodoroHistory: {
          "2026-11-30": [{ start: startMs - 86_400_000, end: endMs - 86_400_000, minutes: 25 }],
        },
        workLog: {
          "2026-11-30": { "write-docs": [[600, 645]] },
        },
      },
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: createEmptySpiralSyncState(),
      initializeBaselineOnly: true,
      todayKey: "2026-12-01",
    });

    assert.equal(first.didInitializeBaseline, true);
    assert.equal(first.coinsDelta, 0);
    assert.equal(first.ticketsDelta, 0);
    assert.equal(first.nextSyncState.baselineInitialized, true);

    // Subsequent new pomodoro awards coins + ticket, old one is deduped
    const second = computeSpiralSyncDelta({
      mode: "spiral-pomodoro",
      state: {
        pomodoroHistory: {
          "2026-11-30": [{ start: startMs - 86_400_000, end: endMs - 86_400_000, minutes: 25 }],
          "2026-12-01": [{ start: startMs, end: endMs, minutes: 25 }],
        },
      },
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: first.nextSyncState,
      initializeBaselineOnly: false,
      todayKey: "2026-12-01",
    });

    assert.equal(second.coinsDelta, 25);
    assert.equal(second.ticketsDelta, 1);
    assert.equal(second.sessionsDelta, 1);
  });

  it("deduplicates overlapping task-bound pomodoro and workLog in spiral-all and ignores AI keys", () => {
    const startMs = new Date(2026, 11, 1, 10, 0, 0).getTime();
    const endMs = startMs + 25 * 60_000;
    const span = msSpanToDayMinutes(startMs, endMs, 0);
    assert.ok(span);

    const baseline = createEmptySpiralSyncState();
    baseline.baselineInitialized = true;

    const res = computeSpiralSyncDelta({
      mode: "spiral-all",
      state: {
        pomodoroHistory: {
          "2026-12-01": [{ start: startMs, end: endMs, minutes: 25, label: "Write spec" }],
        },
        workLog: {
          "2026-12-01": {
            // Exact overlap with the 25m pomodoro -> must NOT double count!
            "write-spec": [[span[0], span[1]], [700, 730], [750, null]],
            // AI agent session -> must be ignored!
            "🤖 codex: fix tests": [[800, 860]],
          },
        },
      },
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: baseline,
      todayKey: "2026-12-01",
    });

    // Total = 25 (merged pomo+work) + 30 (700..730) = 55m, ignoring 60m AI and open [750, null]
    assert.equal(res.coinsDelta, 55);
    // 1 ticket from completed pomodoro + 1 ticket from 30m non-pomo bucket (leaving 5m in bucket)
    assert.equal(res.ticketsDelta, 2);
    assert.equal(res.nextSyncState.ticketBucketMinutes, 5);
    assert.equal(res.sessionsDelta, 1);

    // Re-running with same state yields 0 delta
    const repeat = computeSpiralSyncDelta({
      mode: "spiral-all",
      state: {
        pomodoroHistory: {
          "2026-12-01": [{ start: startMs, end: endMs, minutes: 25, label: "Write spec" }],
        },
        workLog: {
          "2026-12-01": {
            "write-spec": [[span[0], span[1]], [700, 730], [750, null]],
            "🤖 codex: fix tests": [[800, 860]],
          },
        },
      },
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: res.nextSyncState,
      todayKey: "2026-12-01",
    });

    assert.equal(repeat.coinsDelta, 0);
    assert.equal(repeat.ticketsDelta, 0);
  });

  it("imports today's focus when requested without touching yesterday", () => {
    const yStart = new Date(2026, 10, 30, 10, 0, 0).getTime();
    const tStart = new Date(2026, 11, 1, 14, 0, 0).getTime();

    const state = {
      pomodoroHistory: {
        "2026-11-30": [{ start: yStart, end: yStart + 25 * 60_000, minutes: 25 }],
        "2026-12-01": [{ start: tStart, end: tStart + 25 * 60_000, minutes: 25 }],
      },
    };

    const base = computeSpiralSyncDelta({
      mode: "spiral-pomodoro",
      state,
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: createEmptySpiralSyncState(),
      initializeBaselineOnly: true,
      todayKey: "2026-12-01",
    });
    assert.equal(base.coinsDelta, 0);

    const imported = importTodayFocus({
      mode: "spiral-pomodoro",
      state,
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: base.nextSyncState,
      todayKey: "2026-12-01",
    });
    assert.equal(imported.coinsDelta, 25);
    assert.equal(imported.ticketsDelta, 1);
  });

  it("snapshots existing workLog when switching from spiral-pomodoro to spiral-all", () => {
    const startMs = new Date(2026, 11, 1, 9, 0, 0).getTime();
    const endMs = startMs + 25 * 60_000;

    // While running in spiral-pomodoro, user logged a pomodoro and a separate workLog task
    const stateBeforeSwitch: SpiralExternalState = {
      pomodoroHistory: {
        "2026-12-01": [{ start: startMs, end: endMs, minutes: 25 }],
      },
      workLog: {
        "2026-12-01": {
          "existing-task": [[600, 640]],
        },
      },
    };

    const base = computeSpiralSyncDelta({
      mode: "spiral-pomodoro",
      state: stateBeforeSwitch,
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: createEmptySpiralSyncState(),
      initializeBaselineOnly: true,
      todayKey: "2026-12-01",
    });

    // Later while still in spiral-pomodoro, user logs another workLog task
    const stateAtSwitch: SpiralExternalState = {
      ...stateBeforeSwitch,
      workLog: {
        "2026-12-01": {
          "existing-task": [[600, 640]],
          "logged-while-pomo-mode": [[700, 750]],
        },
      },
    };

    // Snapshot before switching to spiral-all
    const snapped = syncWorkLogBaseline(stateAtSwitch, 0, base.nextSyncState);
    const immediateSwitchSync = computeSpiralSyncDelta({
      mode: "spiral-all",
      state: stateAtSwitch,
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: snapped,
      todayKey: "2026-12-01",
    });
    assert.equal(immediateSwitchSync.coinsDelta, 0);

    // Newly added workLog afterward DOES mint accurately
    const afterNewWork = computeSpiralSyncDelta({
      mode: "spiral-all",
      state: {
        ...stateAtSwitch,
        workLog: {
          "2026-12-01": {
            "existing-task": [[600, 640]],
            "logged-while-pomo-mode": [[700, 750]],
            "new-task": [[800, 830]],
          },
        },
      },
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: immediateSwitchSync.nextSyncState,
      todayKey: "2026-12-01",
    });
    assert.equal(afterNewWork.coinsDelta, 30);
    assert.equal(afterNewWork.ticketsDelta, 1);
  });

  it("applies 1.5x mainline bonus, preserves real task labels, and awards daily clear chest once", () => {
    const startMs = new Date(2026, 11, 1, 15, 0, 0).getTime();
    const endMs = startMs + 20 * 60_000;

    const snap = {
      journal: "日记/2026_12_01.md",
      main: {
        done: 1,
        total: 1,
        tasks: [{ label: "Ship v1 release", state: "done" }],
      },
      doing: [{ label: "🤖 AI background task", main: false }],
      todo: {
        rows: [
          { label: "🤖 Auto agent task", ref: "10:日记/2026_12_01.md" },
          { label: "[#A] Write launch post", ref: "12:日记/2026_12_01.md" },
        ],
      },
    };

    const candidates = extractSpiralTaskCandidates(snap);
    assert.equal(candidates.length, 1);
    assert.equal(candidates[0].label, "[#A] Write launch post");
    assert.equal(candidates[0].main, true);

    const mainlineLabels = collectMainlineLabelsFromSnapshot(snap);
    const baseline = createEmptySpiralSyncState();
    baseline.baselineInitialized = true;

    const syncRes = computeSpiralSyncDelta({
      mode: "spiral-pomodoro",
      state: {
        pomodoroHistory: {
          "2026-12-01": [{ start: startMs, end: endMs, minutes: 20, label: "Ship v1 release" }],
        },
      },
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: baseline,
      todayKey: "2026-12-01",
      mainlineLabels,
      mainlineBonusEnabled: true,
    });

    assert.equal(syncRes.coinsDelta, 30);
    assert.equal(syncRes.bonusCoinsDelta, 10);
    assert.equal(syncRes.focusItems.length, 1);
    assert.equal(syncRes.focusItems[0].label, "Ship v1 release");
    assert.equal(syncRes.focusItems[0].isMainline, true);

    // Daily clear chest awards once per day
    const clear1 = checkMainlineClearReward({
      todayKey: "2026-12-01",
      mainSummary: snap.main,
      syncState: syncRes.nextSyncState,
      enabled: true,
    });
    assert.equal(clear1.awarded, true);
    assert.equal(clear1.coinsDelta, 30);
    assert.equal(clear1.ticketsDelta, 1);

    const clear2 = checkMainlineClearReward({
      todayKey: "2026-12-01",
      mainSummary: snap.main,
      syncState: clear1.nextSyncState,
      enabled: true,
    });
    assert.equal(clear2.awarded, false);
    assert.equal(clear2.coinsDelta, 0);
  });

  it("preserves case in spiralWorkKey, strips obsidian:// snap.journal, and matches task items by label & refLine", () => {
    assert.equal(spiralWorkKey("开通招商Visa卡"), "开通招商Visa卡");
    assert.equal(spiralWorkKey("[#A] Review PR ← 昨天"), "Review PR");

    const candidates = extractSpiralTaskCandidates(
      {
        journal: "obsidian://nautilus-open?vault=test&note=%E6%97%A5%E8%AE%B0%2F2026_12_02.md",
        doing: [{ label: "Ship Release v2", main: false }],
        todo: {
          rows: [{ label: "开通招商Visa卡", ref: "37:日记/2026_12_01.md" }],
        },
      },
      "日记/2026_12_02.md",
    );

    assert.equal(candidates.length, 2);
    assert.equal(candidates[0].refPath, "日记/2026_12_02.md");
    assert.equal(candidates[1].refPath, "日记/2026_12_01.md");
    assert.equal(candidates[1].refLine, 37);

    const matched = findSpiralTaskItem(
      [
        { kind: "task", state: "done", line: 5, label: "开通招商Visa卡" },
        { kind: "task", state: "open", line: 12, label: "开通招商Visa卡" },
        { kind: "task", state: "open", line: 36, label: "开通招商Visa卡" },
      ],
      "开通招商Visa卡",
      37,
    );
    assert.equal(matched?.line, 36);

    const defaults = createDefaultData();
    assert.equal(defaults.settings.dataSource, "standalone");
    assert.equal(defaults.settings.writeToDailyNote, true);
  });

  it("credits long and interrupted Spiral pomodoros into unified ticketBucketMinutes", () => {
    const t0 = new Date(2026, 11, 2, 10, 0, 0).getTime();
    const baseline = createEmptySpiralSyncState();
    baseline.baselineInitialized = true;

    // 45m completed pomodoro in spiral-pomodoro (unit=25) -> 1 ticket, 20m banked
    const first = computeSpiralSyncDelta({
      mode: "spiral-pomodoro",
      state: {
        pomodoroHistory: {
          "2026-12-02": [{ start: t0, end: t0 + 45 * 60_000, minutes: 45, label: "Deep work" }],
        },
      },
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: baseline,
      todayKey: "2026-12-02",
    });
    assert.equal(first.ticketsDelta, 1);
    assert.equal(first.nextSyncState.ticketBucketMinutes, 20);

    // Subsequent 10m interrupted pomodoro -> 20 + 10 = 30 -> +1 ticket, 5m remaining
    const second = computeSpiralSyncDelta({
      mode: "spiral-pomodoro",
      state: {
        pomodoroHistory: {
          "2026-12-02": [{ start: t0, end: t0 + 45 * 60_000, minutes: 45, label: "Deep work" }],
        },
        pomodoroInterrupted: {
          "2026-12-02": [{ start: t0 + 60 * 60_000, end: t0 + 70 * 60_000, planned: 25, elapsed: 10, label: "Quick push" }],
        },
      },
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: first.nextSyncState,
      todayKey: "2026-12-02",
    });
    assert.equal(second.ticketsDelta, 1);
    assert.equal(second.nextSyncState.ticketBucketMinutes, 5);

    // spiral-all also credits interrupted pomodoros into ticketBucketMinutes
    const allBaseline = createEmptySpiralSyncState();
    allBaseline.baselineInitialized = true;
    const allInterrupted = computeSpiralSyncDelta({
      mode: "spiral-all",
      state: {
        pomodoroInterrupted: {
          "2026-12-02": [{ start: t0 + 90 * 60_000, end: t0 + 120 * 60_000, planned: 45, elapsed: 30, label: "Interrupted block" }],
        },
      },
      dayCutoffHour: 0,
      workMinutes: 25,
      syncState: allBaseline,
      todayKey: "2026-12-02",
    });
    assert.equal(allInterrupted.coinsDelta, 30);
    assert.equal(allInterrupted.ticketsDelta, 1);
    assert.equal(allInterrupted.nextSyncState.ticketBucketMinutes, 5);
  });
});
