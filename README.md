# Nautilus Pomo

Minimalist status-bar Pomodoro timer for Obsidian with a ladder rank, prestige crowns, and an 8-sided dice game. Works standalone out of the box, or syncs read-only with **Nautilus Spiral** (`pomodoroHistory`, `workLog`, `[#A]` mainlines, and `dayCutoff`).

---

## Features

- **Minimalist Status Bar Pill + Optional Floating Mini Pill**: Live SVG progress ring, countdown (`MM:SS`), gold coin balance, and rank crest (`isDesktopOnly: false`). Toggle a draggable frosted-glass floating mini pill (`📌`) so the timer never disappears from view.
  - **Click timer**: Start / Pause (or start/stop Nautilus Spiral Pomodoro when linked)
  - **Click coins/rank**: Open Game Modal directly
  - **Right-click**: Switch Work / Break (`Ctrl/Cmd+Click` opens Game Modal)
  - **Shift + Click**: Reset timer (logs partial focus ≥ 1m)
- **Completion Alerts & Refined Acoustic Engine**:
  - Lowpass-filtered Web Audio cues (`Soft` / `Arcade` profiles, `0–100%` volume slider) for timer start/stop, ascending 12-hop ratchet ticks, metallic coin clinks, warm muted big-loss thud, star-up / tier-up / prestige fanfares, plus optional custom `.wav/.mp3/.ogg` sample folder overrides.
  - Status-bar/pill completion pulse and optional system **Desktop Notifications**.
- **Task Binding, Focus Log & Optional Daily Note Write-Back**: Set a current focus task in Standalone mode, review past sessions in **🍅 Focus Log** (aligned to Spiral's `dayCutoff`), and optionally append `- 🍅 HH:MM–HH:MM · Xm` to today's existing Daily Note.
- **Rank Ladder & Prestige**: Earn **1 coin per minute** of focus. Climb 8 color-coded tiers (`Herald` → `Immortal`, or `Spark` → `Zenith`) with promotion ranges, then **Prestige for a Crown 👑** at `8,500+` coins.
- **8-Sided Dice, Stats Strip & Leverage Trend**:
  - 8-slot odds strip (`1: -4x` … `8: +4x`) with decelerating 12-hop sweep animation (`Enter` to roll), stats strip (`Rolls / Win Rate / Best & Worst / Streak`), and dual-color positive/negative SVG area chart with instant hover tooltips.
  - **Balanced Mode (Default)**: 1 completed focus session = 1 dice ticket; max bet capped at **25%** of coins.
  - **Classic Mode (Optional)**: Unlimited rolls and up to **100% all-in**.
- **Deep Nautilus Spiral Integration (Read-Only)**:
  - **Nautilus Spiral · Pomodoro** & **All Focus**: Zero-double-counting sync ignoring `🤖` AI agent sessions, preserving real task names in Focus Log (click any row to jump to today's journal).
  - **`[#A]` Mainline 1.5× Bonus & Clear Chest**: Earn `1.5×` coins on `[#A]` mainline tasks plus a daily `+30 coins / +1 ticket` chest when all mainlines are completed.
  - **In-Modal Task Picker & Auto-Break**: Pick an Up Next task directly from the modal when idle, automatically enter a local break countdown after Spiral Pomodoros, and avoid audio/modal collisions with Spiral.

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
- **不打扰也不消失**：状态栏极简圆环 + 倒计时 + 矢量硬币，支持一键 `📌` 开启可拖拽毛玻璃悬浮胶囊、系统桌面通知与脉冲高亮。
- **螺旋日程深度联动（只读零侵入）**：支持「仅番茄钟」与「全量专注（自动合并重叠并剔除 🤖 AI 会话）」，新增 **`[#A]` 主线 1.5× 硬币加成与每日通关宝箱**、弹窗内直选螺旋待办开干、螺旋番茄钟结束后自动进入本地休息、Focus Log 保留真实任务名并支持点击跳回今日日记、自动对齐螺旋 `dayCutoff` 日界线。
- **声学精修引擎**：低通滤波去毛刺 + 12 跳逐格升调棘轮停针 + 金属硬币落袋 + 温润低频大失败钝敲 + 升星/升段专属提示音，支持主音量滑块、Soft/Arcade 音色切换，以及 Vault 本地自定义采样文件夹覆盖。
