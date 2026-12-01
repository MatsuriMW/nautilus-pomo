# Nautilus Pomo

Minimalist status-bar Pomodoro timer for Obsidian with a ladder rank, prestige crowns, and an 8-sided dice game. Works standalone out of the box, or syncs read-only with **Nautilus Spiral** (`pomodoroHistory` and `workLog`).

---

## Features

- **Minimalist Status Bar Pill**: Live SVG progress ring, countdown (`MM:SS`), coin balance, and optional rank badge (`isDesktopOnly: false`, works on desktop and mobile).
  - **Left-click**: Start / Pause (or start/stop Nautilus Spiral Pomodoro when linked)
  - **Right-click**: Switch Work / Break
  - **Shift + Left-click**: Reset timer (logs partial focus ≥ 1m)
  - **Cmd/Ctrl + Left-click**: Open Game Modal
- **Rank Ladder & Prestige**: Earn **1 coin per minute** of focus. Climb 8 tiers (`Herald` → `Immortal`, or `Spark` → `Zenith` in Minimalist theme), then **Prestige for a Crown 👑** at `8,500+` coins.
- **8-Sided Dice & Leverage Trend**:
  - Multipliers: `1: -4x`, `2: -2x`, `3: -1x`, `4: -0.5x`, `5: +0.5x`, `6: +1x`, `7: +2x`, `8: +4x`.
  - **Balanced Mode (Default)**: 1 completed focus session = 1 dice ticket; max bet capped at **25%** of your coins to keep productivity ahead of gambling.
  - **Classic Mode (Optional)**: Unlimited rolls and up to **100% all-in**, matching the original PomoGame vibe.
  - Built-in SVG **Leverage Trend** chart + roll history + `Focus +X / Dice ±Y` breakdown.
- **Optional Nautilus Spiral Integration (Read-Only)**:
  - **Standalone (Default)**: Built-in wall-clock Pomodoro timer.
  - **Nautilus Spiral · Pomodoro**: Mirrors Nautilus Spiral's active timer and settles completed/interrupted Pomodoros without running two timers.
  - **Nautilus Spiral · All Focus**: Merges completed Pomodoros and human `DOING` (`workLog`) intervals with zero double-counting, while ignoring `🤖` AI agent sessions.

---

## Install & Development

1. Clone into your workspace and install dev dependencies:
   ```bash
   npm install
   ```
2. Build & test:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
3. To sync directly into a local Obsidian vault, create `.local-sync.json` (gitignored):
   ```json
   {
     "vaultPluginDir": "/path/to/vault/.obsidian/plugins/nautilus-pomo",
     "vaultName": "YourVault"
   }
   ```
   Then run `npm run build:sync`.

---

## 简介（中文）

一款极简的 Obsidian 状态栏番茄钟 + 轻度天梯/掷骰子游戏插件：
- **平时不打扰**：状态栏仅占一个极简圆环 + 倒计时 + 硬币数；点开弹窗查看段位进度、天梯阶梯和纯 SVG 倍率走势图。
- **默认防反噬**：节制模式（Balanced）下每完成 1 轮专注获得 1 张骰子券、单把最高下注 25%；也可在设置中切回可无限梭哈的 Classic 模式。
- **可选联动螺旋日程（Nautilus Spiral）**：支持「仅同步螺旋番茄钟」或「全量专注（Pomodoro + 人类 DOING 工时，自动剔除 🤖 AI 会话并合并重叠区间防重复发币）」。
