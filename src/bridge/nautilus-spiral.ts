import type { DataSourceMode, SpiralSyncState } from "../types.ts";
import { getTicketUnitMinutes } from "../engine/game.ts";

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

export interface SpiralSnapshotLike {
  today?: string;
  dayCutoff?: number;
  journal?: string | null;
  main?: {
    done: number;
    total: number;
    tasks?: Array<{ label: string; state: string }>;
  } | null;
  doing?: Array<{ label: string; main?: boolean; start?: number | null; link?: string }> | null;
  todo?: {
    rows?: Array<{ label: string; ref?: string; link?: string }>;
  };
}

export interface SpiralTaskCandidate {
  label: string;
  main: boolean;
  refPath: string;
  refLine?: number;
  isDoing: boolean;
}

export interface SpiralParsedItem {
  kind?: string;
  state?: string;
  line?: number;
  label?: string;
  kw?: string | null;
  inheritedFrom?: number | null;
  inheritedLabel?: string | null;
}

export interface NautilusSpiralApiLike {
  version: number;
  pluginId?: string;
  dayCutoff?: () => number;
  today?: () => { format: (fmt?: string) => string } | string;
  todayPath?: () => string;
  openToday?: (reuse?: boolean) => Promise<unknown>;
  isPomodoroModalOpen?: () => boolean;
  parseJournal?: (content: string, cfg?: unknown) => SpiralParsedItem[];
  snapshot?: (opts?: Record<string, unknown>) => Promise<SpiralSnapshotLike>;
  getConfig?: () => { format?: string; dayCutoff?: number };
  getState?: () => SpiralExternalState;
  getPomodoroSummary?: (nowMs?: number) => SpiralPomodoroSummary | null;
  startPomodoro?: (minutes?: number | null, taskSpec?: Record<string, unknown> | null) => Promise<unknown>;
  stopPomodoro?: (completed?: boolean, opts?: Record<string, unknown>) => Promise<unknown>;
}

export type Interval = [number, number];

export interface SyncedFocusItem {
  ts: number;
  minutes: number;
  coins: number;
  bonusCoins: number;
  label: string;
  completed: boolean;
  isMainline: boolean;
}

export interface SpiralSyncInput {
  mode: Exclude<DataSourceMode, "standalone">;
  state: SpiralExternalState | null | undefined;
  dayCutoffHour: number;
  workMinutes: number;
  syncState: SpiralSyncState;
  initializeBaselineOnly?: boolean;
  todayKey?: string;
  mainlineLabels?: ReadonlySet<string>;
  mainlineBonusEnabled?: boolean;
  nowMs?: number;
}

export interface SpiralSyncOutput {
  nextSyncState: SpiralSyncState;
  coinsDelta: number;
  bonusCoinsDelta: number;
  ticketsDelta: number;
  sessionsDelta: number;
  focusMinutesDelta: number;
  didInitializeBaseline: boolean;
  focusItems: SyncedFocusItem[];
}

export interface MainlineClearCheckInput {
  todayKey: string;
  mainSummary: { done: number; total: number } | null | undefined;
  syncState: SpiralSyncState;
  enabled: boolean;
}

export interface MainlineClearReward {
  awarded: boolean;
  coinsDelta: number;
  ticketsDelta: number;
  nextSyncState: SpiralSyncState;
}

export const MAINLINE_CLEAR_BONUS_COINS = 30;
export const MAINLINE_CLEAR_BONUS_TICKETS = 1;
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

