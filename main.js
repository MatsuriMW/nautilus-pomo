/* Nautilus Pomo 0.2.2 — built from src/ by `npm run build` */
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => NautilusPomoPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian5 = require("obsidian");

// src/bridge/daily-note.ts
var import_obsidian = require("obsidian");

// src/engine/ranks.ts
var ROMAN_STARS = ["", "I", "II", "III", "IV", "V"];
var LADDER_THRESHOLDS = [
  { stars: 5, thresholds: [0, 100, 200, 300, 400] },
  { stars: 5, thresholds: [500, 650, 800, 950, 1100] },
  { stars: 5, thresholds: [1250, 1450, 1650, 1850, 2050] },
  { stars: 5, thresholds: [2250, 2500, 2750, 3e3, 3250] },
  { stars: 5, thresholds: [3500, 3800, 4100, 4400, 4700] },
  { stars: 5, thresholds: [5e3, 5350, 5700, 6050, 6400] },
  { stars: 5, thresholds: [6750, 7100, 7450, 7800, 8150] },
  { stars: 1, thresholds: [8500] }
];
var TIER_COLORS = [
  "#64748b",
  // Tier 0: slate
  "#b47b44",
  // Tier 1: bronze
  "#2f9e6f",
  // Tier 2: emerald
  "#3b82f6",
  // Tier 3: cobalt
  "#8b5cf6",
  // Tier 4: violet
  "#d97706",
  // Tier 5: amber
  "#e11d48",
  // Tier 6: crimson
  "#ca8a04"
  // Tier 7: gold
];
var THEME_LABELS = {
  classic: [
    { name: "Herald", zhName: "先锋", icon: "⚔️" },
    { name: "Guardian", zhName: "卫士", icon: "🛡️" },
    { name: "Crusader", zhName: "中军", icon: "🗡️" },
    { name: "Archon", zhName: "统帅", icon: "🎖️" },
    { name: "Legend", zhName: "传奇", icon: "💠" },
    { name: "Ancient", zhName: "万古流芳", icon: "🔮" },
    { name: "Divine", zhName: "超凡入圣", icon: "🌟" },
    { name: "Immortal", zhName: "冠绝一世", icon: "👑" }
  ],
  minimalist: [
    { name: "Spark", zhName: "微光", icon: "✨" },
    { name: "Ember", zhName: "余烬", icon: "🔸" },
    { name: "Flame", zhName: "炽焰", icon: "🔥" },
    { name: "Pulse", zhName: "脉动", icon: "💫" },
    { name: "Flow", zhName: "心流", icon: "🌊" },
    { name: "Forge", zhName: "千锤", icon: "⚒️" },
    { name: "Beacon", zhName: "灯塔", icon: "🗼" },
    { name: "Zenith", zhName: "极境", icon: "👑" }
  ]
};
function getRankLadder(theme = "classic") {
  const labels = THEME_LABELS[theme] ?? THEME_LABELS.classic;
  const steps = [];
  for (let tierIdx = 0; tierIdx < LADDER_THRESHOLDS.length; tierIdx++) {
    const spec = LADDER_THRESHOLDS[tierIdx];
    const label = labels[tierIdx];
    const color = TIER_COLORS[tierIdx] ?? TIER_COLORS[0];
    for (let s = 0; s < spec.thresholds.length; s++) {
      const star = s + 1;
      steps.push({
        tierIndex: tierIdx,
        tierName: label.name,
        zhTierName: label.zhName,
        icon: label.icon,
        color,
        star,
        romanStar: spec.stars === 1 ? "" : ROMAN_STARS[star],
        minCoins: spec.thresholds[s],
        nextCoins: null,
        isMaxRank: tierIdx === LADDER_THRESHOLDS.length - 1
      });
    }
  }
  for (let i = 0; i < steps.length - 1; i++) {
    steps[i].nextCoins = steps[i + 1].minCoins;
  }
  return steps;
}
function resolveRank(coins, theme = "classic") {
  const safeCoins = Math.max(0, Math.floor(Number.isFinite(coins) ? coins : 0));
  const ladder = getRankLadder(theme);
  let current = ladder[0];
  for (const step of ladder) {
    if (safeCoins >= step.minCoins) {
      current = step;
    } else {
      break;
    }
  }
  const nextCoins = current.nextCoins;
  const stepCoins = nextCoins !== null ? nextCoins - current.minCoins : 0;
  const progressCoins = nextCoins !== null ? safeCoins - current.minCoins : 0;
  const starsCount = current.isMaxRank ? 1 : current.star;
  return {
    ...current,
    starsCount,
    progressCoins,
    stepCoins
  };
}
function formatRankLabel(rank, useZh = false) {
  const base = useZh ? rank.zhTierName : rank.tierName;
  return rank.romanStar ? `${base} ${rank.romanStar}` : base;
}

