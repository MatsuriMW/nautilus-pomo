import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createDefaultData } from "../src/types.ts";
import { awardFocus, canRollDice, computeRollStats, getMaxBet, prestigeForCrown, rollDice } from "../src/engine/game.ts";
import { getRankLadder, resolveRank } from "../src/engine/ranks.ts";

describe("rank ladder", () => {
  it("resolves exact boundary thresholds and 454 coins as Herald V (54/100)", () => {
    const r0 = resolveRank(0, "classic");
    assert.equal(r0.tierName, "Herald");
    assert.equal(r0.star, 1);
    assert.equal(r0.progressCoins, 0);
    assert.equal(r0.stepCoins, 100);

    const r99 = resolveRank(99, "classic");
    assert.equal(r99.tierName, "Herald");
    assert.equal(r99.star, 1);
    assert.equal(r99.progressCoins, 99);

    const r100 = resolveRank(100, "classic");
    assert.equal(r100.tierName, "Herald");
    assert.equal(r100.star, 2);
    assert.equal(r100.progressCoins, 0);

    const r454 = resolveRank(454, "classic");
    assert.equal(r454.tierName, "Herald");
    assert.equal(r454.romanStar, "V");
    assert.equal(r454.progressCoins, 54);
    assert.equal(r454.stepCoins, 100);
    assert.equal(r454.isMaxRank, false);

    const rMax = resolveRank(8500, "classic");
    assert.equal(rMax.tierName, "Immortal");
    assert.equal(rMax.isMaxRank, true);
  });

  it("supports prestige reset at 8500+ while preserving crowns", () => {
    const data = createDefaultData();
    data.state.coins = 8499;
    assert.equal(prestigeForCrown(data).ok, false);

    data.state.coins = 8750;
    const res = prestigeForCrown(data);
    assert.equal(res.ok, true);
    assert.equal(data.state.coins, 0);
    assert.equal(data.state.crowns, 1);
  });

  it("provides valid hex tier colors for every step in both themes", () => {
    for (const theme of ["classic", "minimalist"] as const) {
      const ladder = getRankLadder(theme);
      assert.equal(ladder.length, 36);
      for (const step of ladder) {
        assert.match(step.color, /^#[0-9a-f]{6}$/i);
      }
    }
  });
});

describe("dice and focus economy", () => {
  it("awards focus coins and tickets accurately", () => {
    const data = createDefaultData();
    awardFocus(data, { minutes: 25, completedSession: true });
    assert.equal(data.state.coins, 25);
    assert.equal(data.state.totalFocusCoins, 25);
    assert.equal(data.state.tickets, 1);
    assert.equal(data.state.completedSessions, 1);

    awardFocus(data, { minutes: 10, completedSession: false });
    assert.equal(data.state.coins, 35);
    assert.equal(data.state.tickets, 1);
    assert.equal(data.state.completedSessions, 1);
  });

  it("enforces balanced mode 25% max bet and ticket consumption", () => {
    const data = createDefaultData();
    data.settings.gameMode = "balanced";
    data.state.coins = 100;
    data.state.tickets = 0;

    assert.equal(canRollDice(data).ok, false);
    assert.equal(getMaxBet(100, "balanced"), 25);

    data.state.tickets = 1;
    assert.equal(rollDice(data, 30).ok, false);

    // rng = 0.9 -> roll 8 (+4x)
    const win = rollDice(data, 25, { rng: () => 0.9, now: 1234 });
    assert.equal(win.ok, true);
    assert.equal(win.record?.roll, 8);
    assert.equal(win.record?.appliedDelta, 100);
    assert.equal(data.state.coins, 200);
    assert.equal(data.state.tickets, 0);
    assert.equal(data.state.totalDiceNet, 100);
  });

  it("truncates fractional multipliers and clamps coins at 0 with no debt in classic mode", () => {
    const data = createDefaultData();
    data.settings.gameMode = "classic";
    data.state.coins = 10;

    assert.equal(getMaxBet(10, "classic"), 10);

    // rng = 0.55 -> roll 5 (+0.5x), bet 5 => Math.trunc(2.5) = 2
    const halfWin = rollDice(data, 5, { rng: () => 0.55, now: 100 });
    assert.equal(halfWin.ok, true);
    assert.equal(halfWin.record?.roll, 5);
    assert.equal(halfWin.record?.rawDelta, 2);
    assert.equal(data.state.coins, 12);

    // rng = 0.0 -> roll 1 (-4x), all-in 12 => rawDelta -48, clamped to 0 (appliedDelta = -12)
    const bust = rollDice(data, 12, { rng: () => 0.0, now: 200 });
    assert.equal(bust.ok, true);
    assert.equal(bust.record?.roll, 1);
    assert.equal(bust.record?.rawDelta, -48);
    assert.equal(bust.record?.appliedDelta, -12);
    assert.equal(data.state.coins, 0);
    assert.equal(data.state.totalDiceNet, -10);
  });

  it("never yields 0 delta for bet=1 on ±0.5x rolls", () => {
    const data = createDefaultData();
    data.settings.gameMode = "balanced";
    data.state.coins = 10;
    data.state.tickets = 2;

    // rng = 0.55 -> roll 5 (+0.5x), bet 1 => +1
    const win1 = rollDice(data, 1, { rng: () => 0.55, now: 300 });
    assert.equal(win1.ok, true);
    assert.equal(win1.record?.roll, 5);
    assert.equal(win1.record?.appliedDelta, 1);
    assert.equal(data.state.coins, 11);

    // rng = 0.4 -> roll 4 (-0.5x), bet 1 => -1
    const loss1 = rollDice(data, 1, { rng: () => 0.4, now: 400 });
    assert.equal(loss1.ok, true);
    assert.equal(loss1.record?.roll, 4);
    assert.equal(loss1.record?.appliedDelta, -1);
    assert.equal(data.state.coins, 10);
  });

  it("computes roll stats (win rate, biggest win/loss, streaks) and records focusHistory", () => {
    const empty = computeRollStats([]);
    assert.equal(empty.totalRolls, 0);
    assert.equal(empty.currentStreak.type, "none");

    const data = createDefaultData();
    data.settings.gameMode = "classic";
    data.state.currentTaskLabel = "Write unit tests";
    awardFocus(data, { minutes: 25, completedSession: true, ts: 1000 });
    assert.equal(data.state.focusHistory.length, 1);
    assert.equal(data.state.focusHistory[0].label, "Write unit tests");
    assert.equal(data.state.focusHistory[0].minutes, 25);

    data.state.coins = 100;
    // Win, Win, Loss, Win -> newest first: [Win, Loss, Win, Win]
    rollDice(data, 10, { rng: () => 0.9, now: 1 }); // +40
    rollDice(data, 10, { rng: () => 0.7, now: 2 }); // +10
    rollDice(data, 10, { rng: () => 0.2, now: 3 }); // -20
    rollDice(data, 10, { rng: () => 0.8, now: 4 }); // +20

    const stats = computeRollStats(data.state.rollHistory);
    assert.equal(stats.totalRolls, 4);
    assert.equal(stats.winCount, 3);
    assert.equal(stats.winRatePct, 75);
    assert.equal(stats.biggestWin, 40);
    assert.equal(stats.biggestLoss, -20);
    assert.deepEqual(stats.currentStreak, { type: "win", count: 1 });
    assert.equal(stats.bestWinStreak, 2);
  });

  it("accumulates partial/long focus into ticketProgressMinutes and awards +1 daily first-ticket bonus", () => {
    const data = createDefaultData();
    data.settings.workMinutes = 25;

    // 10m partial -> banked (0 tickets, 10m progress)
    awardFocus(data, { minutes: 10, completedSession: false, dayKey: "2026-12-02", ts: 1 });
    assert.equal(data.state.tickets, 0);
    assert.equal(data.state.ticketProgressMinutes, 10);

    // +15m partial reaches 25m -> +1 base ticket + +1 daily bonus = 2 tickets, 0 remaining
    awardFocus(data, { minutes: 15, completedSession: false, dayKey: "2026-12-02", ts: 2 });
    assert.equal(data.state.tickets, 2);
    assert.equal(data.state.ticketProgressMinutes, 0);
    assert.equal(data.state.lastDailyTicketDay, "2026-12-02");

    // 45m completed same day -> +1 base ticket (no second daily bonus), banks 20m
    awardFocus(data, { minutes: 45, completedSession: true, dayKey: "2026-12-02", ts: 3 });
    assert.equal(data.state.tickets, 3);
    assert.equal(data.state.ticketProgressMinutes, 20);

    // Second 45m same day -> 20 + 45 = 65m => +2 base tickets, banks 15m
    awardFocus(data, { minutes: 45, completedSession: true, dayKey: "2026-12-02", ts: 4 });
    assert.equal(data.state.tickets, 5);
    assert.equal(data.state.ticketProgressMinutes, 15);

    // Next day 10m partial -> 15 + 10 = 25m => +1 base + +1 new day bonus = +2 tickets
    awardFocus(data, { minutes: 10, completedSession: false, dayKey: "2026-12-03", ts: 5 });
    assert.equal(data.state.tickets, 7);
    assert.equal(data.state.ticketProgressMinutes, 0);
    assert.equal(data.state.lastDailyTicketDay, "2026-12-03");
  });
});
