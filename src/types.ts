export type DataSourceMode = "standalone" | "spiral-pomodoro" | "spiral-all";
export type GameMode = "balanced" | "classic";
export type RankThemeId = "classic" | "minimalist";
export type SoundProfile = "soft" | "arcade";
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

export interface FocusRecord {
  ts: number;
  minutes: number;
  coins: number;
  label: string;
  completed: boolean;
  source: DataSourceMode;
  isMainline?: boolean;
  bonusCoins?: number;
}

export interface FloatingPos {
  x: number;
  y: number;
}

export interface SpiralSyncState {
  baselineInitialized: boolean;
  seenPomos: string[];
  seenInterrupted: string[];
  syncedDayMinutes: Record<string, number>;
  syncedNonPomoMinutes: Record<string, number>;
  ticketBucketMinutes: number;
  claimedMainlineDays: string[];
}

export interface PomoGameSettings {
  workMinutes: number;
  breakMinutes: number;
  gameMode: GameMode;
  dataSource: DataSourceMode;
  rankTheme: RankThemeId;
  soundEnabled: boolean;
  soundVolume: number;
  soundProfile: SoundProfile;
  customSoundFolder: string;
  desktopNotifications: boolean;
  showRankInStatusBar: boolean;
  floatingWidget: boolean;
  writeToDailyNote: boolean;
  spiralAutoBreak: boolean;
  spiralMainlineBonus: boolean;
}

export interface PomoGameState {
  coins: number;
  crowns: number;
  tickets: number;
  totalFocusCoins: number;
  totalDiceNet: number;
  totalFocusMinutes: number;
  completedSessions: number;
  currentTaskLabel: string;
  floatingPos: FloatingPos | null;
  ticketProgressMinutes: number;
  lastDailyTicketDay: string;
  rollHistory: RollRecord[];
  focusHistory: FocusRecord[];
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
    claimedMainlineDays: [],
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
      soundVolume: 75,
      soundProfile: "soft",
      customSoundFolder: "",
      desktopNotifications: true,
      showRankInStatusBar: true,
      floatingWidget: false,
      writeToDailyNote: true,
      spiralAutoBreak: true,
      spiralMainlineBonus: true,
    },
    state: {
      coins: 0,
      crowns: 0,
      tickets: 0,
      totalFocusCoins: 0,
      totalDiceNet: 0,
      totalFocusMinutes: 0,
      completedSessions: 0,
      currentTaskLabel: "",
      floatingPos: null,
      ticketProgressMinutes: 0,
      lastDailyTicketDay: "",
      rollHistory: [],
      focusHistory: [],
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
    base.settings.soundVolume = clampInt(s.soundVolume, 0, 100, base.settings.soundVolume);
    if (s.soundProfile === "soft" || s.soundProfile === "arcade") {
      base.settings.soundProfile = s.soundProfile;
    }
    if (typeof s.customSoundFolder === "string") {
      base.settings.customSoundFolder = s.customSoundFolder.trim().replace(/\/+$/, "");
    }
    if (typeof s.desktopNotifications === "boolean") base.settings.desktopNotifications = s.desktopNotifications;
    if (typeof s.showRankInStatusBar === "boolean") base.settings.showRankInStatusBar = s.showRankInStatusBar;
    if (typeof s.floatingWidget === "boolean") base.settings.floatingWidget = s.floatingWidget;
    if (typeof s.writeToDailyNote === "boolean") base.settings.writeToDailyNote = s.writeToDailyNote;
    if (typeof s.spiralAutoBreak === "boolean") base.settings.spiralAutoBreak = s.spiralAutoBreak;
    if (typeof s.spiralMainlineBonus === "boolean") base.settings.spiralMainlineBonus = s.spiralMainlineBonus;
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
    if (typeof st.currentTaskLabel === "string") {
      base.state.currentTaskLabel = st.currentTaskLabel.slice(0, 120);
    }
    if (
      st.floatingPos &&
      typeof st.floatingPos === "object" &&
      Number.isFinite(Number(st.floatingPos.x)) &&
      Number.isFinite(Number(st.floatingPos.y))
    ) {
      base.state.floatingPos = {
        x: Math.round(Number(st.floatingPos.x)),
        y: Math.round(Number(st.floatingPos.y)),
      };
    }
    if (Array.isArray(st.rollHistory)) {
      base.state.rollHistory = st.rollHistory
        .filter((r): r is RollRecord => Boolean(r && typeof r === "object" && Number.isFinite(Number(r.roll))))
        .slice(0, 100);
    }
    if (Array.isArray(st.focusHistory)) {
      base.state.focusHistory = st.focusHistory
        .filter((f): f is FocusRecord => Boolean(f && typeof f === "object" && Number.isFinite(Number(f.minutes))))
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
      if (Array.isArray(sp.claimedMainlineDays)) {
        base.state.spiralSync.claimedMainlineDays = sp.claimedMainlineDays.filter((x): x is string => typeof x === "string");
      }
    }
    base.state.ticketProgressMinutes =
      st.ticketProgressMinutes != null
        ? nonNegInt(st.ticketProgressMinutes, 0)
        : base.state.spiralSync.ticketBucketMinutes;
    if (typeof st.lastDailyTicketDay === "string") {
      base.state.lastDailyTicketDay = st.lastDailyTicketDay.trim().slice(0, 20);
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