// src/engine/game.ts
var MAX_ROLL_HISTORY = 100;
var MAX_FOCUS_HISTORY = 100;
var DEFAULT_TICKET_UNIT_MINUTES = 25;
var DICE_MULTIPLIERS = Object.freeze({
  1: -4,
  2: -2,
  3: -1,
  4: -0.5,
  5: 0.5,
  6: 1,
  7: 2,
  8: 4
});
function getTicketUnitMinutes(workMinutes) {
  const safe = Math.round(Number(workMinutes) || DEFAULT_TICKET_UNIT_MINUTES);
  return Math.min(DEFAULT_TICKET_UNIT_MINUTES, Math.max(1, safe));
}
function claimDailyFirstTicketBonus(data, dayKey) {
  const key = String(dayKey || "").trim();
  if (!key || data.state.lastDailyTicketDay === key) {
    return 0;
  }
  data.state.lastDailyTicketDay = key;
  data.state.tickets += 1;
  return 1;
}
function applyFocusTicketProgress(data, opts) {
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
    unitMinutes
  };
}
function getMaxBet(coins, gameMode) {
  const safeCoins = Math.max(0, Math.floor(coins));
  if (safeCoins <= 0) return 0;
  if (gameMode === "classic") return safeCoins;
  return Math.min(safeCoins, Math.max(1, Math.floor(safeCoins * 0.25)));
}
function canRollDice(data) {
  if (data.state.coins <= 0) return { ok: false, reason: "no_coins" };
  if (data.settings.gameMode === "balanced" && data.state.tickets < 1) {
    return { ok: false, reason: "no_tickets" };
  }
  return { ok: true };
}
function recordFocusSession(data, input) {
  const mins = Math.max(0, Math.floor(Number.isFinite(input.minutes) ? input.minutes : 0));
  if (mins <= 0) return null;
  const coins = input.coinsOverride != null ? Math.max(0, Math.floor(input.coinsOverride)) : mins;
  const rec = {
    ts: input.ts ?? Date.now(),
    minutes: mins,
    coins,
    label: (input.label ?? data.state.currentTaskLabel ?? "").trim(),
    completed: input.completedSession,
    source: input.source ?? data.settings.dataSource,
    ...input.isMainline ? { isMainline: true } : {},
    ...input.bonusCoins && input.bonusCoins > 0 ? { bonusCoins: Math.floor(input.bonusCoins) } : {}
  };
  data.state.focusHistory = [rec, ...data.state.focusHistory].slice(0, MAX_FOCUS_HISTORY);
  return rec;
}
function awardFocus(data, input) {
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
      dayKey: input.dayKey
    });
  }
  recordFocusSession(data, input);
  return mins;
}
function rollDice(data, betInput, opts = {}) {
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
  const record = {
    ts: opts.now ?? Date.now(),
    roll,
    multiplier,
    bet,
    rawDelta,
    appliedDelta,
    coinsAfter
  };
  data.state.rollHistory = [record, ...data.state.rollHistory].slice(0, MAX_ROLL_HISTORY);
  return { ok: true, record };
}
function computeRollStats(historyNewestFirst) {
  const totalRolls = historyNewestFirst.length;
  if (totalRolls === 0) {
    return {
      totalRolls: 0,
      winCount: 0,
      winRatePct: 0,
      biggestWin: 0,
      biggestLoss: 0,
      currentStreak: { type: "none", count: 0 },
      bestWinStreak: 0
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
  const firstIsWin = historyNewestFirst[0].multiplier > 0;
  let streakCount = 0;
  for (const r of historyNewestFirst) {
    if (r.multiplier > 0 === firstIsWin) {
      streakCount += 1;
    } else {
      break;
    }
  }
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
    winRatePct: Math.round(winCount / totalRolls * 100),
    biggestWin,
    biggestLoss,
    currentStreak: {
      type: firstIsWin ? "win" : "loss",
      count: streakCount
    },
    bestWinStreak
  };
}
function prestigeForCrown(data) {
  const rank = resolveRank(data.state.coins, data.settings.rankTheme);
  if (!rank.isMaxRank) {
    return { ok: false, error: "not_max_rank" };
  }
  data.state.coins = 0;
  data.state.crowns += 1;
  return { ok: true };
}

// src/bridge/nautilus-spiral.ts
var MAINLINE_CLEAR_BONUS_COINS = 30;
var MAINLINE_CLEAR_BONUS_TICKETS = 1;
var MAX_RETENTION_DAYS = 60;
function getNautilusSpiralApi(app) {
  const plugins = app?.plugins?.plugins;
  const api = plugins?.["nautilus-spiral"]?.api;
  if (!api || api.version !== 1 || typeof api.getState !== "function") {
    return null;
  }
  return api;
}
function isAutoWorkKey(key) {
  return String(key || "").trim().startsWith("🤖");
}
function normalizeTaskKey(label) {
  return String(label || "").replace(/\[#[ABC]\]/gi, "").replace(/\s+/g, " ").trim().toLowerCase();
}
function spiralWorkKey(label) {
  return String(label || "").replace(/\[#[ABC]\]\s*/gi, "").replace(/\s*←\s*\S+\s*$/, "").trim();
}
function resolveVaultPath(rawPathOrUri, fallback) {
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
function findSpiralTaskItem(items, targetLabel, refLine) {
  const openTasks = items.filter((item) => item.kind === "task" && item.state !== "done");
  if (openTasks.length === 0) return null;
  const targetExact = spiralWorkKey(targetLabel);
  if (targetExact) {
    const exactMatches = openTasks.filter((item) => {
      const raw = item.inheritedFrom != null ? item.inheritedLabel || item.label || "" : item.label || "";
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
      const raw = item.inheritedFrom != null ? item.inheritedLabel || item.label || "" : item.label || "";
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
function isMainlineTask(label, mainlineLabels) {
  if (!label) return false;
  if (/\[#A\]/i.test(label)) return true;
  if (!mainlineLabels || mainlineLabels.size === 0) return false;
  return mainlineLabels.has(normalizeTaskKey(label));
}
function collectMainlineLabelsFromSnapshot(snap) {
  const out = /* @__PURE__ */ new Set();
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
function extractSpiralTaskCandidates(snap, defaultJournalPath = "") {
  if (!snap) return [];
  const seen = /* @__PURE__ */ new Set();
  const out = [];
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
      isDoing: true
    });
  }
  for (const row of snap.todo?.rows || []) {
    if (!row.label || isAutoWorkKey(row.label)) continue;
    const key = normalizeTaskKey(row.label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    let refPath = journalPath;
    let refLine;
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
      ...refLine !== void 0 ? { refLine } : {},
      isDoing: false
    });
    if (out.length >= 6) break;
  }
  return out.slice(0, 6);
}
function checkMainlineClearReward(input) {
  const claimed = new Set(input.syncState.claimedMainlineDays || []);
  if (!input.enabled || !input.todayKey || !input.mainSummary || input.mainSummary.total <= 0 || input.mainSummary.done < input.mainSummary.total || claimed.has(input.todayKey)) {
    return {
      awarded: false,
      coinsDelta: 0,
      ticketsDelta: 0,
      nextSyncState: input.syncState
    };
  }
  claimed.add(input.todayKey);
  return {
    awarded: true,
    coinsDelta: MAINLINE_CLEAR_BONUS_COINS,
    ticketsDelta: MAINLINE_CLEAR_BONUS_TICKETS,
    nextSyncState: {
      ...input.syncState,
      claimedMainlineDays: Array.from(claimed)
    }
  };
}
function mergeIntervals(intervals) {
  const valid = [];
  for (const seg of intervals) {
    if (!Array.isArray(seg) || seg.length < 2) continue;
    const s = Number(seg[0]);
    const e = Number(seg[1]);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
    valid.push([s, e]);
  }
  if (!valid.length) return { merged: [], totalMinutes: 0 };
  valid.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [[valid[0][0], valid[0][1]]];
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
function msSpanToDayMinutes(startMs, endMs, dayCutoffHour = 0) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
  const d = new Date(startMs);
  const rawMin = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  const cutoffMin = Math.max(0, Math.min(23, Number(dayCutoffHour) || 0)) * 60;
  const normStart = rawMin < cutoffMin ? rawMin + 1440 : rawMin;
  const spanMin = Math.max(0.5, (endMs - startMs) / 6e4);
  const segStart = Math.round(normStart);
  const segEnd = Math.max(segStart + 1, Math.round(normStart + spanMin));
  return [segStart, segEnd];
}
function computeSpiralSyncDelta(input) {
  const state = input.state || {};
  const pomodoroHistory = state.pomodoroHistory || {};
  const pomodoroInterrupted = state.pomodoroInterrupted || {};
  const workLog = state.workLog || {};
  const seenPomosSet = new Set(input.syncState.seenPomos || []);
  const seenInterruptedSet = new Set(input.syncState.seenInterrupted || []);
  const syncedDayMinutes = { ...input.syncState.syncedDayMinutes || {} };
  const syncedNonPomoMinutes = { ...input.syncState.syncedNonPomoMinutes || {} };
  let ticketBucketMinutes = Math.max(0, Math.floor(input.syncState.ticketBucketMinutes || 0));
  const isFirstInit = !input.syncState.baselineInitialized && Boolean(input.initializeBaselineOnly);
  const bonusEnabled = Boolean(input.mainlineBonusEnabled);
  const unit = getTicketUnitMinutes(input.workMinutes);
  let coinsDelta = 0;
  let bonusCoinsDelta = 0;
  let ticketsDelta = 0;
  let sessionsDelta = 0;
  let focusMinutesDelta = 0;
  const focusItems = [];
  if (input.mode === "spiral-pomodoro") {
    for (const [dayKey, entries] of Object.entries(pomodoroHistory)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!entry || !Number.isFinite(entry.start) || !Number.isFinite(entry.end)) continue;
        const id = `pomo:${dayKey}:${entry.start}:${entry.end}`;
        if (seenPomosSet.has(id)) continue;
        seenPomosSet.add(id);
        if (!isFirstInit) {
          const mins = Math.max(1, Math.round(Number(entry.minutes) || (entry.end - entry.start) / 6e4));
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
            isMainline: isMain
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
        const mins = Math.floor(Number(entry.elapsed) || (entry.end - entry.start) / 6e4);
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
            isMainline: isMain
          });
        }
      }
    }
    if (isFirstInit) {
      snapshotDayTotals(workLog, pomodoroHistory, pomodoroInterrupted, input.dayCutoffHour, syncedDayMinutes, syncedNonPomoMinutes);
    }
  } else {
    const allDays = /* @__PURE__ */ new Set([
      ...Object.keys(workLog),
      ...Object.keys(pomodoroHistory),
      ...Object.keys(pomodoroInterrupted)
    ]);
    for (const dayKey of allDays) {
      const workIntervals = collectHumanWorkIntervals(workLog[dayKey]);
      const pomoIntervals = [];
      let newDayPomoMins = 0;
      const newPomoItems = [];
      const doneEntries = Array.isArray(pomodoroHistory[dayKey]) ? pomodoroHistory[dayKey] : [];
      for (const entry of doneEntries) {
        if (!entry || !Number.isFinite(entry.start) || !Number.isFinite(entry.end)) continue;
        const span = msSpanToDayMinutes(entry.start, entry.end, input.dayCutoffHour);
        if (span) pomoIntervals.push(span);
        const id = `pomo:${dayKey}:${entry.start}:${entry.end}`;
        if (!seenPomosSet.has(id)) {
          seenPomosSet.add(id);
          if (!isFirstInit) {
            const mins = Math.max(1, Math.round(Number(entry.minutes) || (entry.end - entry.start) / 6e4));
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
              isMainline: isMain
            });
          }
        }
      }
      const intEntries = Array.isArray(pomodoroInterrupted[dayKey]) ? pomodoroInterrupted[dayKey] : [];
      for (const entry of intEntries) {
        if (!entry || !Number.isFinite(entry.start) || !Number.isFinite(entry.end)) continue;
        const elapsed = Math.floor(Number(entry.elapsed) || (entry.end - entry.start) / 6e4);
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
              isMainline: isMain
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
            bonusCoins: bonus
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
            isMainline: isMain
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
    claimedMainlineDays: Array.from(new Set(input.syncState.claimedMainlineDays || []))
  }, input.todayKey);
  return {
    nextSyncState: pruned,
    coinsDelta,
    bonusCoinsDelta,
    ticketsDelta,
    sessionsDelta,
    focusMinutesDelta,
    didInitializeBaseline: isFirstInit,
    focusItems
  };
}
function importTodayFocus(input) {
  const { todayKey } = input;
  const prunedSync = {
    baselineInitialized: true,
    seenPomos: (input.syncState.seenPomos || []).filter((id) => !id.startsWith(`pomo:${todayKey}:`)),
    seenInterrupted: (input.syncState.seenInterrupted || []).filter((id) => !id.startsWith(`int:${todayKey}:`)),
    syncedDayMinutes: { ...input.syncState.syncedDayMinutes || {}, [todayKey]: 0 },
    syncedNonPomoMinutes: { ...input.syncState.syncedNonPomoMinutes || {}, [todayKey]: 0 },
    ticketBucketMinutes: input.syncState.ticketBucketMinutes || 0,
    claimedMainlineDays: [...input.syncState.claimedMainlineDays || []]
  };
  const todayOnlyState = {
    workLog: input.state?.workLog?.[todayKey] ? { [todayKey]: input.state.workLog[todayKey] } : {},
    pomodoroHistory: input.state?.pomodoroHistory?.[todayKey] ? { [todayKey]: input.state.pomodoroHistory[todayKey] } : {},
    pomodoroInterrupted: input.state?.pomodoroInterrupted?.[todayKey] ? { [todayKey]: input.state.pomodoroInterrupted[todayKey] } : {}
  };
  const res = computeSpiralSyncDelta({
    ...input,
    state: todayOnlyState,
    syncState: prunedSync,
    initializeBaselineOnly: false
  });
  const origSeenPomos = (input.syncState.seenPomos || []).filter((id) => !id.startsWith(`pomo:${todayKey}:`));
  const origSeenInt = (input.syncState.seenInterrupted || []).filter((id) => !id.startsWith(`int:${todayKey}:`));
  return {
    ...res,
    nextSyncState: {
      baselineInitialized: true,
      seenPomos: Array.from(/* @__PURE__ */ new Set([...origSeenPomos, ...res.nextSyncState.seenPomos])),
      seenInterrupted: Array.from(/* @__PURE__ */ new Set([...origSeenInt, ...res.nextSyncState.seenInterrupted])),
      syncedDayMinutes: {
        ...input.syncState.syncedDayMinutes || {},
        [todayKey]: res.nextSyncState.syncedDayMinutes[todayKey] ?? 0
      },
      syncedNonPomoMinutes: {
        ...input.syncState.syncedNonPomoMinutes || {},
        [todayKey]: res.nextSyncState.syncedNonPomoMinutes[todayKey] ?? 0
      },
      ticketBucketMinutes: res.nextSyncState.ticketBucketMinutes,
      claimedMainlineDays: res.nextSyncState.claimedMainlineDays
    }
  };
}
function syncWorkLogBaseline(state, dayCutoffHour, syncState) {
  const src = state || {};
  const syncedDayMinutes = { ...syncState.syncedDayMinutes || {} };
  const syncedNonPomoMinutes = { ...syncState.syncedNonPomoMinutes || {} };
  snapshotDayTotals(
    src.workLog || {},
    src.pomodoroHistory || {},
    src.pomodoroInterrupted || {},
    dayCutoffHour,
    syncedDayMinutes,
    syncedNonPomoMinutes
  );
  return {
    ...syncState,
    baselineInitialized: true,
    syncedDayMinutes,
    syncedNonPomoMinutes
  };
}
function collectHumanWorkIntervals(dayWork) {
  if (!dayWork || typeof dayWork !== "object") return [];
  const out = [];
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
function pickPrimaryWorkLogTask(dayWork) {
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
function snapshotDayTotals(workLog, pomodoroHistory, pomodoroInterrupted, dayCutoffHour, syncedDayMinutes, syncedNonPomoMinutes) {
  const allDays = /* @__PURE__ */ new Set([
    ...Object.keys(workLog),
    ...Object.keys(pomodoroHistory),
    ...Object.keys(pomodoroInterrupted)
  ]);
  for (const dayKey of allDays) {
    const workIntervals = collectHumanWorkIntervals(workLog[dayKey]);
    const pomoIntervals = [];
    for (const entry of pomodoroHistory[dayKey] || []) {
      const span = msSpanToDayMinutes(entry.start, entry.end, dayCutoffHour);
      if (span) pomoIntervals.push(span);
    }
    for (const entry of pomodoroInterrupted[dayKey] || []) {
      const elapsed = Math.floor(Number(entry.elapsed) || (entry.end - entry.start) / 6e4);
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
function pruneSyncMaps(state, todayKey) {
  const refMs = parseDayKeyMs(todayKey) ?? Date.now();
  const cutoffMs = refMs - MAX_RETENTION_DAYS * 864e5;
  const keepDay = (dayKey) => {
    const ms = parseDayKeyMs(dayKey);
    return ms === null || ms >= cutoffMs;
  };
  const dayFromId = (id) => {
    const parts = id.split(":");
    return parts.length >= 2 ? parts[1] : "";
  };
  const nextDayMinutes = {};
  for (const [k, v] of Object.entries(state.syncedDayMinutes)) {
    if (keepDay(k)) nextDayMinutes[k] = v;
  }
  const nextNonPomoMinutes = {};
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
    claimedMainlineDays: (state.claimedMainlineDays || []).filter((d) => keepDay(d))
  };
}
function parseDayKeyMs(dayKey) {
  if (!dayKey) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

// src/engine/daily-note-format.ts
function formatDailyNoteFocusLine(startMs, endMs, minutes, label = "") {
  const s = formatHHMM(startMs);
  const e = formatHHMM(endMs);
  const mins = Math.max(1, Math.round(minutes));
  const cleanLabel = label.trim().replace(/\s+/g, " ");
  return cleanLabel ? `- 🍅 ${s}–${e} ${cleanLabel} ${mins}m` : `- 🍅 ${s}–${e} ${mins}m`;
}
function formatHHMM(ms) {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

// src/bridge/daily-note.ts
function resolveTodayDailyNotePath(app, nowMs = Date.now()) {
  const spiralApi = getNautilusSpiralApi(app);
  if (typeof spiralApi?.todayPath === "function") {
    const spiralPath = String(spiralApi.todayPath() || "").trim();
    if (spiralPath) return spiralPath;
  }
  const internalPlugins = app.internalPlugins;
  const opts = internalPlugins?.plugins?.["daily-notes"]?.instance?.options;
  const folder = String(opts?.folder || "").trim().replace(/\/+$/, "");
  const fmt = String(opts?.format || "YYYY-MM-DD").trim() || "YYYY-MM-DD";
  const momentFn = import_obsidian.moment;
  const fileName = `${momentFn(nowMs).format(fmt)}.md`;
  return folder ? `${folder}/${fileName}` : fileName;
}
async function appendFocusToDailyNote(app, line, nowMs = Date.now()) {
  const path = resolveTodayDailyNotePath(app, nowMs);
  const file = app.vault.getAbstractFileByPath(path);
  if (!(file instanceof import_obsidian.TFile)) {
    return false;
  }
  await app.vault.append(file, `
${line}`);
  return true;
}

// src/engine/day-boundary.ts
function getLogicalTodayStartMs(nowMs, dayCutoffHour = 0) {
  const cutoff = Math.max(0, Math.min(23, Math.floor(Number(dayCutoffHour) || 0)));
  const d = new Date(nowMs);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), cutoff, 0, 0, 0);
  if (d.getHours() < cutoff) {
    start.setDate(start.getDate() - 1);
  }
  return start.getTime();
}
function getLogicalDayKey(nowMs, dayCutoffHour = 0) {
  const start = new Date(getLogicalTodayStartMs(nowMs, dayCutoffHour));
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, "0");
  const d = String(start.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// src/engine/timer.ts
var PomodoroTimer = class {
  constructor(workMinutes = 25, breakMinutes = 5) {
    this.phase = "work";
    this.status = "idle";
    this.startedAtMs = null;
    this.endAtMs = null;
    this.pausedRemainingMs = null;
    this.accumulatedWorkMs = 0;
    this.workMinutes = Math.max(1, Math.round(workMinutes));
    this.breakMinutes = Math.max(1, Math.round(breakMinutes));
  }
  updateDurations(workMinutes, breakMinutes) {
    this.workMinutes = Math.max(1, Math.round(workMinutes));
    this.breakMinutes = Math.max(1, Math.round(breakMinutes));
    if (this.status === "idle") {
      this.pausedRemainingMs = null;
    }
  }
  phaseTotalMs(phase = this.phase) {
    return (phase === "work" ? this.workMinutes : this.breakMinutes) * 6e4;
  }
  toggleStartPause(now = Date.now()) {
    if (this.status === "running") {
      const rem2 = this.endAtMs !== null ? Math.max(0, this.endAtMs - now) : this.phaseTotalMs();
      if (this.phase === "work" && this.startedAtMs !== null) {
        this.accumulatedWorkMs += Math.max(0, now - this.startedAtMs);
      }
      this.pausedRemainingMs = rem2;
      this.startedAtMs = null;
      this.endAtMs = null;
      this.status = "paused";
      return this.status;
    }
    const rem = this.status === "paused" && this.pausedRemainingMs !== null ? Math.max(1e3, this.pausedRemainingMs) : this.phaseTotalMs();
    this.startedAtMs = now;
    this.endAtMs = now + rem;
    this.pausedRemainingMs = null;
    this.status = "running";
    return this.status;
  }
  switchPhase(now = Date.now()) {
    const partial = this.collectPartialWork(now);
    this.phase = this.phase === "work" ? "break" : "work";
    this.clearClock();
    return partial;
  }
  reset(now = Date.now()) {
    const partial = this.collectPartialWork(now);
    this.clearClock();
    return partial;
  }
  tick(now = Date.now()) {
    if (this.status !== "running" || this.endAtMs === null) return null;
    if (now < this.endAtMs) return null;
    const completedPhase = this.phase;
    const elapsedMinutes = completedPhase === "work" ? this.workMinutes : this.breakMinutes;
    this.phase = completedPhase === "work" ? "break" : "work";
    this.clearClock();
    return { completedPhase, elapsedMinutes };
  }
  getSnapshot(now = Date.now()) {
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
      progress
    };
  }
  collectPartialWork(now) {
    if (this.phase !== "work") return null;
    let totalElapsedMs = this.accumulatedWorkMs;
    if (this.status === "running" && this.startedAtMs !== null) {
      totalElapsedMs += Math.max(0, now - this.startedAtMs);
    }
    const elapsedMinutes = Math.floor(totalElapsedMs / 6e4);
    if (elapsedMinutes < 1) return null;
    return { phase: "work", elapsedMinutes };
  }
  clearClock() {
    this.status = "idle";
    this.startedAtMs = null;
    this.endAtMs = null;
    this.pausedRemainingMs = null;
    this.accumulatedWorkMs = 0;
  }
};
function formatCountdown(remainingMs) {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1e3));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

// src/i18n.ts
var import_obsidian2 = require("obsidian");
function isZhLocale() {
  try {
    const lang = (typeof import_obsidian2.getLanguage === "function" ? (0, import_obsidian2.getLanguage)() : "").toLowerCase();
    if (lang.startsWith("zh")) return true;
    if (lang.startsWith("en")) return false;
  } catch {
  }
  const mLocale = typeof import_obsidian2.moment?.locale === "function" ? import_obsidian2.moment.locale().toLowerCase() : "";
  return mLocale.startsWith("zh");
}
var MESSAGES = {
  en: {
    pluginName: "Nautilus Pomo",
    cmdOpenModal: "Open Nautilus Pomo",
    cmdToggle: "Start / pause Pomodoro",
    cmdSwitchPhase: "Switch work / break",
    cmdReset: "Reset Pomodoro",
    cmdSyncSpiral: "Sync Nautilus Spiral now",
    cmdToggleFloating: "Toggle floating mini timer",
    phaseWork: "Work",
    phaseBreak: "Break",
    linkedSpiral: "Linked to Nautilus Spiral",
    spiralMissingFallback: "Nautilus Spiral not detected — using standalone timer",
    syncNow: "Sync now",
    syncedNotice: "Synced +{coins} coins from Nautilus Spiral",
    syncedTicketsNotice: "Synced +{coins} coins · +{tickets} ticket(s) from Nautilus Spiral",
    syncedDailyTicketsNotice: "Synced +{coins} coins · +{tickets} ticket(s) (incl. +1 daily bonus!)",
    syncedBonusNotice: "Synced +{coins} coins (incl. +{bonus} from [#A] mainline!)",
    mainlineClearNotice: "Daily [#A] Mainline Cleared! +{coins} coins · +{tickets} ticket",
    nothingNewToSync: "Already up to date with Nautilus Spiral",
    importedTodayNotice: "Imported today's focus: +{coins} coins",
    spiralTaskPickerDefault: "Independent / Current DOING",
    spiralTaskStartBtn: "Start",
    spiralAutoBreakNotice: "Break started ({mins}m) — roll a dice while you rest!",
    workMinLabel: "Work (min)",
    breakMinLabel: "Break (min)",
    taskPlaceholder: "What are you focusing on? (optional)",
    activeTaskPrefix: "Task:",
    pinFloatingTooltip: "Toggle floating mini timer",
    tabConsole: "Console",
    tabLogs: "Logs",
    tabLadder: "Ladder",
    dialToggleTip: "Start / Pause",
    dialSwitchTip: "Switch Work / Break",
    dialResetTip: "Reset timer",
    diceArenaTitle: "d8 Arena",
    prestigeReadyTag: "Ready to prestige",
    achievements: "Achievements",
    currentRank: "Current rank",
    totalLabel: "Total",
    progressToNext: "Progress to next",
    maxRankReached: "Max rank reached — ready to prestige!",
    prestigeTeaser: "Reach {rank} (8,500 coins) to unlock Prestige 👑",
    prestigeBtn: "Prestige for a Crown 👑",
    prestigedNotice: "Prestiged! Earned Crown #{crowns}.",
    rollTheDice: "Roll the dice",
    diceSubtitleBalanced: "+1 ticket / {unit}m focus (partials count) · +1 daily first bonus · 25% max bet",
    diceSubtitleClassic: "Classic mode · unlimited rolls · up to 100% all-in",
    ticketsLeft: "{n} tickets",
    ticketTooltip: "How to earn: +1 per {unit}m of focus (completed, partial & DOING all count) · +1 daily first-ticket bonus · +1 for clearing daily [#A] mainlines",
    ticketProgressTooltip: "{remain}m more focus to earn your next ticket",
    noTicketsHint: "{remain}m more focus for +1 ticket (+1 daily bonus; or switch to Classic mode in Settings)",
    noCoinsHint: "Focus to earn coins first — your first session today grants 2 tickets!",
    betPlaceholder: "Bet ({min}–{max})",
    rollBtn: "Roll!",
    viewMore: "View more",
    backBtn: "Back",
    focusVsDice: "Focus +{focus} / Dice {dice}",
    rollWinBanner: "You rolled {roll} ({mult}x)! Won +{delta} coins.",
    rollLossBanner: "You rolled {roll} ({mult}x)! Lost {delta} coins.",
    rollInvalidBet: "Enter a bet between 1 and {max}.",
    rankLadder: "Rank ladder",
    colRank: "Rank",
    colStar: "Star",
    colCoinsReq: "Coins range",
    rollLogTitle: "Activity & logs",
    tabRollLog: "🎲 Roll log",
    tabFocusLog: "🍅 Focus log",
    statRolls: "Rolls",
    statWinRate: "Win rate",
    statBestWorst: "Best / worst",
    statStreak: "Streak",
    leverageTrend: "Leverage trend",
    noRollsYet: "No dice rolls yet.",
    noFocusYet: "No focus sessions recorded yet.",
    todayFocusSummary: "Today: {mins}m · +{coins} coins · {sessions} sessions",
    clickRowToOpenJournal: "Click any Spiral entry to jump to today's journal",
    colDate: "Date",
    colRoll: "Roll",
    colBet: "Bet",
    colOutcome: "Outcome",
    colTask: "Task",
    colDuration: "Duration",
    colCoins: "Coins",
    untitledFocus: "Untitled focus",
    oddsLine: "Odds: (1: -4x) (2: -2x) (3: -1x) (4: -0.5x) (5: +0.5x) (6: +1x) (7: +2x) (8: +4x)",
    pomoWorkDoneNotice: "Focus complete! +{coins} coins",
    pomoWorkDoneTicketsNotice: "Focus complete! +{coins} coins · +{tickets} ticket(s)",
    pomoWorkDoneDailyNotice: "Focus complete! +{coins} coins · +{tickets} ticket(s) (incl. +1 daily bonus!)",
    pomoBreakDoneNotice: "Break finished! Ready to focus.",
    partialWorkNotice: "Partial focus logged: +{coins} coins",
    partialWorkTicketNotice: "Partial focus logged: +{coins} coins · +{tickets} ticket(s)!",
    partialWorkProgressNotice: "Partial focus logged: +{coins} coins · ticket progress {prog}/{unit}m",
    dailyNoteMissingNotice: "Today's daily note was not found; skipped write-back.",
    statusTooltip: "Click timer: Start/Pause · Click coins: Open Game · Right-click: Work/Break · Shift+Click: Reset",
    statusTooltipSpiral: "Synced with Nautilus Spiral · Click timer: Start/Stop · Click coins: Open Game",
    settingsTitle: "Nautilus Pomo Settings",
    settingDataSource: "Focus data source",
    settingDataSourceDesc: "Standalone uses the built-in timer. Spiral modes read Nautilus Spiral focus data read-only.",
    optStandalone: "Standalone (built-in timer)",
    optSpiralPomo: "Nautilus Spiral · Pomodoro",
    optSpiralAll: "Nautilus Spiral · All Focus (Pomodoro + DOING)",
    settingImportToday: "Import today's logged focus",
    settingImportTodayDesc: "Credit focus already logged in Nautilus Spiral earlier today (before enabling sync).",
    btnImportToday: "Import today",
    settingSpiralMainlineBonus: "[#A] Mainline 1.5x bonus & clear chest",
    settingSpiralMainlineBonusDesc: "Award 1.5x coins for [#A] mainline focus and +30 coins / +1 ticket when all daily mainlines are done.",
    settingSpiralAutoBreak: "Auto-start break after Spiral Pomodoro",
    settingSpiralAutoBreakDesc: "Start a local break countdown after completing a Nautilus Spiral Pomodoro (without writing to Spiral workLog).",
    settingGameMode: "Dice rule mode",
    settingGameModeDesc: "Balanced limits max bet to 25% and requires 1 ticket per roll. Classic allows unlimited all-in.",
    optBalanced: "Balanced (anti-tilt)",
    optClassic: "Classic (hardcore all-in)",
    settingRankTheme: "Rank theme",
    settingRankThemeDesc: "Choose the ladder naming style.",
    optThemeClassic: "Classic Ladder (Herald → Immortal)",
    optThemeMinimalist: "Minimalist Focus (Spark → Zenith)",
    settingWorkMin: "Default work duration (min)",
    settingBreakMin: "Default break duration (min)",
    settingSound: "Sound effects",
    settingSoundDesc: "Play synthesized audio cues on completion, dice roll, coin gain, and rank up.",
    settingSoundVolume: "Sound volume",
    settingSoundVolumeDesc: "Master volume for synthesized and custom sound effects (0–100%).",
    settingSoundProfile: "Sound profile",
    settingSoundProfileDesc: "Soft matches Nautilus Spiral's warm C-major palette; Arcade is brighter.",
    optProfileSoft: "Soft (warm & subtle)",
    optProfileArcade: "Arcade (bright & crisp)",
    settingCustomSoundFolder: "Custom sound folder (optional)",
    settingCustomSoundFolderDesc: "Vault folder containing .wav/.mp3/.ogg overrides named: complete, roll-tick, coin, win, big-win, loss, big-loss, star-up, tier-up, prestige, click, start, stop.",
    settingDesktopNotify: "Desktop notifications",
    settingDesktopNotifyDesc: "Show a system notification when a focus or break session finishes.",
    settingShowRank: "Show rank in status bar",
    settingShowRankDesc: "Display current rank icon next to your coin count in the status bar.",
    settingFloatingWidget: "Floating mini timer pill",
    settingFloatingWidgetDesc: "Keep a draggable mini timer visible over Obsidian panes.",
    settingWriteDailyNote: "Write completed sessions to daily note",
    settingWriteDailyNoteDesc: "Enabled by default in standalone mode: append `- 🍅 HH:MM–HH:MM Task Xm` to today's existing daily note.",
    settingResetData: "Reset save data",
    settingResetDataDesc: "Clear coins, crowns, tickets, and roll/focus history back to zero.",
    btnResetData: "Reset all data",
    btnResetConfirm: "Click again to confirm",
    resetDoneNotice: "Nautilus Pomo data has been reset.",
    coinsUnit: "coins"
  },
  zh: {
    pluginName: "Nautilus Pomo",
    cmdOpenModal: "打开 Nautilus Pomo 面板",
    cmdToggle: "开始 / 暂停番茄钟",
    cmdSwitchPhase: "切换工作 / 休息",
    cmdReset: "重置番茄钟",
    cmdSyncSpiral: "立即同步螺旋日程专注时长",
    cmdToggleFloating: "显示 / 隐藏悬浮迷你番茄钟",
    phaseWork: "专注",
    phaseBreak: "休息",
    linkedSpiral: "已联动螺旋日程",
    spiralMissingFallback: "未检测到螺旋日程，已回退为独立计时器",
    syncNow: "立即同步",
    syncedNotice: "已从螺旋日程同步 +{coins} 硬币",
    syncedTicketsNotice: "已从螺旋日程同步 +{coins} 硬币 · +{tickets} 张骰子券",
    syncedDailyTicketsNotice: "已从螺旋日程同步 +{coins} 硬币 · +{tickets} 张骰子券（含每日首轮 +1）",
    syncedBonusNotice: "已从螺旋日程同步 +{coins} 硬币（含 [#A] 主线加成 +{bonus}）",
    mainlineClearNotice: "今日 [#A] 主线全部通关！额外奖励 +{coins} 硬币 · +{tickets} 张骰子券",
    nothingNewToSync: "暂无新的螺旋日程专注记录",
    importedTodayNotice: "已导入今日历史专注：+{coins} 硬币",
    spiralTaskPickerDefault: "独立番茄钟 / 当前 DOING 任务",
    spiralTaskStartBtn: "开干",
    spiralAutoBreakNotice: "已自动进入 {mins} 分钟休息——趁现在摇一把骰子吧！",
    workMinLabel: "专注 (分钟)",
    breakMinLabel: "休息 (分钟)",
    taskPlaceholder: "正在专注做什么？（可选）",
    activeTaskPrefix: "当前任务：",
    pinFloatingTooltip: "固定 / 取消悬浮迷你番茄钟",
    tabConsole: "仪表台",
    tabLogs: "战绩",
    tabLadder: "阶梯",
    dialToggleTip: "开始 / 暂停",
    dialSwitchTip: "切换专注 / 休息",
    dialResetTip: "重置计时",
    diceArenaTitle: "d8 博弈台",
    prestigeReadyTag: "可转生",
    achievements: "段位成就",
    currentRank: "当前段位",
    totalLabel: "总计",
    progressToNext: "距下一星级",
    maxRankReached: "已达最高段位，可转生领取皇冠！",
    prestigeTeaser: "达到 {rank}（8,500 硬币）解锁转生 👑",
    prestigeBtn: "转生领取皇冠 👑",
    prestigedNotice: "转生成功！已获得第 {crowns} 枚皇冠。",
    rollTheDice: "掷骰博弈",
    diceSubtitleBalanced: "每累计 {unit}m 专注 +1 券（中断/DOING 皆计）· 每日首轮额外 +1 券 · 单把上限 25%",
    diceSubtitleClassic: "原版硬核模式 · 不限次数 · 可 100% 梭哈",
    ticketsLeft: "{n} 张券",
    ticketTooltip: "获取方式：每累计 {unit} 分钟专注 +1 券（完整、中断与 DOING 均累计）· 每日首轮额外 +1 券 · 今日 [#A] 主线全部通关 +1 券",
    ticketProgressTooltip: "再专注 {remain} 分钟即可获得下一张骰子券",
    noTicketsHint: "再专注 {remain} 分钟得下 1 张券（每日首轮再送 +1 张；想不限券可在设置切原版模式）",
    noCoinsHint: "先专注攒点硬币吧——今日首轮完成直接送 2 张券！",
    betPlaceholder: "下注 ({min}–{max})",
    rollBtn: "掷骰!",
    viewMore: "查看战绩",
    backBtn: "返回",
    focusVsDice: "专注产出 +{focus} / 骰子盈亏 {dice}",
    rollWinBanner: "掷出了 {roll} 点（{mult}x）！赢得 +{delta} 硬币。",
    rollLossBanner: "掷出了 {roll} 点（{mult}x）！损失 {delta} 硬币。",
    rollInvalidBet: "请输入 1 到 {max} 之间的下注金额。",
    rankLadder: "段位阶梯",
    colRank: "段位",
    colStar: "星级",
    colCoinsReq: "硬币区间",
    rollLogTitle: "战绩与专注记录",
    tabRollLog: "🎲 掷骰战绩",
    tabFocusLog: "🍅 专注记录",
    statRolls: "总把数",
    statWinRate: "胜率",
    statBestWorst: "最高 / 最惨",
    statStreak: "当前连势",
    leverageTrend: "倍率走势",
    noRollsYet: "还没有掷骰记录。",
    noFocusYet: "还没有记录到专注时段。",
    todayFocusSummary: "今日累计：{mins} 分钟 · +{coins} 硬币 · {sessions} 轮",
    clickRowToOpenJournal: "点击任意螺旋日程记录可直接跳回今日日记",
    colDate: "时间",
    colRoll: "点数",
    colBet: "下注",
    colOutcome: "盈亏",
    colTask: "任务",
    colDuration: "时长",
    colCoins: "硬币",
    untitledFocus: "自由专注",
    oddsLine: "赔率：(1: -4x) (2: -2x) (3: -1x) (4: -0.5x) (5: +0.5x) (6: +1x) (7: +2x) (8: +4x)",
    pomoWorkDoneNotice: "专注完成！+{coins} 硬币",
    pomoWorkDoneTicketsNotice: "专注完成！+{coins} 硬币 · +{tickets} 张券",
    pomoWorkDoneDailyNotice: "专注完成！+{coins} 硬币 · +{tickets} 张券（含每日首轮 +1！）",
    pomoBreakDoneNotice: "休息结束，准备开始下一轮专注。",
    partialWorkNotice: "已记录中途专注：+{coins} 硬币",
    partialWorkTicketNotice: "已记录中途专注：+{coins} 硬币 · 满进度获得 +{tickets} 张券！",
    partialWorkProgressNotice: "已记录中途专注：+{coins} 硬币 · 攒券进度 {prog}/{unit}m",
    dailyNoteMissingNotice: "未找到今日日记文件，跳过写回。",
    statusTooltip: "点击计时：开始/暂停 · 点击硬币：打开面板 · 右键：切工作/休息 · Shift+点击：重置",
    statusTooltipSpiral: "已联动螺旋日程 · 点击计时：开始/停止 · 点击硬币：打开面板",
    settingsTitle: "Nautilus Pomo 设置",
    settingDataSource: "专注数据源",
    settingDataSourceDesc: "独立模式使用内置计时器；螺旋模式以只读方式同步螺旋日程的专注数据。",
    optStandalone: "独立模式（内置番茄钟）",
    optSpiralPomo: "螺旋日程 · 仅番茄钟",
    optSpiralAll: "螺旋日程 · 全量专注（番茄钟 + DOING）",
    settingImportToday: "导入今天已记录的专注",
    settingImportTodayDesc: "把开启联动前今天已在螺旋日程里记录过的专注时长补发为硬币。",
    btnImportToday: "导入今日记录",
    settingSpiralMainlineBonus: "[#A] 主线 1.5× 加成与通关宝箱",
    settingSpiralMainlineBonusDesc: "专注 [#A] 主线任务按 1.5 倍发币；当天主线全部勾选完成时额外奖励 +30 硬币和 1 张骰子券。",
    settingSpiralAutoBreak: "螺旋番茄钟结束后自动进入休息",
    settingSpiralAutoBreakDesc: "螺旋番茄钟完成一轮后自动开启本地休息倒计时（不污染螺旋日程的 workLog）。",
    settingGameMode: "骰子规则模式",
    settingGameModeDesc: "节制模式限制单把最高下注 25% 且每局耗 1 张券；原版模式不限次数且可梭哈。",
    optBalanced: "节制模式（防上头）",
    optClassic: "原版硬核模式（可梭哈）",
    settingRankTheme: "段位名称主题",
    settingRankThemeDesc: "选择天梯段位的命名风格。",
    optThemeClassic: "Classic Ladder（先锋 → 冠绝一世）",
    optThemeMinimalist: "Minimalist Focus（微光 → 极境）",
    settingWorkMin: "默认专注时长（分钟）",
    settingBreakMin: "默认休息时长（分钟）",
    settingSound: "声学反馈音效",
    settingSoundDesc: "在完成专注、硬币落袋、掷骰停针与升段时播放细腻的音效。",
    settingSoundVolume: "音效音量",
    settingSoundVolumeDesc: "调整合成音效与自定义采样的主音量（0–100%）。",
    settingSoundProfile: "音色风格",
    settingSoundProfileDesc: "柔和风格对齐螺旋日程的暖 C 大调；街机风格更清亮。",
    optProfileSoft: "柔和极简（Soft）",
    optProfileArcade: "街机清亮（Arcade）",
    settingCustomSoundFolder: "自定义音效目录（可选）",
    settingCustomSoundFolderDesc: "填 Vault 内文件夹路径，放入同名 .wav/.mp3/.ogg 可覆盖默认音效：complete, roll-tick, coin, win, big-win, loss, big-loss, star-up, tier-up, prestige, click, start, stop。",
    settingDesktopNotify: "系统桌面通知",
    settingDesktopNotifyDesc: "专注或休息倒计时结束时弹出系统级通知提醒（离开 Obsidian 也能看到）。",
    settingShowRank: "状态栏显示段位图标",
    settingShowRankDesc: "在状态栏硬币数量旁显示当前段位徽标。",
    settingFloatingWidget: "悬浮迷你番茄钟",
    settingFloatingWidgetDesc: "在界面角落保留一个可拖动的迷你计时胶囊，防止计时器脱离视线。",
    settingWriteDailyNote: "将完成的专注写回今日日记",
    settingWriteDailyNoteDesc: "独立模式下默认开启：完成一轮后向已存在的今日日记末尾追加 `- 🍅 HH:MM–HH:MM 任务名 Xm`。",
    settingResetData: "重置存档数据",
    settingResetDataDesc: "清空当前硬币、皇冠、骰子券与历史战绩 / 专注记录。",
    btnResetData: "清空全部数据",
    btnResetConfirm: "再次点击确认清空",
    resetDoneNotice: "已重置 Nautilus Pomo 存档数据。",
    coinsUnit: "硬币"
  }
};
function tr(key, vars) {
  const dict = isZhLocale() ? MESSAGES.zh : MESSAGES.en;
  let text = dict[key] ?? MESSAGES.en[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
    }
  }
  return text;
}

// src/types.ts
function createEmptySpiralSyncState() {
  return {
    baselineInitialized: false,
    seenPomos: [],
    seenInterrupted: [],
    syncedDayMinutes: {},
    syncedNonPomoMinutes: {},
    ticketBucketMinutes: 0,
    claimedMainlineDays: []
  };
}
function createDefaultData() {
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
      spiralMainlineBonus: true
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
      spiralSync: createEmptySpiralSyncState()
    }
  };
}
function normalizeData(raw) {
  const base = createDefaultData();
  if (!raw || typeof raw !== "object") return base;
  const src = raw;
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
    if (st.floatingPos && typeof st.floatingPos === "object" && Number.isFinite(Number(st.floatingPos.x)) && Number.isFinite(Number(st.floatingPos.y))) {
      base.state.floatingPos = {
        x: Math.round(Number(st.floatingPos.x)),
        y: Math.round(Number(st.floatingPos.y))
      };
    }
    if (Array.isArray(st.rollHistory)) {
      base.state.rollHistory = st.rollHistory.filter((r) => Boolean(r && typeof r === "object" && Number.isFinite(Number(r.roll)))).slice(0, 100);
    }
    if (Array.isArray(st.focusHistory)) {
      base.state.focusHistory = st.focusHistory.filter((f) => Boolean(f && typeof f === "object" && Number.isFinite(Number(f.minutes)))).slice(0, 100);
    }
    if (st.spiralSync && typeof st.spiralSync === "object") {
      const sp = st.spiralSync;
      base.state.spiralSync.baselineInitialized = Boolean(sp.baselineInitialized);
      if (Array.isArray(sp.seenPomos)) {
        base.state.spiralSync.seenPomos = sp.seenPomos.filter((x) => typeof x === "string");
      }
      if (Array.isArray(sp.seenInterrupted)) {
        base.state.spiralSync.seenInterrupted = sp.seenInterrupted.filter((x) => typeof x === "string");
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
        base.state.spiralSync.claimedMainlineDays = sp.claimedMainlineDays.filter((x) => typeof x === "string");
      }
    }
    base.state.ticketProgressMinutes = st.ticketProgressMinutes != null ? nonNegInt(st.ticketProgressMinutes, 0) : base.state.spiralSync.ticketBucketMinutes;
    if (typeof st.lastDailyTicketDay === "string") {
      base.state.lastDailyTicketDay = st.lastDailyTicketDay.trim().slice(0, 20);
    }
  }
  return base;
}
function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
function nonNegInt(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.floor(n));
}

// src/ui/icons.ts
var import_obsidian3 = require("obsidian");
var SVG_NS = "http://www.w3.org/2000/svg";
function attachLucide(parent, iconName, cls = "np-lucide") {
  const span = parent.createSpan({ cls });
  (0, import_obsidian3.setIcon)(span, iconName);
  return span;
}
function createCoinSvg(size = 13) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", "np-svg-coin");
  const outer = document.createElementNS(SVG_NS, "circle");
  outer.setAttribute("cx", "8");
  outer.setAttribute("cy", "8");
  outer.setAttribute("r", "6.8");
  outer.setAttribute("fill", "#f7cf68");
  outer.setAttribute("stroke", "#d4961a");
  outer.setAttribute("stroke-width", "1.4");
  svg.appendChild(outer);
  const inner = document.createElementNS(SVG_NS, "circle");
  inner.setAttribute("cx", "8");
  inner.setAttribute("cy", "8");
  inner.setAttribute("r", "4.3");
  inner.setAttribute("fill", "none");
  inner.setAttribute("stroke", "#d4961a");
  inner.setAttribute("stroke-width", "0.9");
  inner.setAttribute("opacity", "0.65");
  svg.appendChild(inner);
  const highlight = document.createElementNS(SVG_NS, "path");
  highlight.setAttribute("d", "M5.3 5.2 A4 4 0 0 1 10.6 4.8");
  highlight.setAttribute("fill", "none");
  highlight.setAttribute("stroke", "#fff8dc");
  highlight.setAttribute("stroke-width", "1.1");
  highlight.setAttribute("stroke-linecap", "round");
  svg.appendChild(highlight);
  return svg;
}
function createCrownSvg(size = 13) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", "np-svg-crown");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", "M2 12.2L1.5 5.2L5.1 8L8 3.3L10.9 8L14.5 5.2L14 12.2Z");
  path.setAttribute("fill", "#f5b82e");
  path.setAttribute("stroke", "#c28408");
  path.setAttribute("stroke-width", "1.1");
  path.setAttribute("stroke-linejoin", "round");
  svg.appendChild(path);
  const base = document.createElementNS(SVG_NS, "rect");
  base.setAttribute("x", "2.4");
  base.setAttribute("y", "12.6");
  base.setAttribute("width", "11.2");
  base.setAttribute("height", "1.5");
  base.setAttribute("rx", "0.6");
  base.setAttribute("fill", "#d99b10");
  svg.appendChild(base);
  return svg;
}
function createRankCrestSvg(tierIndex, color, size = 16) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", "np-svg-crest");
  const makeEl = (tag, attrs) => {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    svg.appendChild(el);
    return el;
  };
  switch (tierIndex) {
    case 0:
      makeEl("path", {
        d: "M3.5 9.5L8 4.5L12.5 9.5",
        fill: "none",
        stroke: color,
        "stroke-width": "1.9",
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      });
      makeEl("path", {
        d: "M5 12.2L8 9L11 12.2",
        fill: "none",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: "0.65"
      });
      break;
    case 1:
      makeEl("path", {
        d: "M8 2L13 4V8.2C13 11.2 10.9 13.4 8 14.3C5.1 13.4 3 11.2 3 8.2V4L8 2Z",
        fill: color,
        "fill-opacity": "0.18",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linejoin": "round"
      });
      break;
    case 2:
      makeEl("polygon", {
        points: "8,1.8 14,8 8,14.2 2,8",
        fill: color,
        "fill-opacity": "0.2",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linejoin": "round"
      });
      makeEl("circle", { cx: "8", cy: "8", r: "1.6", fill: color });
      break;
    case 3:
      makeEl("path", {
        d: "M8 1.5L9.8 6.2L14.5 8L9.8 9.8L8 14.5L6.2 9.8L1.5 8L6.2 6.2Z",
        fill: color,
        "fill-opacity": "0.22",
        stroke: color,
        "stroke-width": "1.4",
        "stroke-linejoin": "round"
      });
      break;
    case 4:
      makeEl("polygon", {
        points: "8,1.8 13.4,4.9 13.4,11.1 8,14.2 2.6,11.1 2.6,4.9",
        fill: color,
        "fill-opacity": "0.2",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linejoin": "round"
      });
      makeEl("polygon", {
        points: "8,4.6 10.8,8 8,11.4 5.2,8",
        fill: color,
        "fill-opacity": "0.75"
      });
      break;
    case 5:
      makeEl("polygon", {
        points: "8,1.8 14,12.8 2,12.8",
        fill: color,
        "fill-opacity": "0.22",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linejoin": "round"
      });
      makeEl("line", {
        x1: "8",
        y1: "2",
        x2: "8",
        y2: "12.8",
        stroke: color,
        "stroke-width": "1.2",
        opacity: "0.7"
      });
      break;
    case 6:
      makeEl("circle", {
        cx: "8",
        cy: "8",
        r: "3.4",
        fill: color,
        "fill-opacity": "0.28",
        stroke: color,
        "stroke-width": "1.5"
      });
      makeEl("path", {
        d: "M8 1.4V3.1M8 12.9V14.6M1.4 8H3.1M12.9 8H14.6M3.3 3.3L4.5 4.5M11.5 11.5L12.7 12.7M12.7 3.3L11.5 4.5M4.5 11.5L3.3 12.7",
        stroke: color,
        "stroke-width": "1.4",
        "stroke-linecap": "round"
      });
      break;
    default:
      makeEl("path", {
        d: "M2.2 12L1.8 5L5.2 7.8L8 3L10.8 7.8L14.2 5L13.8 12Z",
        fill: color,
        "fill-opacity": "0.3",
        stroke: color,
        "stroke-width": "1.4",
        "stroke-linejoin": "round"
      });
      makeEl("line", {
        x1: "2.5",
        y1: "13.5",
        x2: "13.5",
        y2: "13.5",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linecap": "round"
      });
      break;
  }
  return svg;
}
function createGripSvg() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 8 14");
  svg.setAttribute("width", "7");
  svg.setAttribute("height", "12");
  svg.setAttribute("class", "np-svg-grip");
  for (const cx of [2, 6]) {
    for (const cy of [3, 7, 11]) {
      const dot = document.createElementNS(SVG_NS, "circle");
      dot.setAttribute("cx", String(cx));
      dot.setAttribute("cy", String(cy));
      dot.setAttribute("r", "1");
      dot.setAttribute("fill", "currentColor");
      svg.appendChild(dot);
    }
  }
  return svg;
}

