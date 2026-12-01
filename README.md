# Nautilus Pomo

Minimalist status-bar Pomodoro timer for Obsidian with a ladder rank, prestige crowns, and an 8-sided dice game. Works standalone out of the box, or syncs read-only with **Nautilus Spiral** (`pomodoroHistory` and `workLog`).

---

## Features

- **Minimalist Status Bar Pill + Optional Floating Mini Pill**: Live SVG progress ring, countdown (`MM:SS`), coin balance, and optional rank badge (`isDesktopOnly: false`, works on desktop and mobile). Toggle a draggable floating mini pill (`📌`) so the timer never disappears from view.
  - **Click timer**: Start / Pause (or start/stop Nautilus Spiral Pomodoro when linked)
  - **Click coins/rank**: Open Game Modal directly
  - **Right-click**: Switch Work / Break (`Ctrl/Cmd+Click` opens Game Modal)
  - **Shift + Click**: Reset timer (logs partial focus ≥ 1m)
- **Completion Alerts**: Subtle Web Audio cues, status-bar/pill completion pulse, and optional system **Desktop Notifications** when leaving the Obsidian window.
- **Task Binding, Focus Log & Optional Daily Note Write-Back**: Set a current focus task in Standalone mode, review past sessions in the **🍅 Focus Log** tab, and optionally append `- 🍅 HH:MM–HH:MM · Xm` to today's existing Daily Note.
- **Rank Ladder & Prestige**: Earn **1 coin per minute** of focus. Climb 8 tiers (`Herald` → `Immortal`, or `Spark` → `Zenith` in Minimalist theme) with clear promotion ranges, then **Prestige for a Crown 👑** at `8,500+` coins.
- **8-Sided Dice, Stats Strip & Leverage Trend**:
  - Multipliers: `1: -4x`, `2: -2x`, `3: -1x`, `4: -0.5x`, `5: +0.5x`, `6: +1x`, `7: +2x`, `8: +4x`.
  - **Balanced Mode (Default)**: 1 completed focus session = 1 dice ticket; max bet capped at **25%** of your coins to keep productivity ahead of gambling.
  - **Classic Mode (Optional)**: Unlimited rolls and up to **100% all-in**, matching the original PomoGame vibe.
  - Roll stats summary (`Rolls / Win Rate / Best & Worst / Streak`), SVG **Leverage Trend** chart, roll history, and `Focus +X / Dice ±Y` breakdown.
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
   Then run `npm run build:sync` (add `--reload` to trigger `obsidian plugin:reload`).

---

## 简介（中文）

一款极简的 Obsidian 状态栏番茄钟 + 轻度天梯/掷骰子游戏插件：
- **不打扰也不消失**：平时只在状态栏占一个极简圆环 + 倒计时 + 硬币数；支持点 `📌` 开启可拖拽悬浮迷你胶囊，并提供桌面系统通知 + 状态栏到点脉冲提醒。
- **任务绑定与专注流水**：独立模式支持填写当前专注任务、查看 **🍅 专注记录**，并可选将完成的专注写回今日已存在的日记；**🎲 掷骰战绩** 提供胜率、连胜、最大盈亏统计与纯 SVG 倍率走势图。
- **默认防反噬**：节制模式（Balanced）下每完成 1 轮专注获得 1 张骰子券、单把最高下注 25%；也可在设置中切回可无限梭哈的 Classic 模式。
- **可选联动螺旋日程（Nautilus Spiral）**：支持「仅同步螺旋番茄钟」或「全量专注（Pomodoro + 人类 DOING 工时，自动剔除 🤖 AI 会话并合并重叠区间防重复发币）」。