export function normalizeTaskKey(label: string): string {
  return String(label || "")
    .replace(/\[#[ABC]\]/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function spiralWorkKey(label: string): string {
  return String(label || "")
    .replace(/\[#[ABC]\]\s*/gi, "")
    .replace(/\s*←\s*\S+\s*$/, "")
    .trim();
}

function resolveVaultPath(rawPathOrUri: string | null | undefined, fallback: string): string {
  const raw = String(rawPathOrUri || "").trim();
  if (!raw) return fallback;
  if (raw.startsWith("obsidian://")) {
    if (fallback) return fallback;
    const queryIdx = raw.indexOf("?");
    if (queryIdx !== -1) {
      const params = new URLSearchParams(raw.slice(queryIdx + 1));
      const note = params.get("note");
      if (note) return note.trim();
    }
    return "";
  }
  return raw;
}

export function findSpiralTaskItem(
  items: ReadonlyArray<SpiralParsedItem>,
  targetLabel: string,
  refLine?: number,
): SpiralParsedItem | null {
  const openTasks = items.filter((item) => item.kind === "task" && item.state !== "done");
  if (openTasks.length === 0) return null;

  const targetExact = spiralWorkKey(targetLabel);
  if (targetExact) {
    const exactMatches = openTasks.filter((item) => {
      const raw = item.inheritedFrom != null ? (item.inheritedLabel || item.label || "") : (item.label || "");
      return spiralWorkKey(raw) === targetExact;
    });
    if (exactMatches.length > 0) {
      if (refLine != null && exactMatches.length > 1) {
        const lineHit = exactMatches.find((item) => item.line === refLine || item.line === refLine - 1);
        if (lineHit) return lineHit;
      }
      return exactMatches[0];
    }
  }

  const targetNorm = normalizeTaskKey(targetLabel);
  if (targetNorm) {
    const ciMatches = openTasks.filter((item) => {
      const raw = item.inheritedFrom != null ? (item.inheritedLabel || item.label || "") : (item.label || "");
      return normalizeTaskKey(spiralWorkKey(raw)) === targetNorm;
    });
    if (ciMatches.length > 0) {
      if (refLine != null && ciMatches.length > 1) {
        const lineHit = ciMatches.find((item) => item.line === refLine || item.line === refLine - 1);
        if (lineHit) return lineHit;
      }
      return ciMatches[0];
    }
  }

  return null;
}

export function isMainlineTask(label: string, mainlineLabels?: ReadonlySet<string>): boolean {
  if (!label) return false;
  if (/\[#A\]/i.test(label)) return true;
  if (!mainlineLabels || mainlineLabels.size === 0) return false;
  return mainlineLabels.has(normalizeTaskKey(label));
}

export function collectMainlineLabelsFromSnapshot(snap: SpiralSnapshotLike | null | undefined): Set<string> {
  const out = new Set<string>();
  if (!snap) return out;
  for (const t of snap.main?.tasks || []) {
    const norm = normalizeTaskKey(t.label);
    if (norm) out.add(norm);
  }
  for (const d of snap.doing || []) {
    if (d.main) {
      const norm = normalizeTaskKey(d.label);
      if (norm) out.add(norm);
    }
  }
  return out;
}

export function extractSpiralTaskCandidates(
  snap: SpiralSnapshotLike | null | undefined,
  defaultJournalPath = "",
): SpiralTaskCandidate[] {
  if (!snap) return [];
  const seen = new Set<string>();
  const out: SpiralTaskCandidate[] = [];
  const journalPath = resolveVaultPath(snap.journal, defaultJournalPath);

  for (const d of snap.doing || []) {
    if (!d.label || isAutoWorkKey(d.label)) continue;
    const key = normalizeTaskKey(d.label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      label: d.label.trim(),
      main: Boolean(d.main),
      refPath: journalPath,
      isDoing: true,
    });
  }

  for (const row of snap.todo?.rows || []) {
    if (!row.label || isAutoWorkKey(row.label)) continue;
    const key = normalizeTaskKey(row.label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    let refPath = journalPath;
    let refLine: number | undefined;
    if (row.ref) {
      const colonIdx = row.ref.indexOf(":");
      if (colonIdx !== -1 && colonIdx < row.ref.length - 1) {
        const linePart = row.ref.slice(0, colonIdx).trim();
        if (/^\d+$/.test(linePart)) {
          refLine = Number(linePart);
        }
        refPath = row.ref.slice(colonIdx + 1).trim() || refPath;
      }
    }
    out.push({
      label: row.label.trim(),
      main: /\[#A\]/i.test(row.label),
      refPath,
      ...(refLine !== undefined ? { refLine } : {}),
      isDoing: false,
    });
    if (out.length >= 6) break;
  }

  return out.slice(0, 6);
}

export function checkMainlineClearReward(input: MainlineClearCheckInput): MainlineClearReward {
  const claimed = new Set(input.syncState.claimedMainlineDays || []);
  if (
    !input.enabled ||
    !input.todayKey ||
    !input.mainSummary ||
    input.mainSummary.total <= 0 ||
    input.mainSummary.done < input.mainSummary.total ||
    claimed.has(input.todayKey)
  ) {
    return {
      awarded: false,
      coinsDelta: 0,
      ticketsDelta: 0,
      nextSyncState: input.syncState,
    };
  }

  claimed.add(input.todayKey);
  return {
    awarded: true,
    coinsDelta: MAINLINE_CLEAR_BONUS_COINS,
    ticketsDelta: MAINLINE_CLEAR_BONUS_TICKETS,
    nextSyncState: {
      ...input.syncState,
      claimedMainlineDays: Array.from(claimed),
    },
  };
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
  const bonusEnabled = Boolean(input.mainlineBonusEnabled);
  const unit = getTicketUnitMinutes(input.workMinutes);

  let coinsDelta = 0;
  let bonusCoinsDelta = 0;
  let ticketsDelta = 0;
  let sessionsDelta = 0;
  let focusMinutesDelta = 0;
  const focusItems: SyncedFocusItem[] = [];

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
          const label = (entry.label || "").trim();
          const isMain = bonusEnabled && isMainlineTask(label, input.mainlineLabels);
          const totalCoins = isMain ? Math.round(mins * 1.5) : mins;
          const bonus = totalCoins - mins;
          coinsDelta += totalCoins;
          bonusCoinsDelta += bonus;
          focusMinutesDelta += mins;
          ticketBucketMinutes += Math.max(unit, mins);
          const earnedTickets = Math.floor(ticketBucketMinutes / unit);
          if (earnedTickets > 0) {
            ticketsDelta += earnedTickets;
            ticketBucketMinutes %= unit;
          }
          sessionsDelta += 1;
          focusItems.push({
            ts: entry.end,
            minutes: mins,
            coins: totalCoins,
            bonusCoins: bonus,
            label: label || "Nautilus Spiral · Pomodoro",
            completed: true,
            isMainline: isMain,
          });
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
          const label = (entry.label || "").trim();
          const isMain = bonusEnabled && isMainlineTask(label, input.mainlineLabels);
          const totalCoins = isMain ? Math.round(mins * 1.5) : mins;
          const bonus = totalCoins - mins;
          coinsDelta += totalCoins;
          bonusCoinsDelta += bonus;
          focusMinutesDelta += mins;
          ticketBucketMinutes += mins;
          const earnedTickets = Math.floor(ticketBucketMinutes / unit);
          if (earnedTickets > 0) {
            ticketsDelta += earnedTickets;
            ticketBucketMinutes %= unit;
          }
          focusItems.push({
            ts: entry.end,
            minutes: mins,
            coins: totalCoins,
            bonusCoins: bonus,
            label: label || "Nautilus Spiral · Partial",
            completed: false,
            isMainline: isMain,
          });
        }
      }
    }

    if (isFirstInit) {
      snapshotDayTotals(workLog, pomodoroHistory, pomodoroInterrupted, input.dayCutoffHour, syncedDayMinutes, syncedNonPomoMinutes);
    }
  } else {
    const allDays = new Set<string>([
      ...Object.keys(workLog),
      ...Object.keys(pomodoroHistory),
      ...Object.keys(pomodoroInterrupted),
    ]);

    for (const dayKey of allDays) {
      const workIntervals = collectHumanWorkIntervals(workLog[dayKey]);
      const pomoIntervals: Interval[] = [];
      let newDayPomoMins = 0;
      const newPomoItems: SyncedFocusItem[] = [];

      const doneEntries = Array.isArray(pomodoroHistory[dayKey]) ? pomodoroHistory[dayKey] : [];
      for (const entry of doneEntries) {
        if (!entry || !Number.isFinite(entry.start) || !Number.isFinite(entry.end)) continue;
        const span = msSpanToDayMinutes(entry.start, entry.end, input.dayCutoffHour);
        if (span) pomoIntervals.push(span);

        const id = `pomo:${dayKey}:${entry.start}:${entry.end}`;
        if (!seenPomosSet.has(id)) {
          seenPomosSet.add(id);
          if (!isFirstInit) {
            const mins = Math.max(1, Math.round(Number(entry.minutes) || (entry.end - entry.start) / 60_000));
            const label = (entry.label || "").trim();
            const isMain = bonusEnabled && isMainlineTask(label, input.mainlineLabels);
            newDayPomoMins += mins;
            ticketBucketMinutes += Math.max(unit, mins);
            sessionsDelta += 1;
            newPomoItems.push({
              ts: entry.end,
              minutes: mins,
              coins: isMain ? Math.round(mins * 1.5) : mins,
              bonusCoins: isMain ? Math.round(mins * 1.5) - mins : 0,
              label: label || "Nautilus Spiral · Pomodoro",
              completed: true,
              isMainline: isMain,
            });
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
        if (!seenInterruptedSet.has(id)) {
          seenInterruptedSet.add(id);
          if (!isFirstInit && elapsed >= 1) {
            const label = (entry.label || "").trim();
            const isMain = bonusEnabled && isMainlineTask(label, input.mainlineLabels);
            newDayPomoMins += elapsed;
            ticketBucketMinutes += elapsed;
            newPomoItems.push({
              ts: entry.end,
              minutes: elapsed,
              coins: isMain ? Math.round(elapsed * 1.5) : elapsed,
              bonusCoins: isMain ? Math.round(elapsed * 1.5) - elapsed : 0,
              label: label || "Nautilus Spiral · Partial",
              completed: false,
              isMainline: isMain,
            });
          }
        }
      }

      const totalDayMinutes = mergeIntervals([...workIntervals, ...pomoIntervals]).totalMinutes;
      const pomoDayMinutes = mergeIntervals(pomoIntervals).totalMinutes;
      const nonPomoDayMinutes = Math.max(0, totalDayMinutes - pomoDayMinutes);

      const prevTotal = syncedDayMinutes[dayKey] || 0;
      const prevNonPomo = syncedNonPomoMinutes[dayKey] || 0;

      if (!isFirstInit) {
        const addedTotal = Math.max(0, totalDayMinutes - prevTotal);
        focusMinutesDelta += addedTotal;

        // Attribute coins cleanly without double counting overlapping pomodoros + workLog
        let remainingAdded = addedTotal;
        for (const pItem of newPomoItems) {
          if (remainingAdded <= 0) break;
          const creditedMins = Math.min(remainingAdded, pItem.minutes);
          const totalCoins = pItem.isMainline ? Math.round(creditedMins * 1.5) : creditedMins;
          const bonus = totalCoins - creditedMins;
          coinsDelta += totalCoins;
          bonusCoinsDelta += bonus;
          remainingAdded -= creditedMins;
          focusItems.push({
            ...pItem,
            minutes: creditedMins,
            coins: totalCoins,
            bonusCoins: bonus,
          });
        }

        if (remainingAdded > 0) {
          const primaryTask = pickPrimaryWorkLogTask(workLog[dayKey]);
          const isMain = bonusEnabled && Boolean(primaryTask && isMainlineTask(primaryTask, input.mainlineLabels));
          const totalCoins = isMain ? Math.round(remainingAdded * 1.5) : remainingAdded;
          const bonus = totalCoins - remainingAdded;
          coinsDelta += totalCoins;
          bonusCoinsDelta += bonus;
          focusItems.push({
            ts: input.nowMs ?? Date.now(),
            minutes: remainingAdded,
            coins: totalCoins,
            bonusCoins: bonus,
            label: primaryTask || "Nautilus Spiral · Focus",
            completed: false,
            isMainline: isMain,
          });
        }

        const addedNonPomo = Math.max(0, nonPomoDayMinutes - prevNonPomo);
        if (addedNonPomo > 0) {
          ticketBucketMinutes += addedNonPomo;
        }
        const earnedTickets = Math.floor(ticketBucketMinutes / unit);
        if (earnedTickets > 0) {
          ticketsDelta += earnedTickets;
          ticketBucketMinutes %= unit;
        }
      }

      void newDayPomoMins;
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
    claimedMainlineDays: Array.from(new Set(input.syncState.claimedMainlineDays || [])),
  }, input.todayKey);

  return {
    nextSyncState: pruned,
    coinsDelta,
    bonusCoinsDelta,
    ticketsDelta,
    sessionsDelta,
    focusMinutesDelta,
    didInitializeBaseline: isFirstInit,
    focusItems,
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
    claimedMainlineDays: [...(input.syncState.claimedMainlineDays || [])],
  };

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
      claimedMainlineDays: res.nextSyncState.claimedMainlineDays,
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

function pickPrimaryWorkLogTask(dayWork: Record<string, Array<[number, number | null]>> | undefined): string {
  if (!dayWork || typeof dayWork !== "object") return "";
  let bestKey = "";
  let latestEnd = -1;
  for (const [taskKey, segs] of Object.entries(dayWork)) {
    if (isAutoWorkKey(taskKey) || !Array.isArray(segs)) continue;
    for (const seg of segs) {
      if (Array.isArray(seg) && typeof seg[1] === "number" && seg[1] > latestEnd) {
        latestEnd = seg[1];
        bestKey = taskKey;
      }
    }
  }
  return bestKey;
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
    claimedMainlineDays: (state.claimedMainlineDays || []).filter((d) => keepDay(d)),
  };
}

function parseDayKeyMs(dayKey: string | undefined): number | null {
  if (!dayKey) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