// src/ui/floating-pill.ts
var SVG_NS2 = "http://www.w3.org/2000/svg";
var RING_R = 6;
var RING_CIRC = 2 * Math.PI * RING_R;
var PomoFloatingPill = class {
  constructor(pos, handlers) {
    this.pulseTimer = null;
    this.dragging = false;
    this.didMove = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.origLeft = 0;
    this.origTop = 0;
    this.handlers = handlers;
    this.el = document.body.createDiv({ cls: "np-floating-pill" });
    this.applyPosition(pos);
    const grip = this.el.createSpan({ cls: "np-float-grip" });
    grip.appendChild(createGripSvg());
    const timerGroup = this.el.createSpan({ cls: "np-float-timer" });
    const svg = document.createElementNS(SVG_NS2, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("class", "np-status-ring");
    const bgCircle = document.createElementNS(SVG_NS2, "circle");
    bgCircle.setAttribute("cx", "8");
    bgCircle.setAttribute("cy", "8");
    bgCircle.setAttribute("r", String(RING_R));
    bgCircle.setAttribute("class", "np-status-ring-bg");
    svg.appendChild(bgCircle);
    this.ringProgressEl = document.createElementNS(SVG_NS2, "circle");
    this.ringProgressEl.setAttribute("cx", "8");
    this.ringProgressEl.setAttribute("cy", "8");
    this.ringProgressEl.setAttribute("r", String(RING_R));
    this.ringProgressEl.setAttribute("stroke-dasharray", RING_CIRC.toFixed(2));
    this.ringProgressEl.setAttribute("stroke-dashoffset", RING_CIRC.toFixed(2));
    this.ringProgressEl.setAttribute("class", "np-status-ring-fg");
    svg.appendChild(this.ringProgressEl);
    timerGroup.appendChild(svg);
    this.timeEl = timerGroup.createSpan({ cls: "np-status-time", text: "25:00" });
    this.taskEl = this.el.createSpan({ cls: "np-float-task", text: "" });
    this.taskEl.hide();
    const metaGroup = this.el.createSpan({ cls: "np-status-meta np-coin-inline" });
    metaGroup.appendChild(createCoinSvg(12));
    this.coinTextEl = metaGroup.createSpan({ cls: "np-status-coins", text: "0" });
    this.closeBtn = this.el.createEl("button", { cls: "np-float-close" });
    attachLucide(this.closeBtn, "x", "np-lucide-xs");
    this.closeBtn.addEventListener("pointerdown", (evt) => {
      evt.stopPropagation();
    });
    this.closeBtn.addEventListener("click", (evt) => {
      evt.preventDefault();
      evt.stopPropagation();
      this.handlers.onClose();
    });
    this.el.addEventListener("pointerdown", (evt) => {
      if (evt.button !== 0 || this.closeBtn.contains(evt.target)) return;
      this.dragging = true;
      this.didMove = false;
      this.dragStartX = evt.clientX;
      this.dragStartY = evt.clientY;
      const rect = this.el.getBoundingClientRect();
      this.origLeft = rect.left;
      this.origTop = rect.top;
      this.el.setPointerCapture(evt.pointerId);
    });
    this.el.addEventListener("pointermove", (evt) => {
      if (!this.dragging) return;
      const dx = evt.clientX - this.dragStartX;
      const dy = evt.clientY - this.dragStartY;
      if (!this.didMove && Math.hypot(dx, dy) < 5) return;
      this.didMove = true;
      this.applyClampedCoords(this.origLeft + dx, this.origTop + dy);
    });
    this.el.addEventListener("pointerup", (evt) => {
      if (!this.dragging) return;
      this.dragging = false;
      try {
        this.el.releasePointerCapture(evt.pointerId);
      } catch {
      }
      if (this.didMove) {
        const rect = this.el.getBoundingClientRect();
        this.handlers.onSavePosition({ x: Math.round(rect.left), y: Math.round(rect.top) });
        return;
      }
      this.clearCompletePulse();
      if (evt.metaKey || evt.ctrlKey || metaGroup.contains(evt.target)) {
        this.handlers.onOpenModal();
      } else if (evt.shiftKey) {
        this.handlers.onReset();
      } else {
        this.handlers.onToggleStartPause();
      }
    });
    this.el.addEventListener("contextmenu", (evt) => {
      evt.preventDefault();
      this.clearCompletePulse();
      if (evt.ctrlKey || evt.metaKey) {
        this.handlers.onOpenModal();
      } else {
        this.handlers.onSwitchPhase();
      }
    });
    this.onResizeBound = () => {
      const rect = this.el.getBoundingClientRect();
      this.applyClampedCoords(rect.left, rect.top);
    };
    window.addEventListener("resize", this.onResizeBound);
  }
  update(data, view) {
    const dashOffset = RING_CIRC * (1 - Math.min(1, Math.max(0, view.progress)));
    this.ringProgressEl.setAttribute("stroke-dashoffset", dashOffset.toFixed(2));
    this.el.toggleClass("is-running", view.status === "running");
    this.el.toggleClass("is-paused", view.status === "paused");
    this.el.toggleClass("is-break", view.phase === "break");
    this.timeEl.setText(formatCountdown(view.remainingMs));
    this.coinTextEl.setText(String(data.state.coins));
    const cleanTask = view.taskLabel.trim();
    if (cleanTask) {
      this.taskEl.setText(cleanTask.length > 16 ? `${cleanTask.slice(0, 15)}…` : cleanTask);
      this.taskEl.show();
    } else {
      this.taskEl.hide();
    }
    const curLeft = parseFloat(this.el.style.left);
    const curTop = parseFloat(this.el.style.top);
    if (Number.isFinite(curLeft) && Number.isFinite(curTop)) {
      this.applyClampedCoords(curLeft, curTop);
    }
  }
  triggerCompletePulse() {
    this.clearCompletePulse();
    this.el.addClass("is-done-pulse");
    this.pulseTimer = window.setTimeout(() => {
      this.clearCompletePulse();
    }, 6e3);
  }
  clearCompletePulse() {
    if (this.pulseTimer !== null) {
      window.clearTimeout(this.pulseTimer);
      this.pulseTimer = null;
    }
    this.el.removeClass("is-done-pulse");
  }
  destroy() {
    this.clearCompletePulse();
    window.removeEventListener("resize", this.onResizeBound);
    this.el.remove();
  }
  applyPosition(pos) {
    if (pos) {
      this.applyClampedCoords(pos.x, pos.y);
    } else {
      const defaultX = Math.max(16, window.innerWidth - 230);
      const defaultY = 48;
      this.applyClampedCoords(defaultX, defaultY);
    }
  }
  applyClampedCoords(x, y) {
    const maxX = Math.max(8, window.innerWidth - (this.el.offsetWidth || 180) - 8);
    const maxY = Math.max(8, window.innerHeight - (this.el.offsetHeight || 36) - 8);
    const cx = Math.min(maxX, Math.max(8, Math.round(x)));
    const cy = Math.min(maxY, Math.max(8, Math.round(y)));
    this.el.style.left = `${cx}px`;
    this.el.style.top = `${cy}px`;
  }
};

// src/ui/game-modal.ts
var import_obsidian4 = require("obsidian");

// src/ui/sound.ts
var sharedCtx = null;
var noiseBuffer = null;
var customApp = null;
var customFolder = "";
var sampleCache = /* @__PURE__ */ new Map();
var samplePending = /* @__PURE__ */ new Set();
function configureCustomSoundFolder(app, folder) {
  const clean = String(folder || "").trim().replace(/\/+$/, "");
  if (customApp !== app || customFolder !== clean) {
    customApp = app;
    customFolder = clean;
    sampleCache.clear();
    samplePending.clear();
  }
}
function normalizeOpts(input) {
  if (typeof input === "boolean") {
    return { enabled: input, volScale: 0.75, profile: "soft" };
  }
  const vol = Number.isFinite(Number(input.volume)) ? Math.min(100, Math.max(0, Number(input.volume))) : 75;
  return {
    enabled: Boolean(input.enabled) && vol > 0,
    volScale: vol / 100,
    profile: input.profile === "arcade" ? "arcade" : "soft"
  };
}
function getAudioContext() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {
    });
  }
  return sharedCtx;
}
function getNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    ch[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}
function hasFocusForUiCue() {
  if (typeof document === "undefined") return true;
  return typeof document.hasFocus === "function" ? document.hasFocus() : true;
}
function tryPlayCustomSample(cue, ctx, volScale) {
  if (!customApp || !customFolder) return false;
  const cacheKey = `${customFolder}/${cue}`;
  if (sampleCache.has(cacheKey)) {
    const buf = sampleCache.get(cacheKey);
    if (!buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(0.95, 0.7 * volScale);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    return true;
  }
  if (!samplePending.has(cacheKey)) {
    samplePending.add(cacheKey);
    void (async () => {
      try {
        const adapter = customApp?.vault?.adapter;
        if (!adapter) {
          sampleCache.set(cacheKey, null);
          return;
        }
        for (const ext of ["wav", "mp3", "ogg"]) {
          const path = `${customFolder}/${cue}.${ext}`;
          if (await adapter.exists(path)) {
            const bin = await adapter.readBinary(path);
            const decoded = await ctx.decodeAudioData(bin.slice(0));
            sampleCache.set(cacheKey, decoded);
            return;
          }
        }
        sampleCache.set(cacheKey, null);
      } catch {
        sampleCache.set(cacheKey, null);
      } finally {
        samplePending.delete(cacheKey);
      }
    })();
  }
  return false;
}
function playSynth(optsInput, cue, tones, noises = [], requireFocus = false) {
  const opts = normalizeOpts(optsInput);
  if (!opts.enabled) return;
  if (requireFocus && !hasFocusForUiCue()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (tryPlayCustomSample(cue, ctx, opts.volScale)) return;
    const base = ctx.currentTime;
    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = "lowpass";
    masterFilter.frequency.setValueAtTime(opts.profile === "arcade" ? 4200 : 2600, base);
    masterFilter.Q.setValueAtTime(0.7, base);
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1.85 * opts.volScale, base);
    masterFilter.connect(masterGain);
    masterGain.connect(ctx.destination);
    for (const t of tones) {
      const start = base + (t.delay ?? 0);
      const atk = Math.min(t.duration * 0.4, t.attack ?? 0.01);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = t.type ?? "sine";
      osc.frequency.setValueAtTime(t.freq, start);
      if (t.endFreq) {
        osc.frequency.exponentialRampToValueAtTime(t.endFreq, start + t.duration);
      }
      gain.gain.setValueAtTime(1e-4, start);
      gain.gain.linearRampToValueAtTime(t.gain, start + atk);
      gain.gain.exponentialRampToValueAtTime(1e-4, start + t.duration);
      osc.connect(gain);
      gain.connect(masterFilter);
      osc.start(start);
      osc.stop(start + t.duration + 0.02);
    }
    if (noises.length > 0) {
      const buf = getNoiseBuffer(ctx);
      for (const n of noises) {
        const start = base + (n.delay ?? 0);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(n.centerFreq, start);
        bp.Q.setValueAtTime(n.q, start);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(1e-4, start);
        gain.gain.linearRampToValueAtTime(n.gain, start + 3e-3);
        gain.gain.exponentialRampToValueAtTime(1e-4, start + n.duration);
        src.connect(bp);
        bp.connect(gain);
        gain.connect(masterFilter);
        src.start(start);
        src.stop(start + n.duration + 0.01);
      }
    }
  } catch {
  }
}
function playChipClickSound(opts) {
  playSynth(
    opts,
    "click",
    [{ freq: 520, endFreq: 340, duration: 0.03, gain: 0.055, type: "sine", attack: 4e-3 }],
    [{ centerFreq: 1900, q: 2, duration: 0.012, gain: 0.025 }],
    true
  );
}
function playStartSound(opts) {
  playSynth(
    opts,
    "start",
    [
      { freq: 392, duration: 0.08, gain: 0.07, type: "sine", delay: 0 },
      { freq: 523.25, duration: 0.08, gain: 0.075, type: "sine", delay: 0.055 },
      { freq: 783.99, duration: 0.16, gain: 0.08, type: "triangle", delay: 0.11 }
    ],
    [],
    true
  );
}
function playStopSound(opts) {
  playSynth(
    opts,
    "stop",
    [
      { freq: 587.33, duration: 0.08, gain: 0.065, type: "sine", delay: 0 },
      { freq: 392, duration: 0.16, gain: 0.07, type: "sine", delay: 0.06 }
    ],
    [],
    true
  );
}
function playCompleteSound(opts) {
  playSynth(opts, "complete", [
    { freq: 523.25, duration: 0.14, gain: 0.085, type: "triangle", delay: 0, attack: 0.015 },
    { freq: 659.25, duration: 0.16, gain: 0.085, type: "triangle", delay: 0.095, attack: 0.015 },
    { freq: 783.99, duration: 0.28, gain: 0.095, type: "sine", delay: 0.19, attack: 0.018 }
  ]);
}
function playRollTickSound(opts, step = 0, totalSteps = 12) {
  const { profile } = normalizeOpts(opts);
  const ratio = totalSteps > 1 ? Math.min(1, Math.max(0, step / (totalSteps - 1))) : 0.5;
  const fStart = profile === "arcade" ? 440 : 380;
  const fEnd = profile === "arcade" ? 820 : 680;
  const bodyFreq = fStart + (fEnd - fStart) * ratio;
  playSynth(
    opts,
    "roll-tick",
    [
      {
        freq: bodyFreq,
        endFreq: bodyFreq * 0.72,
        duration: 0.036,
        gain: 0.05,
        type: "triangle",
        attack: 3e-3
      }
    ],
    [
      {
        centerFreq: 2100 + ratio * 700,
        q: 2.2,
        duration: 0.014,
        gain: 0.04
      }
    ],
    true
  );
}
function playCoinSound(opts) {
  playSynth(opts, "coin", [
    // Primary metallic clink
    { freq: 1975.53, duration: 0.11, gain: 0.075, type: "sine", delay: 0, attack: 5e-3 },
    { freq: 2960, duration: 0.09, gain: 0.04, type: "sine", delay: 0, attack: 5e-3 },
    // Secondary bounce clink
    { freq: 2349.32, duration: 0.16, gain: 0.065, type: "sine", delay: 0.068, attack: 5e-3 },
    { freq: 3520, duration: 0.12, gain: 0.03, type: "sine", delay: 0.068, attack: 5e-3 }
  ]);
}
function playDiceOutcomeSound(opts, multiplier) {
  if (multiplier >= 2) {
    playSynth(opts, "big-win", [
      { freq: 523.25, duration: 0.11, gain: 0.08, type: "triangle", delay: 0 },
      { freq: 659.25, duration: 0.11, gain: 0.08, type: "triangle", delay: 0.075 },
      { freq: 783.99, duration: 0.13, gain: 0.085, type: "triangle", delay: 0.15 },
      { freq: 1046.5, duration: 0.3, gain: 0.095, type: "sine", delay: 0.225 },
      // Coin cascade tail
      { freq: 2093, duration: 0.11, gain: 0.05, type: "sine", delay: 0.26, attack: 5e-3 },
      { freq: 2637.02, duration: 0.15, gain: 0.045, type: "sine", delay: 0.33, attack: 5e-3 }
    ]);
  } else if (multiplier > 0) {
    playSynth(opts, "win", [
      { freq: 523.25, duration: 0.11, gain: 0.075, type: "triangle", delay: 0 },
      { freq: 659.25, duration: 0.19, gain: 0.08, type: "sine", delay: 0.08 },
      { freq: 1975.53, duration: 0.1, gain: 0.04, type: "sine", delay: 0.14, attack: 5e-3 }
    ]);
  } else if (multiplier <= -2) {
    playSynth(
      opts,
      "big-loss",
      [
        { freq: 145, endFreq: 78, duration: 0.18, gain: 0.12, type: "triangle", delay: 0, attack: 8e-3 },
        { freq: 293.66, endFreq: 220, duration: 0.24, gain: 0.075, type: "sine", delay: 0.06, attack: 0.015 },
        { freq: 220, endFreq: 164.81, duration: 0.28, gain: 0.07, type: "sine", delay: 0.16, attack: 0.015 }
      ],
      [{ centerFreq: 520, q: 1.4, duration: 0.025, gain: 0.035 }]
    );
  } else {
    playSynth(opts, "loss", [
      { freq: 280, endFreq: 210, duration: 0.15, gain: 0.08, type: "triangle", delay: 0, attack: 8e-3 },
      { freq: 220, endFreq: 185, duration: 0.18, gain: 0.06, type: "sine", delay: 0.07, attack: 0.012 }
    ]);
  }
}
function playStarUpSound(opts) {
  playSynth(opts, "star-up", [
    { freq: 659.25, duration: 0.12, gain: 0.075, type: "sine", delay: 0 },
    { freq: 987.77, duration: 0.22, gain: 0.085, type: "sine", delay: 0.09 }
  ]);
}
function playTierUpSound(opts) {
  playSynth(opts, "tier-up", [
    { freq: 523.25, duration: 0.13, gain: 0.08, type: "triangle", delay: 0 },
    { freq: 659.25, duration: 0.13, gain: 0.08, type: "triangle", delay: 0.08 },
    { freq: 783.99, duration: 0.15, gain: 0.085, type: "triangle", delay: 0.16 },
    { freq: 1174.66, duration: 0.34, gain: 0.095, type: "sine", delay: 0.24 }
  ]);
}
function playPrestigeSound(opts) {
  playSynth(opts, "prestige", [
    { freq: 261.63, duration: 0.45, gain: 0.07, type: "triangle", delay: 0, attack: 0.02 },
    { freq: 523.25, duration: 0.15, gain: 0.08, type: "triangle", delay: 0 },
    { freq: 659.25, duration: 0.15, gain: 0.08, type: "triangle", delay: 0.09 },
    { freq: 783.99, duration: 0.17, gain: 0.085, type: "triangle", delay: 0.18 },
    { freq: 1046.5, duration: 0.44, gain: 0.1, type: "sine", delay: 0.27 }
  ]);
}

