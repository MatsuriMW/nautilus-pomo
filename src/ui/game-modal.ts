import { Modal, Notice, type App } from "obsidian";
import { canRollDice, computeRollStats, getMaxBet, prestigeForCrown, rollDice } from "../engine/game.ts";
import { formatRankLabel, getRankLadder, resolveRank } from "../engine/ranks.ts";
import { formatCountdown, type TimerSnapshot } from "../engine/timer.ts";
import { isZhLocale, tr } from "../i18n.ts";
import type { PomoGameData } from "../types.ts";
import { playDiceOutcomeSound, playPrestigeSound, playRollTickSound } from "./sound.ts";
import { renderLeverageTrendSvg } from "./trend-chart.ts";

export interface GameModalHost {
  getData(): PomoGameData;
  saveAndRefresh(): Promise<void>;
  getTimerSnapshot(): TimerSnapshot;
  getActiveTaskLabel(): string;
  isSpiralLinked(): boolean;
  isSpiralModeSelected(): boolean;
  syncSpiralNow(showNotice?: boolean): Promise<number>;
  updateDurations(workMinutes: number, breakMinutes: number): Promise<void>;
  toggleTimer(): void;
  toggleFloatingWidget(): Promise<void>;
}

export class PomoGameModal extends Modal {
  private host: GameModalHost;
  private viewMode: "main" | "log" = "main";
  private logTab: "rolls" | "focus" = "rolls";
  private lastBanner: { ok: boolean; text: string } | null = null;
  private rolling = false;
  private rollAnimInterval: number | null = null;
  private modalTickInterval: number | null = null;
  private countdownEl: HTMLElement | null = null;

  constructor(app: App, host: GameModalHost) {
    super(app);
    this.host = host;
  }

  onOpen(): void {
    this.modalEl.addClass("np-game-modal");
    this.render();
    this.modalTickInterval = window.setInterval(() => {
      if (this.countdownEl) {
        const snap = this.host.getTimerSnapshot();
        this.countdownEl.setText(`${snap.phase === "work" ? tr("phaseWork") : tr("phaseBreak")} · ${formatCountdown(snap.remainingMs)}`);
      }
    }, 500);
  }

  onClose(): void {
    if (this.rollAnimInterval !== null) {
      window.clearInterval(this.rollAnimInterval);
      this.rollAnimInterval = null;
    }
    if (this.modalTickInterval !== null) {
      window.clearInterval(this.modalTickInterval);
      this.modalTickInterval = null;
    }
    this.countdownEl = null;
    this.contentEl.empty();
  }

  refreshView(): void {
    if (this.rolling) return;
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.countdownEl = null;

    if (this.viewMode === "log") {
      this.renderLogView(contentEl);
    } else {
      this.renderMainView(contentEl);
    }
  }

