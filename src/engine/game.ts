import type { GameMode, PomoGameData, RollRecord } from "../types.ts";
import { resolveRank } from "./ranks.ts";

export const MAX_ROLL_HISTORY = 100;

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

export function awardFocus(data: PomoGameData, input: FocusAwardInput): number {
  const mins = Math.max(0, Math.floor(Number.isFinite(input.minutes) ? input.minutes : 0));
  data.state.coins += mins;
  data.state.totalFocusCoins += mins;
  data.state.totalFocusMinutes += mins;

  if (input.completedSession) {
    data.state.completedSessions += 1;
    data.state.tickets += input.ticketsOverride ?? 1;
  } else if (input.ticketsOverride && input.ticketsOverride > 0) {
    data.state.tickets += Math.floor(input.ticketsOverride);
  }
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

export function prestigeForCrown(data: PomoGameData): PrestigeResult {
  const rank = resolveRank(data.state.coins, data.settings.rankTheme);
  if (!rank.isMaxRank) {
    return { ok: false, error: "not_max_rank" };
  }
  data.state.coins = 0;
  data.state.crowns += 1;
  return { ok: true };
}
