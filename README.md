> **Nautilus Pomo is a companion plugin for [Nautilus Spiral](https://github.com/MatsuriMW/nautilus-spiral) (and also works standalone out of the box). Feedback and contributions are very welcome — feel free to open an [Issue](https://github.com/MatsuriMW/nautilus-pomo/issues) or [PR](https://github.com/MatsuriMW/nautilus-pomo/pulls), share feedback in the [Community](#community), or email me at [matsuriismywaifu@gmail.com](mailto:matsuriismywaifu@gmail.com).**

<div align="center">

<img src="assets/hero-banner.en.svg" width="100%" alt="Nautilus Pomo — Pomodoro, 8-tier rank ladder, prestige crowns, and d8 dice arena for Obsidian" />

<br />

**English** · [简体中文](README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-3b82f6.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/MatsuriMW/nautilus-pomo?color=ef5b5b&label=release)](https://github.com/MatsuriMW/nautilus-pomo/releases)

[**Install**](#quick-start-install--use) · [How to Play](#how-to-play) · [Works with Nautilus Spiral](#works-with-nautilus-spiral-and-standalone-mode) · [Controls & Audio](#controls-floating-pill--audio) · [Community](#community) · [X (@Matsurimywaifu)](https://x.com/Matsurimywaifu)

</div>

<p align="center">
  <img src="./assets/console-main.png" width="540" alt="Nautilus Pomo Console tab: radial chrono-dial, rank medallion, coin balance, Up Next task picker, and d8 dice arena">
</p>

Turn your Pomodoro sessions into a light RPG progression loop inside Obsidian: **1 minute of focus earns 1 coin** (and **`1.5×` on `[#A]` mainline tasks** when paired with Nautilus Spiral), focus time fills a unified ticket progress bar for dice rolls, and your coins move you up an **8-tier rank ladder** toward **8,500+ Prestige Crowns 👑**.

The interface switches automatically between English and Chinese based on Obsidian's language setting.

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./assets/console-logs.png" width="420" alt="Activity & Logs tab with roll stats strip, dual-color leverage area chart, and roll/focus history" />
      <br />
      <sub><b>Activity &amp; Logs</b> — roll stats, leverage trend chart, and clickable focus history</sub>
    </td>
    <td align="center" width="50%">
      <img src="./assets/console-ladder.png" width="420" alt="Rank Ladder tab showing all 8 color-coded tiers and star thresholds up to 8,500+ coins" />
      <br />
      <sub><b>8-Tier Rank Ladder</b> — star milestones up to 8,500+ coins &amp; Prestige Crown reset</sub>
    </td>
  </tr>
</table>

## Contents

- [How to Play](#how-to-play)
- [Works with Nautilus Spiral (and Standalone Mode)](#works-with-nautilus-spiral-and-standalone-mode)
- [Controls, Floating Pill & Audio](#controls-floating-pill--audio)
- [Quick Start: Install & Use](#quick-start-install--use)
- [Community](#community)
- [Feedback & Development](#feedback--development)

---

## How to Play

The entire game runs on one simple loop: **Focus → Earn Coins & Tickets → Roll the d8 → Climb Ranks → Prestige for Crowns**.

### 1. Earn Coins & Dice Tickets
- **Coins (`1 min = 1 coin`)**: Every minute of focused work awards `1` gold coin (your rank is determined directly by your current coin balance).
  - In Nautilus Spiral mode, working on `[#A]` mainline tasks awards **`1.5×` coins**.
- **Unified Ticket Progress Bucket (`25m = 1 ticket`)**:
  - The ticket cycle is `min(default work minutes, 25)` (default **25 minutes**).
  - Every completed Pomodoro grants **at least 1 ticket**, and longer sessions bank leftover minutes cleanly (e.g., completing a `45m` session gives **+1 ticket** and banks **`20/25m`** toward the next ticket).
  - Partial/interrupted sessions (`≥ 1m`), standalone phase switches/resets, and Spiral `DOING` workLog minutes all feed into the **same progress bucket**, so incomplete rounds are never wasted.
- **Daily First-Ticket Bonus (`+1 ticket/day`)**: The first time you earn a focus ticket each day, Nautilus Pomo awards **+1 bonus ticket** — meaning your first session of the day immediately grants **2 tickets**.
- **Daily `[#A]` Mainline Clear Chest**: When synced with Nautilus Spiral, checking off all `[#A]` mainline tasks for the day awards **`+30 coins` and `+1 ticket`** once per day.

### 2. Roll the d8 Dice
Spend a ticket (or roll freely in Classic mode) on an 8-sided dice with symmetric risk/reward:

| d8 Roll | `1` | `2` | `3` | `4` | `5` | `6` | `7` | `8` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Multiplier** | **`-4x`** | **`-2x`** | **`-1x`** | **`-0.5x`** | **`+0.5x`** | **`+1x`** | **`+2x`** | **`+4x`** |

- **Zero-debt floor**: Coins never drop below `0`, even on a `-4x` roll. Fractional gains/losses truncate toward zero, except `bet = 1` on `±0.5x` guarantees `±1`.
- **Two Rule Modes** (switchable anytime in Settings):
  - **Balanced Mode (Default)**: Costs `1 ticket` per roll and caps the maximum bet at **`25%` of your current coins**, with quick `10%`, `25%`, `50%`, and `Max` chips. Designed to keep the thrill without tilting away days of focus.
  - **Classic Mode (Optional)**: Unlimited rolls and up to **`100%` all-in** per roll.

### 3. Climb the 8-Tier Ladder & Prestige 👑
Choose between **Classic Ladder** or **Minimalist Focus** names in Settings. Both share the exact same coin milestones (`5 stars` per tier for Tiers 1–7):

| Tier | Classic Name | Minimalist Name | Coin Range |
| :---: | --- | --- | --- |
| 1 | Herald `I–V` | Spark `I–V` | `0 → 500` |
| 2 | Guardian `I–V` | Ember `I–V` | `500 → 1,250` |
| 3 | Crusader `I–V` | Flame `I–V` | `1,250 → 2,250` |
| 4 | Archon `I–V` | Pulse `I–V` | `2,250 → 3,500` |
| 5 | Legend `I–V` | Flow `I–V` | `3,500 → 5,000` |
| 6 | Ancient `I–V` | Forge `I–V` | `5,000 → 6,750` |
| 7 | Divine `I–V` | Beacon `I–V` | `6,750 → 8,500` |
| 8 | **Immortal 👑** | **Zenith 👑** | **`8,500+`** |

- Reaching **`8,500+` coins** unlocks **Prestige for a Crown 👑**: resets your current coins back to `0` and permanently adds `+1 Crown` to your rank medallion and status bar while you climb again.

---

## Works with Nautilus Spiral (and Standalone Mode)

On first launch, Nautilus Pomo automatically checks whether **[Nautilus Spiral](https://github.com/MatsuriMW/nautilus-spiral)** is enabled:
- **If Nautilus Spiral is installed**: Nautilus Pomo defaults to **Spiral · All Focus (`spiral-all`)** and delegates Pomodoro start/stop straight to Nautilus Spiral while keeping its read-only progression sync active.
- **If Nautilus Spiral is NOT installed**: Nautilus Pomo runs in **Standalone mode** with its built-in wall-clock Pomodoro timer, and **writes completed focus sessions back to today's Daily Note by default** (`- 🍅 HH:MM–HH:MM Task Xm`) — a format Nautilus Spiral parses cleanly as a scheduled event if you install it later.

### Three Data Sources (Settings → Focus data source)

| Mode | Timer Source | What Earns Coins & Tickets | Daily Note Write-Back |
| --- | --- | --- | --- |
| **Nautilus Spiral · All Focus** | Nautilus Spiral Pomodoro | Completed & interrupted Spiral Pomodoros + manual `DOING` workLog (deduplicated; ignores `🤖` AI sessions) | Handled natively by Nautilus Spiral (`- ⏱ HH:MM–HH:MM · total Xm` under bound tasks) |
| **Nautilus Spiral · Pomodoro** | Nautilus Spiral Pomodoro | Completed & interrupted Spiral Pomodoros only | Same as above |
| **Standalone** | Built-in timer | Built-in work sessions & partial focus (`≥ 1m`) | Enabled by default: appends `- 🍅 HH:MM–HH:MM Task Xm` to today's Daily Note |

### Nautilus Spiral Companion Features
- **In-modal Up Next task picker**: When synced and idle, pick a `DOING` or `TODO` task directly under the left chrono-dial and click **Start**. Choosing a `TODO` automatically converts it to `DOING` in your daily note and binds exact case-sensitive `workKey` tracking so `- ⏱` logs back cleanly on completion.
- **`[#A]` Mainline `1.5×` bonus & daily clear chest**: Focus on `[#A]` tasks earns `1.5×` coins, and clearing all `[#A]` tasks for the day grants `+30 coins / +1 ticket`.
- **Auto-break countdown**: Optionally starts a local break timer right after a Spiral Pomodoro finishes without polluting Spiral's `workLog`.
- **Real task names & click-to-jump**: **🍅 Focus Log** preserves real task labels and clicking any Spiral entry jumps straight to today's daily note.
- **Shared logical day boundary**: Syncs `dayCutoff` with Nautilus Spiral so late-night focus stays under the right logical day; **Import today** backfills sessions logged earlier before enabling sync.

---

## Controls, Floating Pill & Audio

- **Status Bar Controls**:
  - **Click timer**: Start / Pause (or start / stop Nautilus Spiral Pomodoro when linked)
  - **Click coin balance or rank crest**: Open the Nautilus Pomo console modal
  - **Right-click** (standalone): Switch Work / Break (`Ctrl+Click` / `Cmd+Click` opens the modal)
  - **Shift + Click** (standalone): Reset timer (logs partial focus `≥ 1m`)
- **Floating Mini Pill (`📌`)**: Pin a compact, draggable frosted-glass pill anywhere over Obsidian panes so your countdown stays visible while writing.
- **Refined Acoustic Engine**:
  - Lowpass-filtered Web Audio synthesizer with **`Soft`** (warm C-major matching Nautilus Spiral) and **`Arcade`** sound profiles plus a `0–100%` master volume slider.
  - Supports **custom Vault sound overrides**: point **Custom sound folder** to a folder with `.wav`/`.mp3`/`.ogg` files named `complete`, `roll-tick`, `coin`, `win`, `big-win`, `loss`, `big-loss`, `star-up`, `tier-up`, `prestige`, `click`, `start`, or `stop`.
- **Desktop Notifications**: Optional OS notifications when focus or break sessions complete.

---

## Quick Start: Install & Use

Works on **both desktop and mobile** (`isDesktopOnly: false`).

- **BRAT**: Install [BRAT](https://github.com/TfTHacker/obsidian42-brat), add beta plugin repository `MatsuriMW/nautilus-pomo`, and enable **Nautilus Pomo** in Community Plugins.
- **Manual Install**: Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/MatsuriMW/nautilus-pomo/releases/latest), place them in `.obsidian/plugins/nautilus-pomo/`, and enable the plugin in Settings.

---

## Community

Two groups — join whichever you like:

- **Discord** (permanent invite; never expires, unlimited uses): https://discord.gg/hVPpAnChv7
- **Xiaohongshu (小红书) group "agent deck 螺旋日程用户群"**: copy the whole block below and open the Xiaohongshu app (the group is in Chinese):

  ```
  0【全部复制—打开🍠APP】 12月17日截止，"agent deck螺旋日程用户群"欢迎有缘人 CZ3798 :/#s🐂🥭😊😘😏🥒🥭🍟🍟😗🐱🍌
  ```

You can also ask or report issues in [GitHub Issues](https://github.com/MatsuriMW/nautilus-pomo/issues).

---

## Feedback & Development

Planned features live on the [Roadmap](https://matsuri.site/portfolio/journal-workflow/#wishlist) — updates are also shared on Twitter/X: [@Matsurimywaifu](https://x.com/Matsurimywaifu).

To build from source:

```bash
npm install
npm run typecheck
npm test
npm run build
```

MIT License.