  private renderMainView(root: HTMLElement): void {
    const data = this.host.getData();
    const useZh = isZhLocale();
    const rank = resolveRank(data.state.coins, data.settings.rankTheme);

    // Header bar
    const header = root.createDiv({ cls: "np-modal-header" });
    header.createEl("h3", { text: `🍅 ${tr("pluginName")}`, cls: "np-modal-title" });

    const headerActions = header.createDiv({ cls: "np-header-actions" });
    const pinBtn = headerActions.createEl("button", {
      cls: `np-pin-btn ${data.settings.floatingWidget ? "is-pinned" : ""}`,
      text: "📌",
    });
    pinBtn.setAttribute("title", tr("pinFloatingTooltip"));
    pinBtn.setAttribute("aria-label", tr("pinFloatingTooltip"));
    pinBtn.addEventListener("click", async () => {
      await this.host.toggleFloatingWidget();
      this.render();
    });

    const snap = this.host.getTimerSnapshot();
    const timerBtn = headerActions.createEl("button", {
      cls: `np-timer-pill ${snap.status === "running" ? "is-running" : ""}`,
    });
    this.countdownEl = timerBtn;
    timerBtn.setText(`${snap.phase === "work" ? tr("phaseWork") : tr("phaseBreak")} · ${formatCountdown(snap.remainingMs)}`);
    timerBtn.addEventListener("click", () => {
      this.host.toggleTimer();
      window.setTimeout(() => this.render(), 60);
    });

    if (this.lastBanner) {
      root.createDiv({
        cls: `np-banner ${this.lastBanner.ok ? "is-win" : "is-loss"}`,
        text: this.lastBanner.text,
      });
    }

    // Card 1: Durations / Spiral link + Task binding
    const durCard = root.createDiv({ cls: "np-card" });
    if (this.host.isSpiralLinked()) {
      const linkRow = durCard.createDiv({ cls: "np-spiral-row" });
      linkRow.createSpan({ cls: "np-spiral-badge", text: `🌀 ${tr("linkedSpiral")}` });
      const syncBtn = linkRow.createEl("button", { cls: "np-btn np-btn-ghost", text: tr("syncNow") });
      syncBtn.addEventListener("click", async () => {
        await this.host.syncSpiralNow(true);
        this.render();
      });
      const activeLabel = this.host.getActiveTaskLabel();
      if (activeLabel) {
        durCard.createDiv({
          cls: "np-spiral-task",
          text: `${tr("activeTaskPrefix")} ${activeLabel}`,
        });
      }
    } else {
      if (this.host.isSpiralModeSelected()) {
        durCard.createDiv({ cls: "np-fallback-note", text: tr("spiralMissingFallback") });
      }
      durCard.createDiv({ cls: "np-card-title", text: "⏳ " + (useZh ? "番茄时长与任务" : "Durations & Task") });
      const row = durCard.createDiv({ cls: "np-duration-row" });

      const workGroup = row.createDiv({ cls: "np-input-group" });
      workGroup.createSpan({ text: tr("workMinLabel"), cls: "np-input-label" });
      const workInput = workGroup.createEl("input", {
        type: "number",
        cls: "np-num-input",
        value: String(data.settings.workMinutes),
      });
      workInput.min = "1";
      workInput.max = "240";

      const breakGroup = row.createDiv({ cls: "np-input-group" });
      breakGroup.createSpan({ text: tr("breakMinLabel"), cls: "np-input-label" });
      const breakInput = breakGroup.createEl("input", {
        type: "number",
        cls: "np-num-input",
        value: String(data.settings.breakMinutes),
      });
      breakInput.min = "1";
      breakInput.max = "120";

      const commitDurations = async () => {
        const w = Math.min(240, Math.max(1, Math.round(Number(workInput.value) || data.settings.workMinutes)));
        const b = Math.min(120, Math.max(1, Math.round(Number(breakInput.value) || data.settings.breakMinutes)));
        workInput.value = String(w);
        breakInput.value = String(b);
        await this.host.updateDurations(w, b);
      };
      workInput.addEventListener("change", commitDurations);
      breakInput.addEventListener("change", commitDurations);

      const taskRow = durCard.createDiv({ cls: "np-task-row" });
      const taskInput = taskRow.createEl("input", {
        type: "text",
        cls: "np-task-input",
        placeholder: tr("taskPlaceholder"),
        value: data.state.currentTaskLabel,
      });
      taskInput.maxLength = 120;
      const saveTask = async () => {
        const next = taskInput.value.trim();
        if (next !== data.state.currentTaskLabel) {
          data.state.currentTaskLabel = next;
          await this.host.saveAndRefresh();
        }
      };
      taskInput.addEventListener("change", saveTask);
      taskInput.addEventListener("blur", saveTask);
    }

    // Card 2: Achievements & Prestige
    const achCard = root.createDiv({ cls: "np-card" });
    achCard.createDiv({ cls: "np-card-title", text: `🏆 ${tr("achievements")}` });

    const rankPill = achCard.createDiv({ cls: "np-rank-pill" });
    rankPill.createSpan({
      cls: "np-rank-name",
      text: `${rank.icon} ${tr("currentRank")}: ${formatRankLabel(rank, useZh)}`,
    });
    const starsWrap = rankPill.createSpan({ cls: "np-rank-stars" });
    for (let i = 0; i < rank.starsCount; i++) {
      starsWrap.createSpan({ text: "★", cls: "np-star" });
    }

    const totalRow = achCard.createDiv({ cls: "np-stat-row" });
    totalRow.createSpan({ text: `${tr("totalLabel")} (👑 ×${data.state.crowns}):` });
    totalRow.createSpan({ text: `${data.state.coins} 🪙`, cls: "np-stat-strong" });

    const progRow = achCard.createDiv({ cls: "np-stat-row" });
    if (rank.isMaxRank) {
      progRow.createSpan({ text: tr("maxRankReached") });
      progRow.createSpan({ text: "MAX", cls: "np-stat-strong" });
    } else {
      progRow.createSpan({ text: tr("progressToNext") });
      progRow.createSpan({
        text: `${rank.progressCoins} / ${rank.stepCoins} 🪙`,
        cls: "np-stat-strong",
      });
    }

    const barTrack = achCard.createDiv({ cls: "np-progress-track" });
    const pct = rank.isMaxRank
      ? 100
      : rank.stepCoins > 0
        ? Math.min(100, Math.max(0, (rank.progressCoins / rank.stepCoins) * 100))
        : 0;
    const barFill = barTrack.createDiv({ cls: "np-progress-fill" });
    barFill.style.width = `${pct.toFixed(1)}%`;

    if (rank.isMaxRank) {
      const prestigeRow = achCard.createDiv({ cls: "np-prestige-row" });
      const prestigeBtn = prestigeRow.createEl("button", {
        cls: "np-btn np-btn-prestige",
        text: tr("prestigeBtn"),
      });
      prestigeBtn.addEventListener("click", async () => {
        const res = prestigeForCrown(data);
        if (res.ok) {
          playPrestigeSound(data.settings.soundEnabled);
          this.lastBanner = { ok: true, text: tr("prestigedNotice", { crowns: data.state.crowns }) };
          await this.host.saveAndRefresh();
          this.render();
        }
      });
    } else {
      const ladder = getRankLadder(data.settings.rankTheme);
      const topStep = ladder[ladder.length - 1];
      const topName = useZh ? topStep.zhTierName : topStep.tierName;
      achCard.createDiv({
        cls: "np-prestige-teaser",
        text: tr("prestigeTeaser", { rank: topName }),
      });
    }

    // Card 3: Roll the Dice
    const diceCard = root.createDiv({ cls: "np-card" });
    const diceTop = diceCard.createDiv({ cls: "np-card-head-row" });
    diceTop.createDiv({ cls: "np-card-title", text: `🎲 ${tr("rollTheDice")}` });
    if (data.settings.gameMode === "balanced") {
      diceTop.createSpan({
        cls: `np-ticket-badge ${data.state.tickets > 0 ? "has-tickets" : ""}`,
        text: `🎟️ ${tr("ticketsLeft", { n: data.state.tickets })}`,
      });
    }

    diceCard.createDiv({
      cls: "np-card-sub",
      text: data.settings.gameMode === "balanced" ? tr("diceSubtitleBalanced") : tr("diceSubtitleClassic"),
    });

    const maxBet = getMaxBet(data.state.coins, data.settings.gameMode);
    const check = canRollDice(data);

    const diceControls = diceCard.createDiv({ cls: "np-dice-controls" });
    const betInput = diceControls.createEl("input", {
      type: "number",
      cls: "np-bet-input",
      placeholder: maxBet > 0 ? tr("betPlaceholder", { min: 1, max: maxBet }) : "0",
    });
    betInput.min = "1";
    betInput.max = String(Math.max(1, maxBet));
    if (maxBet > 0) {
      betInput.value = String(Math.min(maxBet, Math.max(1, Math.floor(maxBet * 0.5))));
    }
    betInput.disabled = !check.ok;

    const rollBtn = diceControls.createEl("button", {
      cls: "np-btn np-btn-primary",
      text: tr("rollBtn"),
    });
    rollBtn.disabled = !check.ok;

    const viewMoreBtn = diceControls.createEl("button", {
      cls: "np-btn np-btn-ghost",
      text: tr("viewMore"),
    });
    viewMoreBtn.addEventListener("click", () => {
      this.viewMode = "log";
      this.render();
    });

    if (maxBet > 0) {
      const chipsRow = diceCard.createDiv({ cls: "np-chips-row" });
      const fracs: Array<{ label: string; ratio: number }> = [
        { label: "10%", ratio: 0.1 },
        { label: "25%", ratio: 0.25 },
        { label: "50%", ratio: 0.5 },
        { label: "Max", ratio: 1 },
      ];
      for (const f of fracs) {
        const chip = chipsRow.createEl("button", { cls: "np-chip", text: f.label });
        chip.disabled = !check.ok;
        chip.addEventListener("click", () => {
          const val = f.ratio === 1 ? maxBet : Math.min(maxBet, Math.max(1, Math.floor(maxBet * f.ratio)));
          betInput.value = String(val);
        });
      }
    }

    if (!check.ok) {
      diceCard.createDiv({
        cls: "np-dice-hint",
        text: check.reason === "no_coins" ? tr("noCoinsHint") : tr("noTicketsHint"),
      });
    }

    const netSign = data.state.totalDiceNet >= 0 ? "+" : "";
    diceCard.createDiv({
      cls: "np-focus-vs-dice",
      text: tr("focusVsDice", {
        focus: data.state.totalFocusCoins,
        dice: `${netSign}${data.state.totalDiceNet}`,
      }),
    });

    rollBtn.addEventListener("click", () => {
      if (this.rolling) return;
      const bet = Math.floor(Number(betInput.value));
      if (!Number.isFinite(bet) || bet < 1 || bet > maxBet) {
        new Notice(tr("rollInvalidBet", { max: maxBet }));
        return;
      }

      this.rolling = true;
      rollBtn.disabled = true;
      betInput.disabled = true;
      let step = 0;
      const totalSteps = 6;
      rollBtn.setText(`🎲 ${Math.floor(Math.random() * 8) + 1}`);
      playRollTickSound(data.settings.soundEnabled);

      this.rollAnimInterval = window.setInterval(async () => {
        step += 1;
        if (step < totalSteps) {
          rollBtn.setText(`🎲 ${Math.floor(Math.random() * 8) + 1}`);
          playRollTickSound(data.settings.soundEnabled);
          return;
        }
        if (this.rollAnimInterval !== null) {
          window.clearInterval(this.rollAnimInterval);
          this.rollAnimInterval = null;
        }
        this.rolling = false;

        const res = rollDice(data, bet);
        if (res.ok && res.record) {
          const rec = res.record;
          playDiceOutcomeSound(data.settings.soundEnabled, rec.multiplier);
          const multStr = `${rec.multiplier > 0 ? "+" : ""}${rec.multiplier}`;
          this.lastBanner = rec.appliedDelta >= 0
            ? { ok: true, text: tr("rollWinBanner", { roll: rec.roll, mult: multStr, delta: rec.appliedDelta }) }
            : { ok: false, text: tr("rollLossBanner", { roll: rec.roll, mult: multStr, delta: rec.appliedDelta }) };
          await this.host.saveAndRefresh();
        }
        this.render();
      }, 65);
    });

    // Card 4: Rank Ladder (min -> next range)
    const ladderCard = root.createDiv({ cls: "np-card" });
    ladderCard.createDiv({ cls: "np-card-title", text: `🎖️ ${tr("rankLadder")}` });

    const tableWrap = ladderCard.createDiv({ cls: "np-ladder-scroll" });
    const table = tableWrap.createEl("table", { cls: "np-table" });
    const thead = table.createEl("thead");
    const hrow = thead.createEl("tr");
    hrow.createEl("th", { text: tr("colRank") });
    hrow.createEl("th", { text: tr("colStar") });
    hrow.createEl("th", { text: tr("colCoinsReq") });

    const tbody = table.createEl("tbody");
    const ladder = getRankLadder(data.settings.rankTheme);
    let activeRowEl: HTMLElement | null = null;
    for (const step of ladder) {
      const trEl = tbody.createEl("tr");
      const isCurrent = step.tierIndex === rank.tierIndex && step.star === rank.star;
      if (isCurrent) {
        trEl.addClass("is-current-rank");
        activeRowEl = trEl;
      }
      trEl.createEl("td", { text: `${step.icon} ${useZh ? step.zhTierName : step.tierName}` });
      trEl.createEl("td", { text: step.romanStar || "★" });
      const rangeText = step.nextCoins !== null
        ? `${step.minCoins} → ${step.nextCoins}`
        : `${step.minCoins}+ (👑)`;
      trEl.createEl("td", { text: rangeText, cls: "np-mono" });
    }

    if (activeRowEl) {
      window.requestAnimationFrame(() => {
        activeRowEl?.scrollIntoView({ block: "nearest" });
      });
    }
  }

