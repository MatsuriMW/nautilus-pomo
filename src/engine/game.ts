import type { DataSourceMode, FocusRecord, GameMode, PomoGameData, RollRecord } from "../types.ts";
import { resolveRank } from "./ranks.ts";

export const MAX_ROLL_HISTORY = 100;
export const MAX_FOCUS_HISTORY = 100;
export const DEFAULT_TICKET_UNIT_MINUTES = 25;

export const DICE_MULTIPLIERS: Readonly<Record<number, number>> = Object.freeze({
  1: -4,
  2: -2,
  3: -1,
  4: -0.5,
  5: 0.5,
  6: 1,
  7: 2,
  8: 4,
});

export interface FocusAwardInput {
  minutes: number;
  completedSession: boolean;
  ticketsOverride?: number;
  dayKey?: string;
  label?: string;
  source?: DataSourceMode;
  ts?: number;
  coinsOverride?: number;
  isMainline?: boolean;
  bonusCoins?: number;
}

export function getTicketUnitMinutes(workMinutes: number): number {
  const safe = Math.round(Number(workMinutes) || DEFAULT_TICKET_UNIT_MINUTES);
  return Math.min(DEFAULT_TICKET_UNIT_MINUTES, Math.max(1, safe));
}

export function claimDailyFirstTicketBonus(data: PomoGameData, dayKey?: string): number {
  const key = String(dayKey || "").trim();
  if (!key || data.state.lastDailyTicketDay === key) {
    return 0;
  }
  data.state.lastDailyTicketDay = key;
  data.state.tickets += 1;
  return 1;
}

export function applyFocusTicketProgress(
  data: PomoGameData,
  opts: { minutes: number; completedSession: boolean; dayKey?: string },
): {
  earnedTickets: number;
  baseTickets: number;
  dailyBonusTickets: number;
  progressMinutes: number;
  unitMinutes: number;
} {
  const unitMinutes = getTicketUnitMinutes(data.settings.workMinutes);
  const mins = Math.max(0, Math.floor(Number.isFinite(opts.minutes) ? opts.minutes : 0));
  const credited = opts.completedSession ? Math.max(unitMinutes, mins) : mins;

  let bucket = Math.max(0, Math.floor(data.state.ticketProgressMinutes || 0)) + credited;
  const baseTickets = Math.floor(bucket / unitMinutes);
  bucket %= unitMinutes;

  data.state.ticketProgressMinutes = bucket;
  data.state.spiralSync.ticketBucketMinutes = bucket;
  data.state.tickets += baseTickets;

  const dailyBonusTickets = baseTickets > 0 ? claimDailyFirstTicketBonus(data, opts.dayKey) : 0;
  return {
    earnedTickets: baseTickets + dailyBonusTickets,
    baseTickets,
    dailyBonusTickets,
    progressMinutes: bucket,
    unitMinutes,
  };
}

export interface RollDiceResult {
  ok: boolean;
  error?: "no_coins" | "no_tickets" | "invalid_bet";
  record?: RollRecord;
}

export interface PrestigeResult {
  ok: boolean;
  error?: "not_max_rank";
}

export interface RollStats {
  totalRolls: number;
  winCount: number;
  winRatePct: number;
  biggestWin: number;
  biggestLoss: number;
  currentStreak: { type: "win" | "loss" | "none"; count: number };
  bestWinStreak: number;
}

export function getMaxBet(coins: number, gameMode: GameMode): number {
  const safeCoins = Math.max(0, Math.floor(coins));
  if (safeCoins <= 0) return 0;
  if (gameMode === "classic") return safeCoins;
  return Math.min(safeCoins, Math.max(1, Math.floor(safeCoins * 0.25)));
}

export function canRollDice(data: PomoGameData): { ok: boolean; reason?: "no_coins" | "no_tickets" } {
  if (data.state.coins <= 0) return { ok: false, reason: "no_coins" };
  if (data.settings.gameMode === "balanced" && data.state.tickets < 1) {
    return { ok: false, reason: "no_tickets" };
  }
  return { ok: true };
}

export function recordFocusSession(data: PomoGameData, input: FocusAwardInput): FocusRecord | null {
  const mins = Math.max(0, Math.floor(Number.isFinite(input.minutes) ? input.minutes : 0));
  if (mins <= 0) return null;
  const coins = input.coinsOverride != null ? Math.max(0, Math.floor(input.coinsOverride)) : mins;
  const rec: FocusRecord = {
    ts: input.ts ?? Date.now(),
    minutes: mins,
    coins,
    label: (input.label ?? data.state.currentTaskLabel ?? "").trim(),
    completed: input.completedSession,
    source: input.source ?? data.settings.dataSource,
    ...(input.isMainline ? { isMainline: true } : {}),
    ...(input.bonusCoins && input.bonusCoins > 0 ? { bonusCoins: Math.floor(input.bonusCoins) } : {}),
  };
  data.state.focusHistory = [rec, ...data.state.focusHistory].slice(0, MAX_FOCUS_HISTORY);
  return rec;
}

