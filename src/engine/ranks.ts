import type { RankThemeId } from "../types.ts";

export interface RankStep {
  tierIndex: number;
  tierName: string;
  zhTierName: string;
  icon: string;
  color: string;
  star: number;
  romanStar: string;
  minCoins: number;
  nextCoins: number | null;
  isMaxRank: boolean;
}

export interface ResolvedRank extends RankStep {
  starsCount: number;
  progressCoins: number;
  stepCoins: number;
}

const ROMAN_STARS = ["", "I", "II", "III", "IV", "V"] as const;

const LADDER_THRESHOLDS: ReadonlyArray<{ stars: number; thresholds: number[] }> = [
  { stars: 5, thresholds: [0, 100, 200, 300, 400] },
  { stars: 5, thresholds: [500, 650, 800, 950, 1100] },
  { stars: 5, thresholds: [1250, 1450, 1650, 1850, 2050] },
  { stars: 5, thresholds: [2250, 2500, 2750, 3000, 3250] },
  { stars: 5, thresholds: [3500, 3800, 4100, 4400, 4700] },
  { stars: 5, thresholds: [5000, 5350, 5700, 6050, 6400] },
  { stars: 5, thresholds: [6750, 7100, 7450, 7800, 8150] },
  { stars: 1, thresholds: [8500] },
];

const TIER_COLORS = [
  "#64748b", // Tier 0: slate
  "#b47b44", // Tier 1: bronze
  "#2f9e6f", // Tier 2: emerald
  "#3b82f6", // Tier 3: cobalt
  "#8b5cf6", // Tier 4: violet
  "#d97706", // Tier 5: amber
  "#e11d48", // Tier 6: crimson
  "#ca8a04", // Tier 7: gold
] as const;

const THEME_LABELS: Record<RankThemeId, ReadonlyArray<{ name: string; zhName: string; icon: string }>> = {
  classic: [
    { name: "Herald", zhName: "先锋", icon: "⚔️" },
    { name: "Guardian", zhName: "卫士", icon: "🛡️" },
    { name: "Crusader", zhName: "中军", icon: "🗡️" },
    { name: "Archon", zhName: "统帅", icon: "🎖️" },
    { name: "Legend", zhName: "传奇", icon: "💠" },
    { name: "Ancient", zhName: "万古流芳", icon: "🔮" },
    { name: "Divine", zhName: "超凡入圣", icon: "🌟" },
    { name: "Immortal", zhName: "冠绝一世", icon: "👑" },
  ],
  minimalist: [
    { name: "Spark", zhName: "微光", icon: "✨" },
    { name: "Ember", zhName: "余烬", icon: "🔸" },
    { name: "Flame", zhName: "炽焰", icon: "🔥" },
    { name: "Pulse", zhName: "脉动", icon: "💫" },
    { name: "Flow", zhName: "心流", icon: "🌊" },
    { name: "Forge", zhName: "千锤", icon: "⚒️" },
    { name: "Beacon", zhName: "灯塔", icon: "🗼" },
    { name: "Zenith", zhName: "极境", icon: "👑" },
  ],
};

export const PRESTIGE_COINS = 8500;

export function getRankLadder(theme: RankThemeId = "classic"): RankStep[] {
  const labels = THEME_LABELS[theme] ?? THEME_LABELS.classic;
  const steps: RankStep[] = [];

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
        isMaxRank: tierIdx === LADDER_THRESHOLDS.length - 1,
      });
    }
  }

  for (let i = 0; i < steps.length - 1; i++) {
    steps[i].nextCoins = steps[i + 1].minCoins;
  }

  return steps;
}

export function resolveRank(coins: number, theme: RankThemeId = "classic"): ResolvedRank {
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
    stepCoins,
  };
}

export function formatRankLabel(rank: RankStep, useZh = false): string {
  const base = useZh ? rank.zhTierName : rank.tierName;
  return rank.romanStar ? `${base} ${rank.romanStar}` : base;
}
