import type { DataSourceMode, SpiralSyncState } from "../types.ts";

export interface SpiralPomodoroSummary {
  label: string;
  minutes: number;
  remainingMin: number;
  start: number;
  end: number;
  taskKey: string;
  isIndependent: boolean;
}

export interface SpiralPomodoroEntry {
  start: number;
  end: number;
  minutes?: number;
  label?: string;
}

export interface SpiralInterruptedEntry {
  start: number;
  end: number;
  planned?: number;
  elapsed?: number;
  label?: string;
}

export interface SpiralExternalState {
  workLog?: Record<string, Record<string, Array<[number, number | null]>>>;
  pomodoro?: {
    preset?: string;
    customMinutes?: number;
  };
  pomodoroHistory?: Record<string, SpiralPomodoroEntry[]>;
  pomodoroInterrupted?: Record<string, SpiralInterruptedEntry[]>;
}

export interface NautilusSpiralApiLike {
  version: number;
  pluginId?: string;
  dayCutoff?: () => number;
  today?: () => { format: (fmt?: string) => string } | string;
  getConfig?: () => { format?: string; dayCutoff?: number };
  getState?: () => SpiralExternalState;
  getPomodoroSummary?: (nowMs?: number) => SpiralPomodoroSummary | null;
  startPomodoro?: (minutes?: number | null, taskSpec?: Record<string, unknown> | null) => Promise<unknown>;
  stopPomodoro?: (completed?: boolean, opts?: Record<string, unknown>) => Promise<unknown>;
}

export type Interval = [number, number];

export interface SpiralSyncInput {
  mode: Exclude<DataSourceMode, "standalone">;
  state: SpiralExternalState | null | undefined;
  dayCutoffHour: number;
  workMinutes: number;
  syncState: SpiralSyncState;
  initializeBaselineOnly?: boolean;
  todayKey?: string;
}

export interface SpiralSyncOutput {
  nextSyncState: SpiralSyncState;
  coinsDelta: number;
  ticketsDelta: number;
  sessionsDelta: number;
  focusMinutesDelta: number;
  didInitializeBaseline: boolean;
}

const MAX_RETENTION_DAYS = 60;

export function getNautilusSpiralApi(app: unknown): NautilusSpiralApiLike | null {
  const plugins = (app as { plugins?: { plugins?: Record<string, { api?: NautilusSpiralApiLike }> } })?.plugins?.plugins;
  const api = plugins?.["nautilus-spiral"]?.api;
  if (!api || api.version !== 1 || typeof api.getState !== "function") {
    return null;
  }
  return api;
}

export function isAutoWorkKey(key: string): boolean {
  return String(key || "").trim().startsWith("🤖");
}

export function mergeIntervals(intervals: ReadonlyArray<Interval>): { merged: Interval[]; totalMinutes: number } {
  const valid: Interval[] = [];
  for (const seg of intervals) {
    if (!Array.isArray(seg) || seg.length < 2) continue;
    const s = Number(seg[0]);
    const e = Number(seg[1]);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
    valid.push([s, e]);
  }
  if (!valid.length) return { merged: [], totalMinutes: 0 };

  valid.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Interval[] = [[valid[0][0], valid[0][1]]];
  for (let i = 1; i < valid.length; i++) {
    const [s, e] = valid[i];
    const last = merged[merged.length - 1];
    if (s <= last[1]) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }

  let total = 0;
  for (const [s, e] of merged) {
    total += e - s;
  }
  return { merged, totalMinutes: Math.max(0, Math.round(total)) };
}

export function msSpanToDayMinutes(startMs: number, endMs: number, dayCutoffHour = 0): Interval | null {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
  const d = new Date(startMs);
  const rawMin = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  const cutoffMin = Math.max(0, Math.min(23, Number(dayCutoffHour) || 0)) * 60;
  const normStart = rawMin < cutoffMin ? rawMin + 1440 : rawMin;
  const spanMin = Math.max(0.5, (endMs - startMs) / 60_000);
  const segStart = Math.round(normStart);
  const segEnd = Math.max(segStart + 1, Math.round(normStart + spanMin));
  return [segStart, segEnd];
}