// src/ui/trend-chart.ts
var SVG_NS3 = "http://www.w3.org/2000/svg";
function renderLeverageTrendSvg(container, historyNewestFirst) {
  container.empty();
  container.addClass("np-trend-wrap");
  const recent = historyNewestFirst.slice(0, 30).reverse();
  const W = 440;
  const H = 140;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 14;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const yMap = (mult) => {
    const clamped = Math.max(-4, Math.min(4, mult));
    const ratio = (4 - clamped) / 8;
    return padT + ratio * plotH;
  };
  const yZero = yMap(0);
  const svg = document.createElementNS(SVG_NS3, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "np-trend-svg");
  const uid = Math.random().toString(36).slice(2, 8);
  const defs = document.createElementNS(SVG_NS3, "defs");
  const posGrad = document.createElementNS(SVG_NS3, "linearGradient");
  posGrad.setAttribute("id", `np-pos-grad-${uid}`);
  posGrad.setAttribute("x1", "0");
  posGrad.setAttribute("y1", "0");
  posGrad.setAttribute("x2", "0");
  posGrad.setAttribute("y2", "1");
  posGrad.appendChild(makeStop("0%", "#22c55e", "0.28"));
  posGrad.appendChild(makeStop("100%", "#22c55e", "0.02"));
  defs.appendChild(posGrad);
  const negGrad = document.createElementNS(SVG_NS3, "linearGradient");
  negGrad.setAttribute("id", `np-neg-grad-${uid}`);
  negGrad.setAttribute("x1", "0");
  negGrad.setAttribute("y1", "0");
  negGrad.setAttribute("x2", "0");
  negGrad.setAttribute("y2", "1");
  negGrad.appendChild(makeStop("0%", "#ef4444", "0.02"));
  negGrad.appendChild(makeStop("100%", "#ef4444", "0.28"));
  defs.appendChild(negGrad);
  const clipPos = document.createElementNS(SVG_NS3, "clipPath");
  clipPos.setAttribute("id", `np-clip-pos-${uid}`);
  clipPos.appendChild(makeRect(padL, padT, plotW, yZero - padT));
  defs.appendChild(clipPos);
  const clipNeg = document.createElementNS(SVG_NS3, "clipPath");
  clipNeg.setAttribute("id", `np-clip-neg-${uid}`);
  clipNeg.appendChild(makeRect(padL, yZero, plotW, H - padB - yZero));
  defs.appendChild(clipNeg);
  svg.appendChild(defs);
  const yLevels = [
    { val: 4, label: "+4x" },
    { val: 2, label: "+2x" },
    { val: 0, label: "0x", isZero: true },
    { val: -2, label: "-2x" },
    { val: -4, label: "-4x" }
  ];
  for (const lvl of yLevels) {
    const y = yMap(lvl.val);
    const line = document.createElementNS(SVG_NS3, "line");
    line.setAttribute("x1", String(padL));
    line.setAttribute("x2", String(W - padR));
    line.setAttribute("y1", y.toFixed(1));
    line.setAttribute("y2", y.toFixed(1));
    line.setAttribute("class", lvl.isZero ? "np-trend-zero" : "np-trend-grid");
    svg.appendChild(line);
    const text = document.createElementNS(SVG_NS3, "text");
    text.setAttribute("x", String(padL - 6));
    text.setAttribute("y", (y + 3.5).toFixed(1));
    text.setAttribute("text-anchor", "end");
    text.setAttribute("class", "np-trend-axis-label");
    text.textContent = lvl.label;
    svg.appendChild(text);
  }
  const tooltip = container.createDiv({ cls: "np-chart-tooltip" });
  tooltip.hide();
  if (recent.length > 0) {
    const stepX = recent.length === 1 ? 0 : plotW / (recent.length - 1);
    const points = recent.map((rec, i) => ({
      x: recent.length === 1 ? padL + plotW / 2 : padL + i * stepX,
      y: yMap(rec.multiplier),
      rec
    }));
    for (const pt of points) {
      const vline = document.createElementNS(SVG_NS3, "line");
      vline.setAttribute("x1", pt.x.toFixed(1));
      vline.setAttribute("x2", pt.x.toFixed(1));
      vline.setAttribute("y1", String(padT));
      vline.setAttribute("y2", String(H - padB));
      vline.setAttribute("class", "np-trend-vgrid");
      svg.appendChild(vline);
    }
    if (points.length >= 2) {
      const firstX = points[0].x.toFixed(1);
      const lastX = points[points.length - 1].x.toFixed(1);
      const lineSegs = points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
      const areaD = `M ${firstX} ${yZero.toFixed(1)} ${lineSegs} L ${lastX} ${yZero.toFixed(1)} Z`;
      const areaPos = document.createElementNS(SVG_NS3, "path");
      areaPos.setAttribute("d", areaD);
      areaPos.setAttribute("fill", `url(#np-pos-grad-${uid})`);
      areaPos.setAttribute("clip-path", `url(#np-clip-pos-${uid})`);
      svg.appendChild(areaPos);
      const areaNeg = document.createElementNS(SVG_NS3, "path");
      areaNeg.setAttribute("d", areaD);
      areaNeg.setAttribute("fill", `url(#np-neg-grad-${uid})`);
      areaNeg.setAttribute("clip-path", `url(#np-clip-neg-${uid})`);
      svg.appendChild(areaNeg);
      const poly = document.createElementNS(SVG_NS3, "polyline");
      poly.setAttribute(
        "points",
        points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
      );
      poly.setAttribute("class", "np-trend-line");
      svg.appendChild(poly);
    }
    for (const pt of points) {
      const circle = document.createElementNS(SVG_NS3, "circle");
      circle.setAttribute("cx", pt.x.toFixed(1));
      circle.setAttribute("cy", pt.y.toFixed(1));
      circle.setAttribute("r", Math.abs(pt.rec.multiplier) >= 4 || points.length <= 12 ? "3.2" : "2.4");
      circle.setAttribute("class", pt.rec.multiplier >= 0 ? "np-trend-dot-pos" : "np-trend-dot-neg");
      svg.appendChild(circle);
      const hit = document.createElementNS(SVG_NS3, "circle");
      hit.setAttribute("cx", pt.x.toFixed(1));
      hit.setAttribute("cy", pt.y.toFixed(1));
      hit.setAttribute("r", "8");
      hit.setAttribute("fill", "transparent");
      hit.setAttribute("class", "np-trend-hit");
      const showTip = () => {
        const sign = pt.rec.appliedDelta >= 0 ? "+" : "";
        const multSign = pt.rec.multiplier > 0 ? "+" : "";
        tooltip.setText(
          `#${pt.rec.roll} (${multSign}${pt.rec.multiplier}x) · Bet ${pt.rec.bet} → ${sign}${pt.rec.appliedDelta}`
        );
        tooltip.toggleClass("is-pos", pt.rec.appliedDelta >= 0);
        tooltip.toggleClass("is-neg", pt.rec.appliedDelta < 0);
        const pctX = Math.min(82, Math.max(18, pt.x / W * 100));
        const pctY = Math.max(8, pt.y / H * 100 - 18);
        tooltip.setCssStyles({
          left: `${pctX.toFixed(1)}%`,
          top: `${pctY.toFixed(1)}%`
        });
        tooltip.show();
      };
      hit.addEventListener("mouseenter", showTip);
      hit.addEventListener("mousemove", showTip);
      hit.addEventListener("mouseleave", () => tooltip.hide());
      svg.appendChild(hit);
    }
  }
  container.appendChild(svg);
}
function makeStop(offset, color, opacity) {
  const stop = document.createElementNS(SVG_NS3, "stop");
  stop.setAttribute("offset", offset);
  stop.setAttribute("stop-color", color);
  stop.setAttribute("stop-opacity", opacity);
  return stop;
}
function makeRect(x, y, w, h) {
  const rect = document.createElementNS(SVG_NS3, "rect");
  rect.setAttribute("x", String(x));
  rect.setAttribute("y", String(y));
  rect.setAttribute("width", String(Math.max(0, w)));
  rect.setAttribute("height", String(Math.max(0, h)));
  return rect;
}