export function awardFocus(data: PomoGameData, input: FocusAwardInput): number {
  const mins = Math.max(0, Math.floor(Number.isFinite(input.minutes) ? input.minutes : 0));
  data.state.coins += mins;
  data.state.totalFocusCoins += mins;
  data.state.totalFocusMinutes += mins;

  if (input.completedSession) {
    data.state.completedSessions += 1;
  }

  if (input.ticketsOverride != null) {
    const extra = Math.max(0, Math.floor(input.ticketsOverride));
    if (extra > 0) {
      data.state.tickets += extra;
    }
  } else {
    applyFocusTicketProgress(data, {
      minutes: mins,
      completedSession: input.completedSession,
      dayKey: input.dayKey,
    });
  }

  recordFocusSession(data, input);
  return mins;
}

export function rollDice(
  data: PomoGameData,
  betInput: number,
  opts: { rng?: () => number; now?: number } = {},
): RollDiceResult {
  const check = canRollDice(data);
  if (!check.ok) {
    return { ok: false, error: check.reason };
  }

  const maxBet = getMaxBet(data.state.coins, data.settings.gameMode);
  const bet = Math.floor(Number(betInput));
  if (!Number.isFinite(bet) || bet < 1 || bet > maxBet) {
    return { ok: false, error: "invalid_bet" };
  }

  const rng = opts.rng ?? Math.random;
  const rawRoll = Math.floor(rng() * 8) + 1;
  const roll = Math.min(8, Math.max(1, rawRoll));
  const multiplier = DICE_MULTIPLIERS[roll];
  const rawDelta = Math.sign(multiplier) * Math.max(1, Math.trunc(Math.abs(bet * multiplier)));
  const coinsBefore = data.state.coins;
  const coinsAfter = Math.max(0, coinsBefore + rawDelta);
  const appliedDelta = coinsAfter - coinsBefore;

  if (data.settings.gameMode === "balanced") {
    data.state.tickets = Math.max(0, data.state.tickets - 1);
  }
  data.state.coins = coinsAfter;
  data.state.totalDiceNet += appliedDelta;

  const record: RollRecord = {
    ts: opts.now ?? Date.now(),
    roll,
    multiplier,
    bet,
    rawDelta,
    appliedDelta,
    coinsAfter,
  };

  data.state.rollHistory = [record, ...data.state.rollHistory].slice(0, MAX_ROLL_HISTORY);
  return { ok: true, record };
}

export function computeRollStats(historyNewestFirst: ReadonlyArray<RollRecord>): RollStats {
  const totalRolls = historyNewestFirst.length;
  if (totalRolls === 0) {
    return {
      totalRolls: 0,
      winCount: 0,
      winRatePct: 0,
      biggestWin: 0,
      biggestLoss: 0,
      currentStreak: { type: "none", count: 0 },
      bestWinStreak: 0,
    };
  }

  let winCount = 0;
  let biggestWin = 0;
  let biggestLoss = 0;

  for (const r of historyNewestFirst) {
    if (r.multiplier > 0) winCount += 1;
    if (r.appliedDelta > biggestWin) biggestWin = r.appliedDelta;
    if (r.appliedDelta < biggestLoss) biggestLoss = r.appliedDelta;
  }

  // Current streak from newest record
  const firstIsWin = historyNewestFirst[0].multiplier > 0;
  let streakCount = 0;
  for (const r of historyNewestFirst) {
    if ((r.multiplier > 0) === firstIsWin) {
      streakCount += 1;
    } else {
      break;
    }
  }

  // Best win streak scanning oldest -> newest
  let bestWinStreak = 0;
  let run = 0;
  for (let i = historyNewestFirst.length - 1; i >= 0; i--) {
    if (historyNewestFirst[i].multiplier > 0) {
      run += 1;
      if (run > bestWinStreak) bestWinStreak = run;
    } else {
      run = 0;
    }
  }

  return {
    totalRolls,
    winCount,
    winRatePct: Math.round((winCount / totalRolls) * 100),
    biggestWin,
    biggestLoss,
    currentStreak: {
      type: firstIsWin ? "win" : "loss",
      count: streakCount,
    },
    bestWinStreak,
  };
}

export function prestigeForCrown(data: PomoGameData): PrestigeResult {
  const rank = resolveRank(data.state.coins, data.settings.rankTheme);
  if (!rank.isMaxRank) {
    return { ok: false, error: "not_max_rank" };
  }
  data.state.coins = 0;
  data.state.crowns += 1;
  return { ok: true };
}