export function computeSpiralSyncDelta(input: SpiralSyncInput): SpiralSyncOutput {
  const state = input.state || {};
  const pomodoroHistory = state.pomodoroHistory || {};
  const pomodoroInterrupted = state.pomodoroInterrupted || {};
  const workLog = state.workLog || {};

  const seenPomosSet = new Set(input.syncState.seenPomos || []);
  const seenInterruptedSet = new Set(input.syncState.seenInterrupted || []);
  const syncedDayMinutes: Record<string, number> = { ...(input.syncState.syncedDayMinutes || {}) };
  const syncedNonPomoMinutes: Record<string, number> = { ...(input.syncState.syncedNonPomoMinutes || {}) };
  let ticketBucketMinutes = Math.max(0, Math.floor(input.syncState.ticketBucketMinutes || 0));

  const isFirstInit = !input.syncState.baselineInitialized && Boolean(input.initializeBaselineOnly);

  let coinsDelta = 0;
  let ticketsDelta = 0;
  let sessionsDelta = 0;
  let focusMinutesDelta = 0;

  if (input.mode === "spiral-pomodoro") {
    for (const [dayKey, entries] of Object.entries(pomodoroHistory)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!entry || !Number.isFinite(entry.start) || !Number.isFinite(entry.end)) continue;
        const id = `pomo:${dayKey}:${entry.start}:${entry.end}`;
        if (seenPomosSet.has(id)) continue;
        seenPomosSet.add(id);
        if (!isFirstInit) {
          const mins = Math.max(1, Math.round(Number(entry.minutes) || (entry.end - entry.start) / 60_000));
          coinsDelta += mins;
          focusMinutesDelta += mins;
          ticketsDelta += 1;
          sessionsDelta += 1;
        }
      }
    }

    for (const [dayKey, entries] of Object.entries(pomodoroInterrupted)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!entry || !Number.isFinite(entry.start) || !Number.isFinite(entry.end)) continue;
        const id = `int:${dayKey}:${entry.start}:${entry.end}`;
        if (seenInterruptedSet.has(id)) continue;
        seenInterruptedSet.add(id);
        const mins = Math.floor(Number(entry.elapsed) || (entry.end - entry.start) / 60_000);
        if (!isFirstInit && mins >= 1) {
          coinsDelta += mins;
          focusMinutesDelta += mins;
        }
      }
    }

    // Also snapshot workLog totals on baseline init so switching to spiral-all later stays clean
    if (isFirstInit) {
      snapshotDayTotals(workLog, pomodoroHistory, pomodoroInterrupted, input.dayCutoffHour, syncedDayMinutes, syncedNonPomoMinutes);
    }
  } else {
    // spiral-all: merge human workLog + pomodoro intervals per day for zero double-counting
    const allDays = new Set<string>([
      ...Object.keys(workLog),
      ...Object.keys(pomodoroHistory),
      ...Object.keys(pomodoroInterrupted),
    ]);

    for (const dayKey of allDays) {
      const workIntervals = collectHumanWorkIntervals(workLog[dayKey]);
      const pomoIntervals: Interval[] = [];

      const doneEntries = Array.isArray(pomodoroHistory[dayKey]) ? pomodoroHistory[dayKey] : [];
      for (const entry of doneEntries) {
        if (!entry || !Number.isFinite(entry.start) || !Number.isFinite(entry.end)) continue;
        const span = msSpanToDayMinutes(entry.start, entry.end, input.dayCutoffHour);
        if (span) pomoIntervals.push(span);

        const id = `pomo:${dayKey}:${entry.start}:${entry.end}`;
        if (!seenPomosSet.has(id)) {
          seenPomosSet.add(id);
          if (!isFirstInit) {
            ticketsDelta += 1;
            sessionsDelta += 1;
          }
        }
      }

      const intEntries = Array.isArray(pomodoroInterrupted[dayKey]) ? pomodoroInterrupted[dayKey] : [];
      for (const entry of intEntries) {
        if (!entry || !Number.isFinite(entry.start) || !Number.isFinite(entry.end)) continue;
        const elapsed = Math.floor(Number(entry.elapsed) || (entry.end - entry.start) / 60_000);
        if (elapsed >= 1) {
          const span = msSpanToDayMinutes(entry.start, entry.end, input.dayCutoffHour);
          if (span) pomoIntervals.push(span);
        }
        const id = `int:${dayKey}:${entry.start}:${entry.end}`;
        seenInterruptedSet.add(id);
      }

      const totalDayMinutes = mergeIntervals([...workIntervals, ...pomoIntervals]).totalMinutes;
      const pomoDayMinutes = mergeIntervals(pomoIntervals).totalMinutes;
      const nonPomoDayMinutes = Math.max(0, totalDayMinutes - pomoDayMinutes);

      const prevTotal = syncedDayMinutes[dayKey] || 0;
      const prevNonPomo = syncedNonPomoMinutes[dayKey] || 0;

      if (!isFirstInit) {
        const addedTotal = Math.max(0, totalDayMinutes - prevTotal);
        coinsDelta += addedTotal;
        focusMinutesDelta += addedTotal;

        const addedNonPomo = Math.max(0, nonPomoDayMinutes - prevNonPomo);
        if (addedNonPomo > 0) {
          ticketBucketMinutes += addedNonPomo;
          const unit = Math.max(1, Math.round(input.workMinutes));
          const earnedTickets = Math.floor(ticketBucketMinutes / unit);
          if (earnedTickets > 0) {
            ticketsDelta += earnedTickets;
            ticketBucketMinutes %= unit;
          }
        }
      }

      syncedDayMinutes[dayKey] = Math.max(prevTotal, totalDayMinutes);
      syncedNonPomoMinutes[dayKey] = Math.max(prevNonPomo, nonPomoDayMinutes);
    }
  }

  const pruned = pruneSyncMaps({
    baselineInitialized: true,
    seenPomos: Array.from(seenPomosSet),
    seenInterrupted: Array.from(seenInterruptedSet),
    syncedDayMinutes,
    syncedNonPomoMinutes,
    ticketBucketMinutes,
  }, input.todayKey);

  return {
    nextSyncState: pruned,
    coinsDelta,
    ticketsDelta,
    sessionsDelta,
    focusMinutesDelta,
    didInitializeBaseline: isFirstInit,
  };
}