  private renderLogView(root: HTMLElement): void {
    const data = this.host.getData();

    const header = root.createDiv({ cls: "np-modal-header" });
    header.createEl("h3", { text: `📊 ${tr("rollLogTitle")}`, cls: "np-modal-title" });
    const backBtn = header.createEl("button", { cls: "np-btn np-btn-ghost", text: tr("backBtn") });
    backBtn.addEventListener("click", () => {
      this.viewMode = "main";
      this.render();
    });

    // Tab switcher: Roll Log | Focus Log
    const tabs = root.createDiv({ cls: "np-tabs" });
    const rollsTabBtn = tabs.createEl("button", {
      cls: `np-tab ${this.logTab === "rolls" ? "is-active" : ""}`,
      text: tr("tabRollLog"),
    });
    const focusTabBtn = tabs.createEl("button", {
      cls: `np-tab ${this.logTab === "focus" ? "is-active" : ""}`,
      text: tr("tabFocusLog"),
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
      this.renderRollsTab(root, data);
    } else {
      this.renderFocusTab(root, data);
    }

    const footer = root.createDiv({ cls: "np-modal-footer" });
    const bottomBack = footer.createEl("button", { cls: "np-btn np-btn-primary", text: tr("backBtn") });
    bottomBack.addEventListener("click", () => {
      this.viewMode = "main";
      this.render();
    });
  }

  private renderRollsTab(root: HTMLElement, data: PomoGameData): void {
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
    const streakText = stats.currentStreak.type === "win"
      ? `🔥 W${stats.currentStreak.count}`
      : stats.currentStreak.type === "loss"
        ? `❄️ L${stats.currentStreak.count}`
        : "—";
    c4.createDiv({ cls: "np-stat-cell-val", text: streakText });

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
          cls: rec.appliedDelta >= 0 ? "np-pos" : "np-neg",
        });
      }
    }
  }

  private renderFocusTab(root: HTMLElement, data: PomoGameData): void {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();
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
      text: tr("todayFocusSummary", { mins: todayMins, coins: todayCoins, sessions: todaySessions }),
    });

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
      for (const rec of data.state.focusHistory) {
        const row = tbody.createEl("tr");
        row.createEl("td", { text: formatShortDate(rec.ts), cls: "np-mono" });
        const label = rec.label || tr("untitledFocus");
        row.createEl("td", { text: label.length > 22 ? `${label.slice(0, 21)}…` : label });
        row.createEl("td", { text: `${rec.minutes}m` });
        row.createEl("td", { text: `+${rec.coins}`, cls: "np-pos" });
      }
    }
  }
}

function formatShortDate(ts: number): string {
  const d = new Date(ts);
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yy}/${mm}/${dd} ${hh}:${mi}`;
}
