export type DataSourceMode = "standalone" | "spiral-pomodoro" | "spiral-all";
export type GameMode = "balanced" | "classic";
export type RankThemeId = "classic" | "minimalist";
export type TimerPhase = "work" | "break";
export type TimerStatus = "idle" | "running" | "paused";

export interface RollRecord {
  ts: number;
  roll: number;
  multiplier: number;
  bet: number;
  rawDelta: number;
  appliedDelta: number;
  coinsAfter: number;
}

export interface SpiralSyncState {
  baselineInitialized: boolean;
  seenPomos: string[];
  seenInterrupted: string[];
  syncedDayMinutes: Record<string, number>;
  syncedNonPomoMinutes: Record<string, number>;
  ticketBucketMinutes: number;
}

export interface PomoGameSettings {
  workMinutes: number;
  breakMinutes: number;
  gameMode: GameMode;
  dataSource: DataSourceMode;
  rankTheme: RankThemeId;
  soundEnabled: boolean;
  showRankInStatusBar: boolean;
}

export interface PomoGameState {
  coins: number;
  crowns: number;
  tickets: number;
  totalFocusCoins: number;
  totalDiceNet: number;
  totalFocusMinutes: number;
  completedSessions: number;
  rollHistory: RollRecord[];
  spiralSync: SpiralSyncState;
}

export interface PomoGameData {
  schemaVersion: 1;
  settings: PomoGameSettings;
  state: PomoGameState;
}

export function createEmptySpiralSyncState(): SpiralSyncState {
  return {
    baselineInitialized: false,
    seenPomos: [],
    seenInterrupted: [],
    syncedDayMinutes: {},
    syncedNonPomoMinutes: {},
    ticketBucketMinutes: 0,
  };
}

export function createDefaultData(): PomoGameData {
  return {
    schemaVersion: 1,
    settings: {
      workMinutes: 25,
      breakMinutes: 5,
      gameMode: "balanced",
      dataSource: "standalone",
      rankTheme: "classic",
      soundEnabled: true,
      showRankInStatusBar: true,
    },
    state: {
      coins: 0,
      crowns: 0,
      tickets: 0,
      totalFocusCoins: 0,
      totalDiceNet: 0,
      totalFocusMinutes: 0,
      completedSessions: 0,
      rollHistory: [],
      spiralSync: createEmptySpiralSyncState(),
    },
  };
}

export function normalizeData(raw: unknown): PomoGameData {
  const base = createDefaultData();
  if (!raw || typeof raw !== "object") return base;
  const src = raw as Partial<PomoGameData>;

  if (src.settings && typeof src.settings === "object") {
    const s = src.settings;
    base.settings.workMinutes = clampInt(s.workMinutes, 1, 240, base.settings.workMinutes);
    base.settings.breakMinutes = clampInt(s.breakMinutes, 1, 120, base.settings.breakMinutes);
    if (s.gameMode === "balanced" || s.gameMode === "classic") {
      base.settings.gameMode = s.gameMode;
    }
    if (s.dataSource === "standalone" || s.dataSource === "spiral-pomodoro" || s.dataSource === "spiral-all") {
      base.settings.dataSource = s.dataSource;
    }
    if (s.rankTheme === "classic" || s.rankTheme === "minimalist") {
      base.settings.rankTheme = s.rankTheme;
    }
    if (typeof s.soundEnabled === "boolean") base.settings.soundEnabled = s.soundEnabled;
    if (typeof s.showRankInStatusBar === "boolean") base.settings.showRankInStatusBar = s.showRankInStatusBar;
  }

  if (src.state && typeof src.state === "object") {
    const st = src.state;
    base.state.coins = nonNegInt(st.coins, 0);
    base.state.crowns = nonNegInt(st.crowns, 0);
    base.state.tickets = nonNegInt(st.tickets, 0);
    base.state.totalFocusCoins = nonNegInt(st.totalFocusCoins, 0);
    base.state.totalDiceNet = Number.isFinite(Number(st.totalDiceNet)) ? Math.trunc(Number(st.totalDiceNet)) : 0;
    base.state.totalFocusMinutes = nonNegInt(st.totalFocusMinutes, 0);
    base.state.completedSessions = nonNegInt(st.completedSessions, 0);
    if (Array.isArray(st.rollHistory)) {
      base.state.rollHistory = st.rollHistory
        .filter((r): r is RollRecord => Boolean(r && typeof r === "object" && Number.isFinite(Number(r.roll))))
        .slice(0, 100);
    }
    if (st.spiralSync && typeof st.spiralSync === "object") {
      const sp = st.spiralSync;
      base.state.spiralSync.baselineInitialized = Boolean(sp.baselineInitialized);
      if (Array.isArray(sp.seenPomos)) {
        base.state.spiralSync.seenPomos = sp.seenPomos.filter((x): x is string => typeof x === "string");
      }
      if (Array.isArray(sp.seenInterrupted)) {
        base.state.spiralSync.seenInterrupted = sp.seenInterrupted.filter((x): x is string => typeof x === "string");
      }
      if (sp.syncedDayMinutes && typeof sp.syncedDayMinutes === "object") {
        for (const [k, v] of Object.entries(sp.syncedDayMinutes)) {
          if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
            base.state.spiralSync.syncedDayMinutes[k] = Math.floor(v);
          }
        }
      }
      if (sp.syncedNonPomoMinutes && typeof sp.syncedNonPomoMinutes === "object") {
        for (const [k, v] of Object.entries(sp.syncedNonPomoMinutes)) {
          if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
            base.state.spiralSync.syncedNonPomoMinutes[k] = Math.floor(v);
          }
        }
      }
      base.state.spiralSync.ticketBucketMinutes = nonNegInt(sp.ticketBucketMinutes, 0);
    }
  }

  return base;
}

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function nonNegInt(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.floor(n));
}