export function importTodayFocus(
  input: Omit<SpiralSyncInput, "initializeBaselineOnly"> & { todayKey: string },
): SpiralSyncOutput {
  const { todayKey } = input;
  const prunedSync: SpiralSyncState = {
    baselineInitialized: true,
    seenPomos: (input.syncState.seenPomos || []).filter((id) => !id.startsWith(`pomo:${todayKey}:`)),
    seenInterrupted: (input.syncState.seenInterrupted || []).filter((id) => !id.startsWith(`int:${todayKey}:`)),
    syncedDayMinutes: { ...(input.syncState.syncedDayMinutes || {}), [todayKey]: 0 },
    syncedNonPomoMinutes: { ...(input.syncState.syncedNonPomoMinutes || {}), [todayKey]: 0 },
    ticketBucketMinutes: input.syncState.ticketBucketMinutes || 0,
  };

  // Scope state to todayKey only so prior days stay untouched
  const todayOnlyState: SpiralExternalState = {
    workLog: input.state?.workLog?.[todayKey] ? { [todayKey]: input.state.workLog[todayKey] } : {},
    pomodoroHistory: input.state?.pomodoroHistory?.[todayKey] ? { [todayKey]: input.state.pomodoroHistory[todayKey] } : {},
    pomodoroInterrupted: input.state?.pomodoroInterrupted?.[todayKey] ? { [todayKey]: input.state.pomodoroInterrupted[todayKey] } : {},
  };

  const res = computeSpiralSyncDelta({
    ...input,
    state: todayOnlyState,
    syncState: prunedSync,
    initializeBaselineOnly: false,
  });

  // Merge back non-today records from original syncState
  const origSeenPomos = (input.syncState.seenPomos || []).filter((id) => !id.startsWith(`pomo:${todayKey}:`));
  const origSeenInt = (input.syncState.seenInterrupted || []).filter((id) => !id.startsWith(`int:${todayKey}:`));

  return {
    ...res,
    nextSyncState: {
      baselineInitialized: true,
      seenPomos: Array.from(new Set([...origSeenPomos, ...res.nextSyncState.seenPomos])),
      seenInterrupted: Array.from(new Set([...origSeenInt, ...res.nextSyncState.seenInterrupted])),
      syncedDayMinutes: {
        ...(input.syncState.syncedDayMinutes || {}),
        [todayKey]: res.nextSyncState.syncedDayMinutes[todayKey] ?? 0,
      },
      syncedNonPomoMinutes: {
        ...(input.syncState.syncedNonPomoMinutes || {}),
        [todayKey]: res.nextSyncState.syncedNonPomoMinutes[todayKey] ?? 0,
      },
      ticketBucketMinutes: res.nextSyncState.ticketBucketMinutes,
    },
  };
}