// src/ui/game-modal.ts
var SVG_NS4 = "http://www.w3.org/2000/svg";
var DIAL_R = 54;
var DIAL_CIRC = 2 * Math.PI * DIAL_R;
var PomoGameModal = class extends import_obsidian4.Modal {
  constructor(app, host) {
    super(app);
    this.topTab = "console";
    this.logTab = "rolls";
    this.spiralCandidates = [];
    this.spiralCandidatesLoaded = false;
    this.lastBanner = null;
    this.lastRollEffect = null;
    this.rolling = false;
    this.sweepTimeouts = [];
    this.coinAnimRaf = null;
    this.modalTickInterval = null;
    // Live dial DOM handles updated every 500ms without full re-render
    this.dialWrapEl = null;
    this.dialArcEl = null;
    this.dialTimeEl = null;
    this.dialPhaseEl = null;
    this.dialPlayBtnEl = null;
    this.lastDialStatus = null;
    this.host = host;
  }
  onOpen() {
    this.modalEl.addClass("np-game-modal");
    this.render();
    if (this.host.isSpiralLinked()) {
      void this.loadSpiralCandidates();
    }
    this.modalTickInterval = window.setInterval(() => {
      this.syncLiveDial();
    }, 500);
  }
  onClose() {
    this.clearSweepTimers();
    if (this.coinAnimRaf !== null) {
      window.cancelAnimationFrame(this.coinAnimRaf);
      this.coinAnimRaf = null;
    }
    if (this.modalTickInterval !== null) {
      window.clearInterval(this.modalTickInterval);
      this.modalTickInterval = null;
    }
    this.rolling = false;
    this.clearDialRefs();
    this.contentEl.empty();
  }
  refreshView() {
    if (this.rolling) return;
    this.render();
  }
  clearDialRefs() {
    this.dialWrapEl = null;
    this.dialArcEl = null;
    this.dialTimeEl = null;
    this.dialPhaseEl = null;
    this.dialPlayBtnEl = null;
    this.lastDialStatus = null;
  }
  syncLiveDial() {
    if (!this.dialWrapEl || !this.dialArcEl || !this.dialTimeEl || !this.dialPhaseEl) return;
    const snap = this.host.getTimerSnapshot();
    const dashOffset = DIAL_CIRC * (1 - Math.min(1, Math.max(0, snap.progress)));
    this.dialArcEl.setAttribute("stroke-dashoffset", dashOffset.toFixed(2));
    this.dialTimeEl.setText(formatCountdown(snap.remainingMs));
    this.dialPhaseEl.setText(snap.phase === "work" ? tr("phaseWork") : tr("phaseBreak"));
    this.dialWrapEl.toggleClass("is-running", snap.status === "running");
    this.dialWrapEl.toggleClass("is-paused", snap.status === "paused");
    this.dialWrapEl.toggleClass("is-break", snap.phase === "break");
    if (this.dialPlayBtnEl && this.lastDialStatus !== snap.status) {
      this.lastDialStatus = snap.status;
      this.dialPlayBtnEl.empty();
      attachLucide(this.dialPlayBtnEl, snap.status === "running" ? "pause" : "play", "np-lucide-sm");
    }
  }
  async loadSpiralCandidates() {
    try {
      this.spiralCandidates = await this.host.getSpiralTaskCandidates();
      this.spiralCandidatesLoaded = true;
      if (!this.rolling && this.topTab === "console") {
        this.render();
      }
    } catch {
      this.spiralCandidatesLoaded = true;
    }
  }
  clearSweepTimers() {
    for (const id of this.sweepTimeouts) {
      window.clearTimeout(id);
    }
    this.sweepTimeouts = [];
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    this.clearDialRefs();
    const data = this.host.getData();
    const topBar = contentEl.createDiv({ cls: "np-console-topbar" });
    const brand = topBar.createDiv({ cls: "np-modal-title-wrap" });
    attachLucide(brand, "dices", "np-lucide-title");
    brand.createEl("h3", { text: tr("pluginName"), cls: "np-modal-title" });
    const navTabs = topBar.createDiv({ cls: "np-nav-seg" });
    const tabs = [
      { id: "console", label: tr("tabConsole") },
      { id: "logs", label: tr("tabLogs") },
      { id: "ladder", label: tr("tabLadder") }
    ];
    for (const tb of tabs) {
      const btn = navTabs.createEl("button", {
        cls: `np-nav-btn ${this.topTab === tb.id ? "is-active" : ""}`,
        text: tb.label
      });
      btn.addEventListener("click", () => {
        if (this.rolling || this.topTab === tb.id) return;
        this.topTab = tb.id;
        this.render();
      });
    }
    const pinBtn = topBar.createEl("button", {
      cls: `np-pin-btn ${data.settings.floatingWidget ? "is-pinned" : ""}`
    });
    attachLucide(pinBtn, "pin", "np-lucide-sm");
    pinBtn.setAttribute("title", tr("pinFloatingTooltip"));
    pinBtn.setAttribute("aria-label", tr("pinFloatingTooltip"));
    pinBtn.addEventListener("click", () => {
      void (async () => {
        await this.host.toggleFloatingWidget();
        this.render();
      })();
    });
    if (this.topTab === "console") {
      this.renderConsoleTab(contentEl, data);
    } else if (this.topTab === "logs") {
      this.renderLogsTab(contentEl, data);
    } else {
      this.renderLadderTab(contentEl, data);
    }
  }
  renderConsoleTab(root, data) {
    const useZh = isZhLocale();
    const rank = resolveRank(data.state.coins, data.settings.rankTheme);
    const snap = this.host.getTimerSnapshot();
    const spiralLinked = this.host.isSpiralLinked();
    const grid = root.createDiv({ cls: "np-cockpit" });
    const leftCol = grid.createDiv({ cls: "np-pane np-pane-chrono" });
    const dialWrap = leftCol.createDiv({ cls: "np-dial-wrap" });
    this.dialWrapEl = dialWrap;
    const svg = document.createElementNS(SVG_NS4, "svg");
    svg.setAttribute("viewBox", "0 0 148 148");
    svg.setAttribute("class", "np-dial-svg");
    for (let i = 0; i < 12; i++) {
      const angle = i * 30 * Math.PI / 180;
      const r1 = 64;
      const r2 = i % 3 === 0 ? 69 : 67.5;
      const tick = document.createElementNS(SVG_NS4, "line");
      tick.setAttribute("x1", (74 + Math.cos(angle) * r1).toFixed(1));
      tick.setAttribute("y1", (74 + Math.sin(angle) * r1).toFixed(1));
      tick.setAttribute("x2", (74 + Math.cos(angle) * r2).toFixed(1));
      tick.setAttribute("y2", (74 + Math.sin(angle) * r2).toFixed(1));
      tick.setAttribute("class", i % 3 === 0 ? "np-dial-tick-major" : "np-dial-tick");
      svg.appendChild(tick);
    }
    const track = document.createElementNS(SVG_NS4, "circle");
    track.setAttribute("cx", "74");
    track.setAttribute("cy", "74");
    track.setAttribute("r", String(DIAL_R));
    track.setAttribute("class", "np-dial-track");
    svg.appendChild(track);
    const arc = document.createElementNS(SVG_NS4, "circle");
    arc.setAttribute("cx", "74");
    arc.setAttribute("cy", "74");
    arc.setAttribute("r", String(DIAL_R));
    arc.setAttribute("stroke-dasharray", DIAL_CIRC.toFixed(2));
    arc.setAttribute("stroke-dashoffset", DIAL_CIRC.toFixed(2));
    arc.setAttribute("class", "np-dial-arc");
    svg.appendChild(arc);
    this.dialArcEl = arc;
    dialWrap.appendChild(svg);
    const dialCenter = dialWrap.createDiv({ cls: "np-dial-center" });
    this.dialTimeEl = dialCenter.createDiv({ cls: "np-dial-time", text: formatCountdown(snap.remainingMs) });
    this.dialPhaseEl = dialCenter.createDiv({
      cls: "np-dial-phase",
      text: snap.phase === "work" ? tr("phaseWork") : tr("phaseBreak")
    });
    const controls = leftCol.createDiv({ cls: "np-dial-controls" });
    if (!spiralLinked) {
      const switchBtn = controls.createEl("button", { cls: "np-dial-icon-btn" });
      attachLucide(switchBtn, "repeat", "np-lucide-xs");
      switchBtn.setAttribute("title", tr("dialSwitchTip"));
      switchBtn.addEventListener("click", () => {
        this.host.switchPhase();
        window.setTimeout(() => this.syncLiveDial(), 40);
      });
    }
    const playBtn = controls.createEl("button", { cls: "np-dial-play-btn mod-cta" });
    this.dialPlayBtnEl = playBtn;
    playBtn.setAttribute("title", tr("dialToggleTip"));
    playBtn.addEventListener("click", () => {
      this.host.toggleTimer();
      window.setTimeout(() => this.render(), 60);
    });
    if (spiralLinked) {
      const syncBtn = controls.createEl("button", { cls: "np-dial-icon-btn" });
      attachLucide(syncBtn, "refresh-cw", "np-lucide-xs");
      syncBtn.setAttribute("title", tr("syncNow"));
      syncBtn.addEventListener("click", () => {
        void (async () => {
          await this.host.syncSpiralNow(true);
          await this.loadSpiralCandidates();
          this.render();
        })();
      });
    } else {
      const resetBtn = controls.createEl("button", { cls: "np-dial-icon-btn" });
      attachLucide(resetBtn, "rotate-ccw", "np-lucide-xs");
      resetBtn.setAttribute("title", tr("dialResetTip"));
      resetBtn.addEventListener("click", () => {
        this.host.resetTimer();
        window.setTimeout(() => this.syncLiveDial(), 40);
      });
    }
    this.syncLiveDial();
    const contextDock = leftCol.createDiv({ cls: "np-context-dock" });
    if (spiralLinked) {
      const linkBadge = contextDock.createDiv({ cls: "np-spiral-badge" });
      attachLucide(linkBadge, "orbit", "np-lucide-sm");
      linkBadge.createSpan({ text: tr("linkedSpiral") });
      const activeLabel = this.host.getActiveTaskLabel();
      if (activeLabel) {
        contextDock.createDiv({
          cls: "np-spiral-task",
          text: `${tr("activeTaskPrefix")} ${activeLabel}`
        });
      } else if (this.spiralCandidatesLoaded && this.spiralCandidates.length > 0 && snap.status !== "running") {
        const pickerRow = contextDock.createDiv({ cls: "np-spiral-picker" });
        const selectEl = pickerRow.createEl("select", { cls: "np-spiral-select" });
        selectEl.createEl("option", { value: "-1", text: tr("spiralTaskPickerDefault") });
        this.spiralCandidates.forEach((cand, idx) => {
          const prefix = cand.main ? "[#A] " : cand.isDoing ? "DOING · " : "";
          const label = `${prefix}${cand.label}`;
          selectEl.createEl("option", {
            value: String(idx),
            text: label.length > 26 ? `${label.slice(0, 25)}…` : label
          });
        });
        const startTaskBtn = pickerRow.createEl("button", {
          cls: "np-btn np-btn-ghost",
          text: tr("spiralTaskStartBtn")
        });
        startTaskBtn.addEventListener("click", () => {
          void (async () => {
            const idx = Number(selectEl.value);
            const chosen = idx >= 0 ? this.spiralCandidates[idx] ?? null : null;
            await this.host.startSpiralWithCandidate(chosen);
            window.setTimeout(() => this.render(), 80);
          })();
        });
      }
    } else {
      if (this.host.isSpiralModeSelected()) {
        contextDock.createDiv({ cls: "np-fallback-note", text: tr("spiralMissingFallback") });
      }
      const durRow = contextDock.createDiv({ cls: "np-mini-dur-row" });
      const wWrap = durRow.createDiv({ cls: "np-mini-dur" });
      wWrap.createSpan({ text: tr("phaseWork"), cls: "np-mini-dur-lbl" });
      const workInput = wWrap.createEl("input", {
        type: "number",
        cls: "np-mini-num",
        value: String(data.settings.workMinutes)
      });
      workInput.min = "1";
      workInput.max = "240";
      wWrap.createSpan({ text: "m", cls: "np-mini-dur-unit" });
      const bWrap = durRow.createDiv({ cls: "np-mini-dur" });
      bWrap.createSpan({ text: tr("phaseBreak"), cls: "np-mini-dur-lbl" });
      const breakInput = bWrap.createEl("input", {
        type: "number",
        cls: "np-mini-num",
        value: String(data.settings.breakMinutes)
      });
      breakInput.min = "1";
      breakInput.max = "120";
      bWrap.createSpan({ text: "m", cls: "np-mini-dur-unit" });
      const commitDurations = () => {
        void (async () => {
          const w = Math.min(240, Math.max(1, Math.round(Number(workInput.value) || data.settings.workMinutes)));
          const b = Math.min(120, Math.max(1, Math.round(Number(breakInput.value) || data.settings.breakMinutes)));
          workInput.value = String(w);
          breakInput.value = String(b);
          await this.host.updateDurations(w, b);
        })();
      };
      workInput.addEventListener("change", commitDurations);
      breakInput.addEventListener("change", commitDurations);
      const taskInput = contextDock.createEl("input", {
        type: "text",
        cls: "np-task-input",
        placeholder: tr("taskPlaceholder"),
        value: data.state.currentTaskLabel
      });
      taskInput.maxLength = 120;
      const saveTask = () => {
        const next = taskInput.value.trim();
        if (next !== data.state.currentTaskLabel) {
          data.state.currentTaskLabel = next;
          void this.host.saveAndRefresh();
        }
      };
      taskInput.addEventListener("change", saveTask);
      taskInput.addEventListener("blur", saveTask);
    }
    const rightCol = grid.createDiv({ cls: "np-pane np-pane-game" });
    const telemetry = rightCol.createDiv({ cls: "np-telemetry" });
    telemetry.style.setProperty("--np-tier-color", rank.color);
    const telTop = telemetry.createDiv({ cls: "np-tel-top" });
    const telRankSide = telTop.createDiv({ cls: "np-tel-rank-side" });
    const medallion = telRankSide.createDiv({ cls: "np-medallion" });
    medallion.appendChild(createRankCrestSvg(rank.tierIndex, rank.color, 20));
    const rankMeta = telRankSide.createDiv({ cls: "np-tel-rank-meta" });
    const rankTitleRow = rankMeta.createDiv({ cls: "np-tel-rank-title" });
    rankTitleRow.createSpan({ text: formatRankLabel(rank, useZh) });
    if (data.state.crowns > 0) {
      const crownTag = rankTitleRow.createSpan({ cls: "np-crown-tag" });
      crownTag.appendChild(createCrownSvg(11));
      crownTag.createSpan({ text: `×${data.state.crowns}` });
    }
    const starsRow = rankMeta.createDiv({ cls: "np-rank-stars" });
    for (let i = 0; i < rank.starsCount; i++) {
      starsRow.createSpan({ text: "★", cls: "np-star" });
    }
    const telCoinSide = telTop.createDiv({ cls: "np-tel-coin-side" });
    if (this.lastRollEffect) {
      const d = this.lastRollEffect.appliedDelta;
      telCoinSide.createSpan({
        cls: `np-delta-pill ${d >= 0 ? "is-pos" : "is-neg"}`,
        text: `${d >= 0 ? "+" : ""}${d}`
      });
    }
    const coinHero = telCoinSide.createSpan({ cls: "np-coin-hero", text: String(data.state.coins) });
    telCoinSide.appendChild(createCoinSvg(16));
    if (this.lastRollEffect && this.lastRollEffect.coinsFrom !== this.lastRollEffect.coinsTo) {
      this.animateCoinNumber(coinHero, this.lastRollEffect.coinsFrom, this.lastRollEffect.coinsTo);
    }
    const barTrack = telemetry.createDiv({ cls: "np-progress-track" });
    const pct = rank.isMaxRank ? 100 : rank.stepCoins > 0 ? Math.min(100, Math.max(0, rank.progressCoins / rank.stepCoins * 100)) : 0;
    const barFill = barTrack.createDiv({ cls: "np-progress-fill" });
    barFill.style.width = `${pct.toFixed(1)}%`;
    const telFoot = telemetry.createDiv({ cls: "np-tel-foot" });
    if (rank.isMaxRank) {
      telFoot.createSpan({ text: tr("maxRankReached"), cls: "np-tel-sub" });
      const prestigeBtn = telFoot.createEl("button", { cls: "np-btn np-btn-prestige" });
      prestigeBtn.appendChild(createCrownSvg(12));
      prestigeBtn.createSpan({ text: tr("prestigeBtn").replace(/\s*👑$/, "") });
      prestigeBtn.addEventListener("click", () => {
        void (async () => {
          const res = prestigeForCrown(data);
          if (res.ok) {
            this.lastRollEffect = null;
            playPrestigeSound(this.host.getSoundOptions());
            this.lastBanner = { ok: true, text: tr("prestigedNotice", { crowns: data.state.crowns }) };
            await this.host.saveAndRefresh();
            this.render();
          }
        })();
      });
    } else {
      const ladder = getRankLadder(data.settings.rankTheme);
      const topStep = ladder[ladder.length - 1];
      const topName = useZh ? topStep.zhTierName : topStep.tierName;
      telFoot.createSpan({
        cls: "np-tel-sub",
        text: `${rank.progressCoins} / ${rank.stepCoins} ${tr("coinsUnit")}`
      });
      const teaser = telFoot.createSpan({ cls: "np-tel-teaser" });
      teaser.appendChild(createCrownSvg(11));
      teaser.createSpan({ text: `${topName} (8,500)` });
    }
    const arena = rightCol.createDiv({ cls: "np-arena np-dice-card" });
    if (this.lastRollEffect?.bigWin) arena.addClass("is-big-win");
    if (this.lastRollEffect?.bigLoss) arena.addClass("is-big-loss");
    const arenaHead = arena.createDiv({ cls: "np-arena-head" });
    const arenaTitle = arenaHead.createDiv({ cls: "np-arena-title" });
    attachLucide(arenaTitle, "dices", "np-lucide-sm");
    arenaTitle.createSpan({ text: tr("diceArenaTitle") });
    const ticketUnit = getTicketUnitMinutes(data.settings.workMinutes);
    const ticketProg = Math.max(0, data.state.ticketProgressMinutes || 0);
    const ticketRemain = Math.max(1, ticketUnit - ticketProg);
    const arenaMeta = arenaHead.createDiv({ cls: "np-arena-meta" });
    if (data.settings.gameMode === "balanced") {
      if (ticketProg > 0) {
        const progPill = arenaMeta.createSpan({
          cls: "np-ticket-progress",
          text: `${ticketProg}/${ticketUnit}m`
        });
        progPill.setAttribute("title", tr("ticketProgressTooltip", { remain: ticketRemain }));
      }
      const ticketBadge = arenaMeta.createSpan({
        cls: `np-ticket-badge ${data.state.tickets > 0 ? "has-tickets" : ""}`
      });
      ticketBadge.setAttribute("title", tr("ticketTooltip", { unit: ticketUnit }));
      attachLucide(ticketBadge, "ticket", "np-lucide-xs");
      ticketBadge.createSpan({ text: tr("ticketsLeft", { n: data.state.tickets }) });
    }
    const padGrid = arena.createDiv({ cls: "np-odds-pad" });
    const slotEls = [];
    for (let face = 1; face <= 8; face++) {
      const mult = DICE_MULTIPLIERS[face];
      const isPos = mult > 0;
      const slot = padGrid.createDiv({
        cls: `np-odds-slot ${isPos ? "is-pos" : "is-neg"}`
      });
      if (this.lastRollEffect?.roll === face) {
        slot.addClass(isPos ? "is-landed-win" : "is-landed-loss");
      }
      slot.createSpan({ cls: "np-odds-face", text: String(face) });
      slot.createSpan({ cls: "np-odds-mult", text: `${isPos ? "+" : ""}${mult}x` });
      slotEls.push(slot);
    }
    const statusLine = arena.createDiv({ cls: "np-arena-status" });
    if (this.lastBanner) {
      statusLine.addClass(this.lastBanner.ok ? "is-win" : "is-loss");
      statusLine.setText(this.lastBanner.text);
    } else {
      statusLine.setText(
        data.settings.gameMode === "balanced" ? tr("diceSubtitleBalanced", { unit: ticketUnit }) : tr("diceSubtitleClassic")
      );
    }
    const maxBet = getMaxBet(data.state.coins, data.settings.gameMode);
    const check = canRollDice(data);
    const diceControls = arena.createDiv({ cls: "np-dice-controls" });
    const betInput = diceControls.createEl("input", {
      type: "number",
      cls: "np-bet-input",
      placeholder: maxBet > 0 ? tr("betPlaceholder", { min: 1, max: maxBet }) : "0"
    });
    betInput.min = "1";
    betInput.max = String(Math.max(1, maxBet));
    if (maxBet > 0) {
      betInput.value = String(Math.min(maxBet, Math.max(1, Math.floor(maxBet * 0.5))));
    }
    betInput.disabled = !check.ok;
    const rollBtn = diceControls.createEl("button", {
      cls: "np-btn np-btn-primary mod-cta",
      text: tr("rollBtn")
    });
    rollBtn.disabled = !check.ok;
    const chipEntries = [];
    const syncSelectedChip = () => {
      const cur = Math.floor(Number(betInput.value));
      for (const c of chipEntries) {
        c.el.toggleClass("is-selected", cur === c.val);
      }
    };
    if (maxBet > 0) {
      const bottomMetaRow = arena.createDiv({ cls: "np-arena-bottom-meta" });
      const chipsRow = bottomMetaRow.createDiv({ cls: "np-chips-row" });
      const fracs = [
        { label: "10%", ratio: 0.1 },
        { label: "25%", ratio: 0.25 },
        { label: "50%", ratio: 0.5 },
        { label: "Max", ratio: 1 }
      ];
      for (const f of fracs) {
        const val = f.ratio === 1 ? maxBet : Math.min(maxBet, Math.max(1, Math.floor(maxBet * f.ratio)));
        const chip = chipsRow.createEl("button", { cls: "np-chip", text: f.label });
        chip.setAttribute("title", `${val} ${tr("coinsUnit")}`);
        chip.disabled = !check.ok;
        chipEntries.push({ el: chip, val });
        chip.addEventListener("click", () => {
          playChipClickSound(this.host.getSoundOptions());
          betInput.value = String(val);
          syncSelectedChip();
        });
      }
      betInput.addEventListener("input", syncSelectedChip);
      syncSelectedChip();
      const netSign = data.state.totalDiceNet >= 0 ? "+" : "";
      bottomMetaRow.createSpan({
        cls: "np-focus-vs-dice",
        text: tr("focusVsDice", {
          focus: data.state.totalFocusCoins,
          dice: `${netSign}${data.state.totalDiceNet}`
        })
      });
    } else if (!check.ok) {
      arena.createDiv({
        cls: "np-dice-hint",
        text: check.reason === "no_coins" ? tr("noCoinsHint") : tr("noTicketsHint", { remain: ticketRemain })
      });
    }
    if (maxBet > 0 && !check.ok) {
      arena.createDiv({
        cls: "np-dice-hint",
        text: tr("noTicketsHint", { remain: ticketRemain })
      });
    }
    const triggerRoll = () => {
      if (this.rolling || !check.ok) return;
      const bet = Math.floor(Number(betInput.value));
      if (!Number.isFinite(bet) || bet < 1 || bet > maxBet) {
        new import_obsidian4.Notice(tr("rollInvalidBet", { max: maxBet }));
        return;
      }
      this.rolling = true;
      this.clearSweepTimers();
      rollBtn.disabled = true;
      betInput.disabled = true;
      for (const c of chipEntries) c.el.disabled = true;
      arena.removeClass("is-big-win", "is-big-loss");
      const targetRoll = Math.floor(Math.random() * 8) + 1;
      const hops = 12;
      const startFace = ((targetRoll - hops) % 8 + 8) % 8 + 1;
      let elapsedMs = 0;
      for (let i = 0; i < hops; i++) {
        const progress = i / (hops - 1);
        const stepDelay = Math.round(36 + progress * progress * 165);
        elapsedMs += stepDelay;
        const face = (startFace - 1 + i) % 8 + 1;
        const isFinal = i === hops - 1;
        const tid = window.setTimeout(async () => {
          for (const s of slotEls) {
            s.removeClass("is-sweep", "is-landed-win", "is-landed-loss");
          }
          slotEls[face - 1]?.addClass("is-sweep");
          rollBtn.setText(`🎲 ${face}`);
          playRollTickSound(this.host.getSoundOptions(), i, hops);
          if (!isFinal) return;
          this.rolling = false;
          const coinsBefore = data.state.coins;
          const rankBefore = resolveRank(coinsBefore, data.settings.rankTheme);
          const res = rollDice(data, bet, { rng: () => (targetRoll - 1) / 8 });
          if (res.ok && res.record) {
            const rec = res.record;
            const soundOpts = this.host.getSoundOptions();
            playDiceOutcomeSound(soundOpts, rec.multiplier);
            const rankAfter = resolveRank(rec.coinsAfter, data.settings.rankTheme);
            if (rankAfter.tierIndex > rankBefore.tierIndex) {
              window.setTimeout(() => playTierUpSound(soundOpts), 380);
            } else if (rankAfter.tierIndex === rankBefore.tierIndex && rankAfter.star > rankBefore.star) {
              window.setTimeout(() => playStarUpSound(soundOpts), 380);
            }
            const multStr = `${rec.multiplier > 0 ? "+" : ""}${rec.multiplier}`;
            this.lastBanner = rec.appliedDelta >= 0 ? { ok: true, text: tr("rollWinBanner", { roll: rec.roll, mult: multStr, delta: rec.appliedDelta }) } : { ok: false, text: tr("rollLossBanner", { roll: rec.roll, mult: multStr, delta: rec.appliedDelta }) };
            this.lastRollEffect = {
              roll: rec.roll,
              appliedDelta: rec.appliedDelta,
              coinsFrom: coinsBefore,
              coinsTo: rec.coinsAfter,
              bigWin: rec.roll >= 7,
              bigLoss: rec.roll <= 2
            };
            await this.host.saveAndRefresh();
          }
          this.render();
        }, elapsedMs);
        this.sweepTimeouts.push(tid);
      }
    };
    rollBtn.addEventListener("click", triggerRoll);
    betInput.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter") {
        evt.preventDefault();
        triggerRoll();
      }
    });
  }
  renderLogsTab(root, data) {
    const tabs = root.createDiv({ cls: "np-tabs" });
    const rollsTabBtn = tabs.createEl("button", {
      cls: `np-tab ${this.logTab === "rolls" ? "is-active" : ""}`,
      text: tr("tabRollLog")
    });
    const focusTabBtn = tabs.createEl("button", {
      cls: `np-tab ${this.logTab === "focus" ? "is-active" : ""}`,
      text: tr("tabFocusLog")
    });
    rollsTabBtn.addEventListener("click", () => {
      this.logTab = "rolls";
      this.render();
    });
    focusTabBtn.addEventListener("click", () => {
      this.logTab = "focus";
      this.render();
    });
    if (this.logTab === "rolls") {
      this.renderRollsSubtab(root, data);
    } else {
      this.renderFocusSubtab(root, data);
    }
  }
  renderRollsSubtab(root, data) {
    const stats = computeRollStats(data.state.rollHistory);
    const statsStrip = root.createDiv({ cls: "np-stats-strip" });
    const c1 = statsStrip.createDiv({ cls: "np-stat-cell" });
    c1.createDiv({ cls: "np-stat-cell-label", text: tr("statRolls") });
    c1.createDiv({ cls: "np-stat-cell-val", text: String(stats.totalRolls) });
    const c2 = statsStrip.createDiv({ cls: "np-stat-cell" });
    c2.createDiv({ cls: "np-stat-cell-label", text: tr("statWinRate") });
    c2.createDiv({ cls: "np-stat-cell-val", text: stats.totalRolls > 0 ? `${stats.winRatePct}%` : "—" });
    const c3 = statsStrip.createDiv({ cls: "np-stat-cell" });
    c3.createDiv({ cls: "np-stat-cell-label", text: tr("statBestWorst") });
    const bwText = stats.totalRolls > 0 ? `+${stats.biggestWin} / ${stats.biggestLoss}` : "—";
    c3.createDiv({ cls: "np-stat-cell-val", text: bwText });
    const c4 = statsStrip.createDiv({ cls: "np-stat-cell" });
    c4.createDiv({ cls: "np-stat-cell-label", text: tr("statStreak") });
    const streakText = stats.currentStreak.type === "win" ? `W${stats.currentStreak.count}` : stats.currentStreak.type === "loss" ? `L${stats.currentStreak.count}` : "—";
    c4.createDiv({
      cls: `np-stat-cell-val ${stats.currentStreak.type === "win" ? "np-pos" : stats.currentStreak.type === "loss" ? "np-neg" : ""}`,
      text: streakText
    });
    const chartCard = root.createDiv({ cls: "np-card" });
    chartCard.createDiv({ cls: "np-card-sub np-center", text: tr("leverageTrend") });
    const chartBox = chartCard.createDiv({ cls: "np-trend-box" });
    renderLeverageTrendSvg(chartBox, data.state.rollHistory);
    chartCard.createDiv({ cls: "np-odds-line", text: tr("oddsLine") });
    const logCard = root.createDiv({ cls: "np-card" });
    if (!data.state.rollHistory.length) {
      logCard.createDiv({ cls: "np-empty-log", text: tr("noRollsYet") });
    } else {
      const wrap = logCard.createDiv({ cls: "np-log-scroll" });
      const table = wrap.createEl("table", { cls: "np-table" });
      const thead = table.createEl("thead");
      const hrow = thead.createEl("tr");
      hrow.createEl("th", { text: tr("colDate") });
      hrow.createEl("th", { text: tr("colRoll") });
      hrow.createEl("th", { text: tr("colBet") });
      hrow.createEl("th", { text: tr("colOutcome") });
      const tbody = table.createEl("tbody");
      for (const rec of data.state.rollHistory) {
        const row = tbody.createEl("tr");
        row.createEl("td", { text: formatShortDate(rec.ts), cls: "np-mono" });
        row.createEl("td", { text: `${rec.roll} (${rec.multiplier > 0 ? "+" : ""}${rec.multiplier}x)` });
        row.createEl("td", { text: String(rec.bet) });
        row.createEl("td", {
          text: `${rec.appliedDelta >= 0 ? "+" : ""}${rec.appliedDelta}`,
          cls: rec.appliedDelta >= 0 ? "np-pos" : "np-neg"
        });
      }
    }
  }
  renderFocusSubtab(root, data) {
    const todayMs = getLogicalTodayStartMs(Date.now(), this.host.getDayCutoffHour());
    let todayMins = 0;
    let todayCoins = 0;
    let todaySessions = 0;
    for (const f of data.state.focusHistory) {
      if (f.ts >= todayMs) {
        todayMins += f.minutes;
        todayCoins += f.coins;
        if (f.completed) todaySessions += 1;
      }
    }
    const summaryCard = root.createDiv({ cls: "np-card np-center" });
    summaryCard.createDiv({
      cls: "np-focus-summary",
      text: tr("todayFocusSummary", { mins: todayMins, coins: todayCoins, sessions: todaySessions })
    });
    if (this.host.isSpiralLinked()) {
      summaryCard.createDiv({ cls: "np-focus-jump-hint", text: tr("clickRowToOpenJournal") });
    }
    const logCard = root.createDiv({ cls: "np-card" });
    if (!data.state.focusHistory.length) {
      logCard.createDiv({ cls: "np-empty-log", text: tr("noFocusYet") });
    } else {
      const wrap = logCard.createDiv({ cls: "np-log-scroll" });
      const table = wrap.createEl("table", { cls: "np-table" });
      const thead = table.createEl("thead");
      const hrow = thead.createEl("tr");
      hrow.createEl("th", { text: tr("colDate") });
      hrow.createEl("th", { text: tr("colTask") });
      hrow.createEl("th", { text: tr("colDuration") });
      hrow.createEl("th", { text: tr("colCoins") });
      const tbody = table.createEl("tbody");
      const canJump = this.host.isSpiralLinked();
      for (const rec of data.state.focusHistory) {
        const row = tbody.createEl("tr");
        if (canJump && rec.source !== "standalone") {
          row.addClass("np-focus-row-link");
          row.addEventListener("click", () => {
            void (async () => {
              await this.host.openSpiralTodayJournal();
              this.close();
            })();
          });
        }
        row.createEl("td", { text: formatShortDate(rec.ts), cls: "np-mono" });
        const taskTd = row.createEl("td");
        const taskWrap = taskTd.createSpan({ cls: "np-focus-task-cell" });
        if (rec.isMainline) {
          taskWrap.createSpan({ cls: "np-mainline-badge", text: "[#A] 1.5×" });
        }
        const label = rec.label || tr("untitledFocus");
        taskWrap.createSpan({ text: label.length > 24 ? `${label.slice(0, 23)}…` : label });
        row.createEl("td", { text: `${rec.minutes}m` });
        row.createEl("td", { text: `+${rec.coins}`, cls: "np-pos" });
      }
    }
  }
  renderLadderTab(root, data) {
    const useZh = isZhLocale();
    const current = resolveRank(data.state.coins, data.settings.rankTheme);
    const ladder = getRankLadder(data.settings.rankTheme);
    const tiers = /* @__PURE__ */ new Map();
    for (const step of ladder) {
      const arr = tiers.get(step.tierIndex) ?? [];
      arr.push(step);
      tiers.set(step.tierIndex, arr);
    }
    const grid = root.createDiv({ cls: "np-tier-grid" });
    for (const [tierIdx, steps] of tiers.entries()) {
      const first = steps[0];
      const last = steps[steps.length - 1];
      const isCurrentTier = current.tierIndex === tierIdx;
      const isDoneTier = current.tierIndex > tierIdx;
      const card = grid.createDiv({
        cls: `np-tier-card ${isCurrentTier ? "is-current-tier" : ""} ${isDoneTier ? "is-done-tier" : ""}`
      });
      card.style.setProperty("--np-card-tier", first.color);
      const top = card.createDiv({ cls: "np-tier-card-top" });
      const titleWrap = top.createDiv({ cls: "np-tier-card-title" });
      titleWrap.appendChild(createRankCrestSvg(tierIdx, first.color, 16));
      titleWrap.createSpan({ text: useZh ? first.zhTierName : first.tierName });
      const rangeLabel = last.nextCoins !== null ? `${first.minCoins} → ${last.nextCoins}` : `${first.minCoins}+`;
      top.createSpan({ cls: "np-tier-range", text: rangeLabel });
      if (first.isMaxRank) {
        const badge = card.createDiv({
          cls: `np-tier-prestige-badge ${isCurrentTier ? "is-active" : ""}`
        });
        badge.appendChild(createCrownSvg(12));
        badge.createSpan({
          text: isCurrentTier ? tr("prestigeReadyTag") : `8,500+ ${tr("coinsUnit")}`
        });
      } else {
        const pipsRow = card.createDiv({ cls: "np-tier-pips" });
        for (const st of steps) {
          const isCurStar = isCurrentTier && st.star === current.star;
          const isDoneStar = isDoneTier || isCurrentTier && st.star < current.star;
          const pip = pipsRow.createSpan({
            cls: `np-star-pip ${isCurStar ? "is-current" : isDoneStar ? "is-done" : "is-locked"}`,
            text: st.romanStar
          });
          const tipRange = st.nextCoins !== null ? `${st.minCoins} → ${st.nextCoins}` : `${st.minCoins}+`;
          pip.setAttribute("title", `${useZh ? st.zhTierName : st.tierName} ${st.romanStar}: ${tipRange} ${tr("coinsUnit")}`);
        }
      }
    }
  }
  animateCoinNumber(el, from, to) {
    if (this.coinAnimRaf !== null) {
      window.cancelAnimationFrame(this.coinAnimRaf);
      this.coinAnimRaf = null;
    }
    const start = performance.now();
    const duration = 300;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(from + (to - from) * eased);
      el.setText(String(val));
      if (t < 1) {
        this.coinAnimRaf = window.requestAnimationFrame(step);
      } else {
        this.coinAnimRaf = null;
      }
    };
    this.coinAnimRaf = window.requestAnimationFrame(step);
  }
};
function formatShortDate(ts) {
  const d = new Date(ts);
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yy}/${mm}/${dd} ${hh}:${mi}`;
}

// src/ui/notify.ts
function requestDesktopNotificationPermissionIfNeeded(enabled) {
  if (!enabled || typeof Notification === "undefined") return;
  try {
    if (Notification.permission === "default") {
      void Notification.requestPermission().catch(() => {
      });
    }
  } catch {
  }
}
function sendDesktopNotification(enabled, title, body) {
  if (!enabled || typeof Notification === "undefined") return;
  try {
    if (Notification.permission === "granted") {
      const n = new Notification(title, { body });
      n.onclick = () => {
        try {
          window.focus();
        } catch {
        }
      };
    } else if (Notification.permission === "default") {
      void Notification.requestPermission().then((perm) => {
        if (perm === "granted") {
          const n = new Notification(title, { body });
          n.onclick = () => window.focus();
        }
      }).catch(() => {
      });
    }
  } catch {
  }
}

// src/ui/status-bar.ts
var SVG_NS5 = "http://www.w3.org/2000/svg";
var RING_R2 = 6;
var RING_CIRC2 = 2 * Math.PI * RING_R2;
var PomoStatusBar = class {
  constructor(containerEl, handlers) {
    this.tooltipAttached = false;
    this.pulseTimer = null;
    this.lastCrestSig = "";
    this.rootEl = containerEl;
    this.rootEl.addClass("np-status-pill");
    const svg = document.createElementNS(SVG_NS5, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("class", "np-status-ring");
    const bgCircle = document.createElementNS(SVG_NS5, "circle");
    bgCircle.setAttribute("cx", "8");
    bgCircle.setAttribute("cy", "8");
    bgCircle.setAttribute("r", String(RING_R2));
    bgCircle.setAttribute("class", "np-status-ring-bg");
    svg.appendChild(bgCircle);
    this.ringProgressEl = document.createElementNS(SVG_NS5, "circle");
    this.ringProgressEl.setAttribute("cx", "8");
    this.ringProgressEl.setAttribute("cy", "8");
    this.ringProgressEl.setAttribute("r", String(RING_R2));
    this.ringProgressEl.setAttribute("stroke-dasharray", RING_CIRC2.toFixed(2));
    this.ringProgressEl.setAttribute("stroke-dashoffset", RING_CIRC2.toFixed(2));
    this.ringProgressEl.setAttribute("class", "np-status-ring-fg");
    svg.appendChild(this.ringProgressEl);
    this.rootEl.appendChild(svg);
    this.timeEl = this.rootEl.createSpan({ cls: "np-status-time", text: "25:00" });
    this.rootEl.createSpan({ cls: "np-status-sep", text: "·" });
    const metaGroup = this.rootEl.createSpan({ cls: "np-status-meta" });
    const coinWrap = metaGroup.createSpan({ cls: "np-coin-inline" });
    coinWrap.appendChild(createCoinSvg(12));
    this.coinTextEl = coinWrap.createSpan({ cls: "np-status-coins", text: "0" });
    this.rankEl = metaGroup.createSpan({ cls: "np-status-rank" });
    metaGroup.addEventListener("click", (evt) => {
      evt.preventDefault();
      evt.stopPropagation();
      this.clearCompletePulse();
      if (evt.shiftKey) {
        handlers.onReset();
      } else {
        handlers.onOpenModal();
      }
    });
    this.rootEl.addEventListener("click", (evt) => {
      evt.preventDefault();
      this.clearCompletePulse();
      if (evt.metaKey || evt.ctrlKey) {
        handlers.onOpenModal();
      } else if (evt.shiftKey) {
        handlers.onReset();
      } else {
        handlers.onToggleStartPause();
      }
    });
    this.rootEl.addEventListener("contextmenu", (evt) => {
      evt.preventDefault();
      this.clearCompletePulse();
      if (evt.ctrlKey || evt.metaKey) {
        handlers.onOpenModal();
      } else {
        handlers.onSwitchPhase();
      }
    });
  }
  triggerCompletePulse() {
    this.clearCompletePulse();
    this.rootEl.addClass("is-done-pulse");
    this.pulseTimer = window.setTimeout(() => {
      this.clearCompletePulse();
    }, 6e3);
  }
  clearCompletePulse() {
    if (this.pulseTimer !== null) {
      window.clearTimeout(this.pulseTimer);
      this.pulseTimer = null;
    }
    this.rootEl.removeClass("is-done-pulse");
  }
  update(data, view) {
    const dashOffset = RING_CIRC2 * (1 - Math.min(1, Math.max(0, view.progress)));
    this.ringProgressEl.setAttribute("stroke-dashoffset", dashOffset.toFixed(2));
    this.rootEl.toggleClass("is-running", view.status === "running");
    this.rootEl.toggleClass("is-paused", view.status === "paused");
    this.rootEl.toggleClass("is-break", view.phase === "break");
    this.timeEl.setText(formatCountdown(view.remainingMs));
    this.coinTextEl.setText(String(data.state.coins));
    if (data.settings.showRankInStatusBar) {
      const rank = resolveRank(data.state.coins, data.settings.rankTheme);
      const label = formatRankLabel(rank, isZhLocale());
      const sig = `${rank.tierIndex}|${rank.color}|${data.state.crowns}`;
      if (sig !== this.lastCrestSig) {
        this.lastCrestSig = sig;
        this.rankEl.empty();
        this.rankEl.appendChild(createRankCrestSvg(rank.tierIndex, rank.color, 13));
        if (data.state.crowns > 0) {
          const crownWrap = this.rankEl.createSpan({ cls: "np-crown-inline" });
          crownWrap.appendChild(createCrownSvg(11));
          crownWrap.createSpan({ text: String(data.state.crowns) });
        }
      }
      this.rankEl.setAttribute("aria-label", label);
      this.rankEl.show();
    } else {
      this.rankEl.hide();
    }
    const tip = view.isSpiralLinked ? tr("statusTooltipSpiral") : tr("statusTooltip");
    if (!this.tooltipAttached || this.rootEl.getAttribute("aria-label") !== tip) {
      this.rootEl.setAttribute("aria-label", tip);
      this.rootEl.setAttribute("title", tip);
      this.tooltipAttached = true;
    }
  }
};

// src/main.ts
var NautilusPomoPlugin = class extends import_obsidian5.Plugin {
  constructor() {
    super(...arguments);
    this.dataModel = createDefaultData();
    this.timer = new PomodoroTimer(25, 5);
    this.statusBar = null;
    this.floatingPill = null;
    this.activeModal = null;
    this.wasSpiralActive = false;
    this.isFreshInstall = false;
  }
  async onload() {
    const rawData = await this.loadData();
    this.isFreshInstall = rawData == null;
    this.dataModel = normalizeData(rawData);
    this.timer.updateDurations(this.dataModel.settings.workMinutes, this.dataModel.settings.breakMinutes);
    configureCustomSoundFolder(this.app, this.dataModel.settings.customSoundFolder);
    const statusEl = this.addStatusBarItem();
    this.statusBar = new PomoStatusBar(statusEl, {
      onToggleStartPause: () => this.toggleTimer(),
      onSwitchPhase: () => this.switchPhase(),
      onReset: () => this.resetTimer(),
      onOpenModal: () => this.openGameModal()
    });
    this.addRibbonIcon("dices", tr("pluginName"), () => this.openGameModal());
    this.addCommand({
      id: "open-console",
      name: tr("cmdOpenModal"),
      callback: () => this.openGameModal()
    });
    this.addCommand({
      id: "toggle-pomodoro",
      name: tr("cmdToggle"),
      callback: () => this.toggleTimer()
    });
    this.addCommand({
      id: "switch-pomodoro-phase",
      name: tr("cmdSwitchPhase"),
      callback: () => this.switchPhase()
    });
    this.addCommand({
      id: "reset-pomodoro",
      name: tr("cmdReset"),
      callback: () => this.resetTimer()
    });
    this.addCommand({
      id: "sync-nautilus-spiral",
      name: tr("cmdSyncSpiral"),
      callback: async () => {
        await this.syncSpiralNow(true);
      }
    });
    this.addCommand({
      id: "toggle-floating-timer",
      name: tr("cmdToggleFloating"),
      callback: async () => {
        await this.toggleFloatingWidget();
      }
    });
    this.addSettingTab(new NautilusPomoSettingTab(this.app, this));
    this.registerInterval(
      window.setInterval(() => {
        this.onTick();
      }, 1e3)
    );
    this.registerInterval(
      window.setInterval(() => {
        if (this.dataModel.settings.dataSource !== "standalone") {
          void this.syncSpiralNow(false);
        }
      }, 15e3)
    );
    this.app.workspace.onLayoutReady(() => {
      if (this.isFreshInstall && getNautilusSpiralApi(this.app)) {
        this.dataModel.settings.dataSource = "spiral-all";
        void this.saveData(this.dataModel).then(() => this.syncSpiralNow(false));
      } else if (this.dataModel.settings.dataSource !== "standalone") {
        void this.syncSpiralNow(false);
      }
      this.syncFloatingPill();
      this.refreshAllUi();
    });
    this.syncFloatingPill();
    this.refreshAllUi();
  }
  onunload() {
    if (this.activeModal) {
      this.activeModal.close();
      this.activeModal = null;
    }
    if (this.floatingPill) {
      this.floatingPill.destroy();
      this.floatingPill = null;
    }
  }
  getData() {
    return this.dataModel;
  }
  getSoundOptions() {
    return {
      enabled: this.dataModel.settings.soundEnabled,
      volume: this.dataModel.settings.soundVolume,
      profile: this.dataModel.settings.soundProfile
    };
  }
  getDayCutoffHour() {
    const api = this.isSpiralLinked() ? getNautilusSpiralApi(this.app) : null;
    return api ? resolveSpiralDayCutoff(api) : 0;
  }
  async saveAndRefresh() {
    await this.saveData(this.dataModel);
    this.refreshAllUi();
  }
  isSpiralModeSelected() {
    return this.dataModel.settings.dataSource !== "standalone";
  }
  isSpiralLinked() {
    return this.isSpiralModeSelected() && getNautilusSpiralApi(this.app) !== null;
  }
  getActiveTaskLabel() {
    if (this.isSpiralLinked()) {
      const summary = getNautilusSpiralApi(this.app)?.getPomodoroSummary?.(Date.now());
      return summary?.label || "";
    }
    return this.dataModel.state.currentTaskLabel || "";
  }
  async getSpiralTaskCandidates() {
    const api = this.isSpiralLinked() ? getNautilusSpiralApi(this.app) : null;
    if (!api || typeof api.snapshot !== "function") return [];
    const snap = await api.snapshot();
    const defaultPath = typeof api.todayPath === "function" ? api.todayPath() : "";
    return extractSpiralTaskCandidates(snap, defaultPath);
  }
  async startSpiralWithCandidate(candidate) {
    const api = getNautilusSpiralApi(this.app);
    if (!api || typeof api.startPomodoro !== "function") return;
    this.cancelLocalBreakIfActive();
    let taskSpec = null;
    if (candidate) {
      const targetPath = candidate.refPath || (typeof api.todayPath === "function" ? api.todayPath() : "");
      const file = targetPath ? this.app.vault.getAbstractFileByPath(targetPath) : null;
      if (file instanceof import_obsidian5.TFile && typeof api.parseJournal === "function") {
        try {
          const content = await this.app.vault.cachedRead(file);
          const item = findSpiralTaskItem(api.parseJournal(content), candidate.label, candidate.refLine);
          if (item) {
            taskSpec = { file, item };
          }
        } catch {
        }
      }
      if (!taskSpec) {
        taskSpec = {
          ref: {
            path: targetPath,
            key: spiralWorkKey(candidate.label),
            label: candidate.label
          }
        };
      }
    }
    await api.startPomodoro(null, taskSpec);
    this.refreshAllUi();
  }
  async openSpiralTodayJournal() {
    const api = getNautilusSpiralApi(this.app);
    if (api && typeof api.openToday === "function") {
      await api.openToday(true);
    }
  }
  async toggleFloatingWidget() {
    this.dataModel.settings.floatingWidget = !this.dataModel.settings.floatingWidget;
    this.syncFloatingPill();
    await this.saveAndRefresh();
  }
  syncFloatingPill() {
    if (this.dataModel.settings.floatingWidget) {
      if (!this.floatingPill) {
        this.floatingPill = new PomoFloatingPill(this.dataModel.state.floatingPos, {
          onToggleStartPause: () => this.toggleTimer(),
          onSwitchPhase: () => this.switchPhase(),
          onReset: () => this.resetTimer(),
          onOpenModal: () => this.openGameModal(),
          onClose: () => {
            this.dataModel.settings.floatingWidget = false;
            this.syncFloatingPill();
            void this.saveAndRefresh();
          },
          onSavePosition: (pos) => {
            this.dataModel.state.floatingPos = pos;
            void this.saveData(this.dataModel);
          }
        });
      }
      this.refreshStatusBar();
    } else if (this.floatingPill) {
      this.floatingPill.destroy();
      this.floatingPill = null;
    }
  }
  getTimerSnapshot() {
    const api = this.isSpiralModeSelected() ? getNautilusSpiralApi(this.app) : null;
    if (api && typeof api.getPomodoroSummary === "function") {
      const summary = api.getPomodoroSummary(Date.now());
      if (summary) {
        const totalMs2 = Math.max(6e4, summary.minutes * 6e4);
        const remainingMs = Math.max(0, summary.end - Date.now());
        const progress = Math.min(1, Math.max(0, (totalMs2 - remainingMs) / totalMs2));
        return {
          phase: "work",
          status: "running",
          remainingMs,
          totalMs: totalMs2,
          progress
        };
      }
      const localSnap = this.timer.getSnapshot(Date.now());
      if (localSnap.phase === "break" && localSnap.status !== "idle") {
        return localSnap;
      }
      const spiralMins = resolveSpiralIdleMinutes(api, this.dataModel.settings.workMinutes);
      const totalMs = spiralMins * 6e4;
      return {
        phase: "work",
        status: "idle",
        remainingMs: totalMs,
        totalMs,
        progress: 0
      };
    }
    return this.timer.getSnapshot(Date.now());
  }
  toggleTimer() {
    const api = this.isSpiralModeSelected() ? getNautilusSpiralApi(this.app) : null;
    if (api && typeof api.getPomodoroSummary === "function") {
      const active = api.getPomodoroSummary(Date.now());
      if (active && typeof api.stopPomodoro === "function") {
        void api.stopPomodoro(false, { ask: true }).then(() => {
          void this.syncSpiralNow(false);
        });
        return;
      }
      const localSnap = this.timer.getSnapshot(Date.now());
      if (localSnap.phase === "break" && localSnap.status !== "idle") {
        this.timer.toggleStartPause(Date.now());
        this.refreshAllUi();
        return;
      }
      if (!active && typeof api.startPomodoro === "function") {
        this.cancelLocalBreakIfActive();
        void api.startPomodoro(null, null).then(() => this.refreshAllUi());
      }
      return;
    }
    const nextStatus = this.timer.toggleStartPause(Date.now());
    if (nextStatus === "running") {
      playStartSound(this.getSoundOptions());
      requestDesktopNotificationPermissionIfNeeded(this.dataModel.settings.desktopNotifications);
    } else {
      playStopSound(this.getSoundOptions());
    }
    this.refreshAllUi();
  }
  switchPhase() {
    if (this.isSpiralLinked()) {
      const localSnap = this.timer.getSnapshot(Date.now());
      if (localSnap.phase === "break" && localSnap.status !== "idle") {
        this.cancelLocalBreakIfActive();
        this.refreshAllUi();
        return;
      }
      this.openGameModal();
      return;
    }
    const partial = this.timer.switchPhase(Date.now());
    if (partial && partial.elapsedMinutes >= 1) {
      this.creditStandalonePartialFocus(partial.elapsedMinutes, Date.now());
    }
    this.refreshAllUi();
  }
  resetTimer() {
    if (this.isSpiralLinked()) {
      const localSnap = this.timer.getSnapshot(Date.now());
      if (localSnap.phase === "break" && localSnap.status !== "idle") {
        this.cancelLocalBreakIfActive();
        this.refreshAllUi();
      }
      return;
    }
    const partial = this.timer.reset(Date.now());
    if (partial && partial.elapsedMinutes >= 1) {
      this.creditStandalonePartialFocus(partial.elapsedMinutes, Date.now());
    }
    this.refreshAllUi();
  }
  creditStandalonePartialFocus(elapsedMinutes, nowMs) {
    const rankBefore = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
    const ticketsBefore = this.dataModel.state.tickets;
    const gained = awardFocus(this.dataModel, {
      minutes: elapsedMinutes,
      completedSession: false,
      dayKey: getLogicalDayKey(nowMs, this.getDayCutoffHour()),
      ts: nowMs
    });
    if (gained <= 0) return;
    const rankAfter = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
    this.playFocusOrRankCue(rankBefore, rankAfter, true);
    const ticketsGained = this.dataModel.state.tickets - ticketsBefore;
    if (this.dataModel.settings.gameMode === "balanced") {
      if (ticketsGained > 0) {
        new import_obsidian5.Notice(tr("partialWorkTicketNotice", { coins: gained, tickets: ticketsGained }));
      } else {
        const unit = getTicketUnitMinutes(this.dataModel.settings.workMinutes);
        new import_obsidian5.Notice(
          tr("partialWorkProgressNotice", {
            coins: gained,
            prog: this.dataModel.state.ticketProgressMinutes,
            unit
          })
        );
      }
    } else {
      new import_obsidian5.Notice(tr("partialWorkNotice", { coins: gained }));
    }
    void this.saveData(this.dataModel);
  }
  async updateDurations(workMinutes, breakMinutes) {
    this.dataModel.settings.workMinutes = workMinutes;
    this.dataModel.settings.breakMinutes = breakMinutes;
    this.timer.updateDurations(workMinutes, breakMinutes);
    await this.saveAndRefresh();
  }
  openGameModal() {
    if (this.activeModal) {
      this.activeModal.close();
    }
    const modal = new PomoGameModal(this.app, this);
    const origOnClose = modal.onClose.bind(modal);
    modal.onClose = () => {
      origOnClose();
      if (this.activeModal === modal) {
        this.activeModal = null;
      }
    };
    this.activeModal = modal;
    modal.open();
  }
  async syncSpiralNow(showNotice = false, opts = {}) {
    if (this.dataModel.settings.dataSource === "standalone") return 0;
    const api = getNautilusSpiralApi(this.app);
    if (!api) return 0;
    const mode = this.dataModel.settings.dataSource;
    const state = api.getState?.();
    const dayCutoffHour = resolveSpiralDayCutoff(api);
    const todayKey = resolveSpiralTodayKey(api);
    const needBaseline = !this.dataModel.state.spiralSync.baselineInitialized;
    let snap = null;
    if (typeof api.snapshot === "function") {
      try {
        snap = await api.snapshot();
      } catch {
        snap = null;
      }
    }
    const mainlineLabels = collectMainlineLabelsFromSnapshot(snap);
    this.dataModel.state.spiralSync.ticketBucketMinutes = this.dataModel.state.ticketProgressMinutes;
    const delta = computeSpiralSyncDelta({
      mode,
      state,
      dayCutoffHour,
      workMinutes: this.dataModel.settings.workMinutes,
      syncState: this.dataModel.state.spiralSync,
      initializeBaselineOnly: needBaseline,
      todayKey,
      mainlineLabels,
      mainlineBonusEnabled: this.dataModel.settings.spiralMainlineBonus
    });
    this.dataModel.state.spiralSync = delta.nextSyncState;
    this.dataModel.state.ticketProgressMinutes = delta.nextSyncState.ticketBucketMinutes;
    const rankBefore = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
    let totalAddedCoins = delta.coinsDelta;
    let totalAddedTickets = delta.ticketsDelta;
    const clearReward = checkMainlineClearReward({
      todayKey,
      mainSummary: snap?.main,
      syncState: this.dataModel.state.spiralSync,
      enabled: !needBaseline && this.dataModel.settings.spiralMainlineBonus
    });
    if (clearReward.awarded) {
      this.dataModel.state.spiralSync = clearReward.nextSyncState;
      totalAddedCoins += clearReward.coinsDelta;
      totalAddedTickets += clearReward.ticketsDelta;
      recordFocusSession(this.dataModel, {
        minutes: 0,
        coinsOverride: clearReward.coinsDelta,
        completedSession: false,
        label: "[#A] Mainline Daily Clear",
        source: mode,
        isMainline: true,
        bonusCoins: clearReward.coinsDelta
      });
    }
    for (const item of delta.focusItems) {
      recordFocusSession(this.dataModel, {
        ts: item.ts,
        minutes: item.minutes,
        coinsOverride: item.coins,
        completedSession: item.completed,
        label: item.label,
        source: mode,
        isMainline: item.isMainline,
        bonusCoins: item.bonusCoins
      });
    }
    if (totalAddedCoins > 0 || totalAddedTickets > 0 || delta.sessionsDelta > 0) {
      this.dataModel.state.coins += totalAddedCoins;
      this.dataModel.state.totalFocusCoins += totalAddedCoins;
      this.dataModel.state.totalFocusMinutes += delta.focusMinutesDelta;
      this.dataModel.state.tickets += totalAddedTickets;
      this.dataModel.state.completedSessions += delta.sessionsDelta;
      const dailyBonus = !needBaseline && delta.ticketsDelta > 0 ? claimDailyFirstTicketBonus(this.dataModel, getLogicalDayKey(Date.now(), dayCutoffHour)) : 0;
      const syncedTicketsWithDaily = delta.ticketsDelta + dailyBonus;
      const rankAfter = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
      if (opts.fromPomodoroCompletion) {
        const delayMs = api.isPomodoroModalOpen?.() ? 900 : 350;
        window.setTimeout(() => {
          this.playFocusOrRankCue(rankBefore, rankAfter, true);
        }, delayMs);
      } else {
        this.playFocusOrRankCue(rankBefore, rankAfter, false);
      }
      if (opts.fromPomodoroCompletion && delta.sessionsDelta > 0 && this.dataModel.settings.spiralAutoBreak) {
        this.startLocalBreak();
      }
      await this.saveAndRefresh();
      if (clearReward.awarded) {
        new import_obsidian5.Notice(
          tr("mainlineClearNotice", {
            coins: clearReward.coinsDelta,
            tickets: clearReward.ticketsDelta
          }),
          6e3
        );
      } else if (showNotice && delta.coinsDelta > 0) {
        const msg = delta.bonusCoinsDelta > 0 ? tr("syncedBonusNotice", { coins: delta.coinsDelta, bonus: delta.bonusCoinsDelta }) : dailyBonus > 0 ? tr("syncedDailyTicketsNotice", { coins: delta.coinsDelta, tickets: syncedTicketsWithDaily }) : syncedTicketsWithDaily > 0 ? tr("syncedTicketsNotice", { coins: delta.coinsDelta, tickets: syncedTicketsWithDaily }) : tr("syncedNotice", { coins: delta.coinsDelta });
        new import_obsidian5.Notice(msg, 4500);
      }
      return totalAddedCoins;
    }
    if (delta.didInitializeBaseline) {
      await this.saveAndRefresh();
    } else if (showNotice) {
      new import_obsidian5.Notice(tr("nothingNewToSync"));
    }
    return 0;
  }
  async importSpiralToday() {
    if (this.dataModel.settings.dataSource === "standalone") return 0;
    const api = getNautilusSpiralApi(this.app);
    if (!api) return 0;
    const todayKey = resolveSpiralTodayKey(api);
    if (!todayKey) return 0;
    let snap = null;
    if (typeof api.snapshot === "function") {
      try {
        snap = await api.snapshot();
      } catch {
        snap = null;
      }
    }
    this.dataModel.state.spiralSync.ticketBucketMinutes = this.dataModel.state.ticketProgressMinutes;
    const dayCutoffHour = resolveSpiralDayCutoff(api);
    const delta = importTodayFocus({
      mode: this.dataModel.settings.dataSource,
      state: api.getState?.(),
      dayCutoffHour,
      workMinutes: this.dataModel.settings.workMinutes,
      syncState: this.dataModel.state.spiralSync,
      todayKey,
      mainlineLabels: collectMainlineLabelsFromSnapshot(snap),
      mainlineBonusEnabled: this.dataModel.settings.spiralMainlineBonus
    });
    this.dataModel.state.spiralSync = delta.nextSyncState;
    this.dataModel.state.ticketProgressMinutes = delta.nextSyncState.ticketBucketMinutes;
    if (delta.coinsDelta > 0 || delta.ticketsDelta > 0 || delta.sessionsDelta > 0) {
      const rankBefore = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
      this.dataModel.state.coins += delta.coinsDelta;
      this.dataModel.state.totalFocusCoins += delta.coinsDelta;
      this.dataModel.state.totalFocusMinutes += delta.focusMinutesDelta;
      this.dataModel.state.tickets += delta.ticketsDelta;
      this.dataModel.state.completedSessions += delta.sessionsDelta;
      if (delta.ticketsDelta > 0) {
        claimDailyFirstTicketBonus(this.dataModel, getLogicalDayKey(Date.now(), dayCutoffHour));
      }
      for (const item of delta.focusItems) {
        recordFocusSession(this.dataModel, {
          ts: item.ts,
          minutes: item.minutes,
          coinsOverride: item.coins,
          completedSession: item.completed,
          label: item.label,
          source: this.dataModel.settings.dataSource,
          isMainline: item.isMainline,
          bonusCoins: item.bonusCoins
        });
      }
      const rankAfter = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
      this.playFocusOrRankCue(rankBefore, rankAfter, true);
      await this.saveAndRefresh();
      new import_obsidian5.Notice(tr("importedTodayNotice", { coins: delta.coinsDelta }));
    } else {
      await this.saveAndRefresh();
      new import_obsidian5.Notice(tr("nothingNewToSync"));
    }
    return delta.coinsDelta;
  }
  async resetSaveData() {
    const keepSettings = { ...this.dataModel.settings };
    this.dataModel = createDefaultData();
    this.dataModel.settings = keepSettings;
    if (this.dataModel.settings.dataSource !== "standalone") {
      await this.syncSpiralNow(false);
    }
    await this.saveAndRefresh();
  }
  startLocalBreak() {
    this.timer.reset(Date.now());
    if (this.timer.getSnapshot(Date.now()).phase !== "break") {
      this.timer.switchPhase(Date.now());
    }
    this.timer.toggleStartPause(Date.now());
    new import_obsidian5.Notice(tr("spiralAutoBreakNotice", { mins: this.dataModel.settings.breakMinutes }), 5e3);
  }
  cancelLocalBreakIfActive() {
    const snap = this.timer.getSnapshot(Date.now());
    if (snap.phase === "break" || snap.status !== "idle") {
      this.timer.reset(Date.now());
      if (this.timer.getSnapshot(Date.now()).phase !== "work") {
        this.timer.switchPhase(Date.now());
      }
    }
  }
  playFocusOrRankCue(rankBefore, rankAfter, playCoinWhenSameRank) {
    const soundOpts = this.getSoundOptions();
    if (rankAfter.tierIndex > rankBefore.tierIndex) {
      playTierUpSound(soundOpts);
    } else if (rankAfter.tierIndex === rankBefore.tierIndex && rankAfter.star > rankBefore.star) {
      playStarUpSound(soundOpts);
    } else if (playCoinWhenSameRank) {
      playCoinSound(soundOpts);
    }
  }
  onTick() {
    const nowMs = Date.now();
    const soundOpts = this.getSoundOptions();
    if (!this.isSpiralLinked()) {
      this.wasSpiralActive = false;
      const done = this.timer.tick(nowMs);
      if (done) {
        this.statusBar?.triggerCompletePulse();
        this.floatingPill?.triggerCompletePulse();
        if (done.completedPhase === "work") {
          const rankBefore = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
          const ticketsBefore = this.dataModel.state.tickets;
          const hadDailyBefore = this.dataModel.state.lastDailyTicketDay;
          const dayKey = getLogicalDayKey(nowMs, this.getDayCutoffHour());
          const gained = awardFocus(this.dataModel, {
            minutes: done.elapsedMinutes,
            completedSession: true,
            dayKey,
            ts: nowMs
          });
          const rankAfter = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
          const ticketsGained = this.dataModel.state.tickets - ticketsBefore;
          const gotDailyBonus = hadDailyBefore !== dayKey && this.dataModel.state.lastDailyTicketDay === dayKey;
          playCompleteSound(soundOpts);
          if (rankAfter.tierIndex > rankBefore.tierIndex) {
            window.setTimeout(() => playTierUpSound(soundOpts), 360);
          } else if (rankAfter.tierIndex === rankBefore.tierIndex && rankAfter.star > rankBefore.star) {
            window.setTimeout(() => playStarUpSound(soundOpts), 360);
          } else {
            window.setTimeout(() => playCoinSound(soundOpts), 360);
          }
          const msg = gotDailyBonus && ticketsGained > 0 ? tr("pomoWorkDoneDailyNotice", { coins: gained, tickets: ticketsGained }) : ticketsGained > 0 ? tr("pomoWorkDoneTicketsNotice", { coins: gained, tickets: ticketsGained }) : tr("pomoWorkDoneNotice", { coins: gained });
          new import_obsidian5.Notice(msg, 6e3);
          sendDesktopNotification(this.dataModel.settings.desktopNotifications, tr("pluginName"), msg);
          if (this.dataModel.settings.writeToDailyNote) {
            const startMs = nowMs - done.elapsedMinutes * 6e4;
            const line = formatDailyNoteFocusLine(
              startMs,
              nowMs,
              done.elapsedMinutes,
              this.dataModel.state.currentTaskLabel
            );
            void appendFocusToDailyNote(this.app, line, nowMs).then((ok) => {
              if (!ok) new import_obsidian5.Notice(tr("dailyNoteMissingNotice"));
            });
          }
          void this.saveAndRefresh();
          return;
        } else {
          playCompleteSound(soundOpts);
          const msg = tr("pomoBreakDoneNotice");
          new import_obsidian5.Notice(msg, 5e3);
          sendDesktopNotification(this.dataModel.settings.desktopNotifications, tr("pluginName"), msg);
        }
      }
    } else {
      const api = getNautilusSpiralApi(this.app);
      const active = Boolean(api?.getPomodoroSummary?.(nowMs));
      if (this.wasSpiralActive && !active) {
        this.statusBar?.triggerCompletePulse();
        this.floatingPill?.triggerCompletePulse();
        void this.syncSpiralNow(true, { fromPomodoroCompletion: true });
      }
      this.wasSpiralActive = active;
      if (!active) {
        const localSnap = this.timer.getSnapshot(nowMs);
        if (localSnap.phase === "break" && localSnap.status === "running") {
          const breakDone = this.timer.tick(nowMs);
          if (breakDone) {
            playCompleteSound(soundOpts);
            this.statusBar?.triggerCompletePulse();
            this.floatingPill?.triggerCompletePulse();
            const msg = tr("pomoBreakDoneNotice");
            new import_obsidian5.Notice(msg, 5e3);
            sendDesktopNotification(this.dataModel.settings.desktopNotifications, tr("pluginName"), msg);
          }
        }
      }
    }
    this.refreshStatusBar();
  }
  refreshStatusBar() {
    const snap = this.getTimerSnapshot();
    if (this.statusBar) {
      this.statusBar.update(this.dataModel, {
        phase: snap.phase,
        status: snap.status,
        remainingMs: snap.remainingMs,
        progress: snap.progress,
        isSpiralLinked: this.isSpiralLinked()
      });
    }
    if (this.floatingPill) {
      this.floatingPill.update(this.dataModel, {
        phase: snap.phase,
        status: snap.status,
        remainingMs: snap.remainingMs,
        progress: snap.progress,
        taskLabel: this.getActiveTaskLabel()
      });
    }
  }
  refreshAllUi() {
    this.refreshStatusBar();
    this.activeModal?.refreshView();
  }
};
function resolveSpiralIdleMinutes(api, fallback) {
  try {
    const pomo = api.getState?.()?.pomodoro;
    if (pomo && typeof pomo === "object") {
      if (pomo.preset === "15") return 15;
      if (pomo.preset === "custom") {
        const cm = Number(pomo.customMinutes);
        if (Number.isFinite(cm) && cm >= 1) return Math.min(240, Math.round(cm));
      }
      if (pomo.preset === "25") return 25;
    }
  } catch {
  }
  return fallback;
}
function resolveSpiralDayCutoff(api) {
  try {
    if (typeof api.dayCutoff === "function") {
      const c = Number(api.dayCutoff());
      if (Number.isFinite(c)) return c;
    }
    const cfgCutoff = Number(api.getConfig?.()?.dayCutoff);
    if (Number.isFinite(cfgCutoff)) return cfgCutoff;
  } catch {
  }
  return 0;
}
function resolveSpiralTodayKey(api) {
  try {
    const fmt = api.getConfig?.()?.format || "YYYY-MM-DD";
    const t = api.today?.();
    if (typeof t === "string") return t;
    if (t && typeof t.format === "function") return t.format(fmt);
  } catch {
  }
  const d = /* @__PURE__ */ new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
var NautilusPomoSettingTab = class extends import_obsidian5.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.confirmReset = false;
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    this.confirmReset = false;
    const data = this.plugin.getData();
    new import_obsidian5.Setting(containerEl).setName(tr("settingDataSource")).setDesc(tr("settingDataSourceDesc")).addDropdown(
      (dd) => dd.addOption("standalone", tr("optStandalone")).addOption("spiral-pomodoro", tr("optSpiralPomo")).addOption("spiral-all", tr("optSpiralAll")).setValue(data.settings.dataSource).onChange(async (val) => {
        const prev = data.settings.dataSource;
        const next = val;
        data.settings.dataSource = next;
        if (prev === "spiral-pomodoro" && next === "spiral-all" && data.state.spiralSync.baselineInitialized) {
          const api = getNautilusSpiralApi(this.app);
          if (api) {
            data.state.spiralSync = syncWorkLogBaseline(
              api.getState?.(),
              resolveSpiralDayCutoff(api),
              data.state.spiralSync
            );
          }
        }
        await this.plugin.saveAndRefresh();
        if (next !== "standalone") {
          await this.plugin.syncSpiralNow(false);
        }
        this.display();
      })
    );
    if (data.settings.dataSource !== "standalone") {
      if (this.plugin.isSpiralLinked()) {
        new import_obsidian5.Setting(containerEl).setName(tr("settingImportToday")).setDesc(tr("settingImportTodayDesc")).addButton(
          (btn) => btn.setButtonText(tr("btnImportToday")).onClick(async () => {
            await this.plugin.importSpiralToday();
          })
        );
      }
      new import_obsidian5.Setting(containerEl).setName(tr("settingSpiralMainlineBonus")).setDesc(tr("settingSpiralMainlineBonusDesc")).addToggle(
        (tog) => tog.setValue(data.settings.spiralMainlineBonus).onChange(async (val) => {
          data.settings.spiralMainlineBonus = val;
          await this.plugin.saveAndRefresh();
        })
      );
      new import_obsidian5.Setting(containerEl).setName(tr("settingSpiralAutoBreak")).setDesc(tr("settingSpiralAutoBreakDesc")).addToggle(
        (tog) => tog.setValue(data.settings.spiralAutoBreak).onChange(async (val) => {
          data.settings.spiralAutoBreak = val;
          await this.plugin.saveAndRefresh();
        })
      );
    }
    new import_obsidian5.Setting(containerEl).setName(tr("settingGameMode")).setDesc(tr("settingGameModeDesc")).addDropdown(
      (dd) => dd.addOption("balanced", tr("optBalanced")).addOption("classic", tr("optClassic")).setValue(data.settings.gameMode).onChange(async (val) => {
        data.settings.gameMode = val;
        await this.plugin.saveAndRefresh();
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingRankTheme")).setDesc(tr("settingRankThemeDesc")).addDropdown(
      (dd) => dd.addOption("classic", tr("optThemeClassic")).addOption("minimalist", tr("optThemeMinimalist")).setValue(data.settings.rankTheme).onChange(async (val) => {
        data.settings.rankTheme = val;
        await this.plugin.saveAndRefresh();
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingWorkMin")).addText(
      (txt) => txt.setValue(String(data.settings.workMinutes)).onChange(async (val) => {
        const trimmed = val.trim();
        if (!/^\d+$/.test(trimmed)) return;
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 1) return;
        const n = Math.min(240, Math.round(parsed));
        await this.plugin.updateDurations(n, data.settings.breakMinutes);
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingBreakMin")).addText(
      (txt) => txt.setValue(String(data.settings.breakMinutes)).onChange(async (val) => {
        const trimmed = val.trim();
        if (!/^\d+$/.test(trimmed)) return;
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 1) return;
        const n = Math.min(120, Math.round(parsed));
        await this.plugin.updateDurations(data.settings.workMinutes, n);
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingSound")).setDesc(tr("settingSoundDesc")).addToggle(
      (tog) => tog.setValue(data.settings.soundEnabled).onChange(async (val) => {
        data.settings.soundEnabled = val;
        await this.plugin.saveAndRefresh();
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingSoundVolume")).setDesc(tr("settingSoundVolumeDesc")).addSlider(
      (sl) => sl.setLimits(0, 100, 5).setValue(data.settings.soundVolume).onChange(async (val) => {
        data.settings.soundVolume = val;
        await this.plugin.saveAndRefresh();
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingSoundProfile")).setDesc(tr("settingSoundProfileDesc")).addDropdown(
      (dd) => dd.addOption("soft", tr("optProfileSoft")).addOption("arcade", tr("optProfileArcade")).setValue(data.settings.soundProfile).onChange(async (val) => {
        data.settings.soundProfile = val;
        await this.plugin.saveAndRefresh();
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingCustomSoundFolder")).setDesc(tr("settingCustomSoundFolderDesc")).addText(
      (txt) => txt.setPlaceholder("Assets/PomoSounds").setValue(data.settings.customSoundFolder).onChange(async (val) => {
        data.settings.customSoundFolder = val.trim().replace(/\/+$/, "");
        configureCustomSoundFolder(this.app, data.settings.customSoundFolder);
        await this.plugin.saveAndRefresh();
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingDesktopNotify")).setDesc(tr("settingDesktopNotifyDesc")).addToggle(
      (tog) => tog.setValue(data.settings.desktopNotifications).onChange(async (val) => {
        data.settings.desktopNotifications = val;
        if (val) requestDesktopNotificationPermissionIfNeeded(true);
        await this.plugin.saveAndRefresh();
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingShowRank")).setDesc(tr("settingShowRankDesc")).addToggle(
      (tog) => tog.setValue(data.settings.showRankInStatusBar).onChange(async (val) => {
        data.settings.showRankInStatusBar = val;
        await this.plugin.saveAndRefresh();
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingFloatingWidget")).setDesc(tr("settingFloatingWidgetDesc")).addToggle(
      (tog) => tog.setValue(data.settings.floatingWidget).onChange(async (val) => {
        data.settings.floatingWidget = val;
        this.plugin.syncFloatingPill();
        await this.plugin.saveAndRefresh();
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingWriteDailyNote")).setDesc(tr("settingWriteDailyNoteDesc")).addToggle(
      (tog) => tog.setValue(data.settings.writeToDailyNote).onChange(async (val) => {
        data.settings.writeToDailyNote = val;
        await this.plugin.saveAndRefresh();
      })
    );
    new import_obsidian5.Setting(containerEl).setName(tr("settingResetData")).setDesc(tr("settingResetDataDesc")).addButton((btn) => {
      btn.setWarning().setButtonText(tr("btnResetData")).onClick(async () => {
        if (!this.confirmReset) {
          this.confirmReset = true;
          btn.setButtonText(tr("btnResetConfirm"));
          return;
        }
        this.confirmReset = false;
        await this.plugin.resetSaveData();
        new import_obsidian5.Notice(tr("resetDoneNotice"));
        this.display();
      });
    });
  }
};