export function syncWorkLogBaseline(
  state: SpiralExternalState | null | undefined,
  dayCutoffHour: number,
  syncState: SpiralSyncState,
): SpiralSyncState {
  const src = state || {};
  const syncedDayMinutes: Record<string, number> = { ...(syncState.syncedDayMinutes || {}) };
  const syncedNonPomoMinutes: Record<string, number> = { ...(syncState.syncedNonPomoMinutes || {}) };
  snapshotDayTotals(
    src.workLog || {},
    src.pomodoroHistory || {},
    src.pomodoroInterrupted || {},
    dayCutoffHour,
    syncedDayMinutes,
    syncedNonPomoMinutes,
  );
  return {
    ...syncState,
    baselineInitialized: true,
    syncedDayMinutes,
    syncedNonPomoMinutes,
  };
}

function collectHumanWorkIntervals(dayWork: Record<string, Array<[number, number | null]>> | undefined): Interval[] {
  if (!dayWork || typeof dayWork !== "object") return [];
  const out: Interval[] = [];
  for (const [taskKey, segs] of Object.entries(dayWork)) {
    if (isAutoWorkKey(taskKey) || !Array.isArray(segs)) continue;
    for (const seg of segs) {
      if (!Array.isArray(seg) || seg.length < 2) continue;
      const s = seg[0];
      const e = seg[1];
      if (typeof s === "number" && typeof e === "number" && Number.isFinite(s) && Number.isFinite(e) && e > s) {
        out.push([s, e]);
      }
    }
  }
  return out;
}

function snapshotDayTotals(
  workLog: Record<string, Record<string, Array<[number, number | null]>>>,
  pomodoroHistory: Record<string, SpiralPomodoroEntry[]>,
  pomodoroInterrupted: Record<string, SpiralInterruptedEntry[]>,
  dayCutoffHour: number,
  syncedDayMinutes: Record<string, number>,
  syncedNonPomoMinutes: Record<string, number>,
): void {
  const allDays = new Set<string>([
    ...Object.keys(workLog),
    ...Object.keys(pomodoroHistory),
    ...Object.keys(pomodoroInterrupted),
  ]);
  for (const dayKey of allDays) {
    const workIntervals = collectHumanWorkIntervals(workLog[dayKey]);
    const pomoIntervals: Interval[] = [];
    for (const entry of pomodoroHistory[dayKey] || []) {
      const span = msSpanToDayMinutes(entry.start, entry.end, dayCutoffHour);
      if (span) pomoIntervals.push(span);
    }
    for (const entry of pomodoroInterrupted[dayKey] || []) {
      const elapsed = Math.floor(Number(entry.elapsed) || (entry.end - entry.start) / 60_000);
      if (elapsed >= 1) {
        const span = msSpanToDayMinutes(entry.start, entry.end, dayCutoffHour);
        if (span) pomoIntervals.push(span);
      }
    }
    const totalDayMinutes = mergeIntervals([...workIntervals, ...pomoIntervals]).totalMinutes;
    const pomoDayMinutes = mergeIntervals(pomoIntervals).totalMinutes;
    syncedDayMinutes[dayKey] = Math.max(syncedDayMinutes[dayKey] || 0, totalDayMinutes);
    syncedNonPomoMinutes[dayKey] = Math.max(syncedNonPomoMinutes[dayKey] || 0, Math.max(0, totalDayMinutes - pomoDayMinutes));
  }
}

function pruneSyncMaps(state: SpiralSyncState, todayKey?: string): SpiralSyncState {
  const refMs = parseDayKeyMs(todayKey) ?? Date.now();
  const cutoffMs = refMs - MAX_RETENTION_DAYS * 86_400_000;

  const keepDay = (dayKey: string): boolean => {
    const ms = parseDayKeyMs(dayKey);
    return ms === null || ms >= cutoffMs;
  };

  const dayFromId = (id: string): string => {
    const parts = id.split(":");
    return parts.length >= 2 ? parts[1] : "";
  };

  const nextDayMinutes: Record<string, number> = {};
  for (const [k, v] of Object.entries(state.syncedDayMinutes)) {
    if (keepDay(k)) nextDayMinutes[k] = v;
  }

  const nextNonPomoMinutes: Record<string, number> = {};
  for (const [k, v] of Object.entries(state.syncedNonPomoMinutes)) {
    if (keepDay(k)) nextNonPomoMinutes[k] = v;
  }

  return {
    baselineInitialized: state.baselineInitialized,
    seenPomos: state.seenPomos.filter((id) => keepDay(dayFromId(id))),
    seenInterrupted: state.seenInterrupted.filter((id) => keepDay(dayFromId(id))),
    syncedDayMinutes: nextDayMinutes,
    syncedNonPomoMinutes: nextNonPomoMinutes,
    ticketBucketMinutes: state.ticketBucketMinutes,
  };
}

function parseDayKeyMs(dayKey: string | undefined): number | null {
  if (!dayKey) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
