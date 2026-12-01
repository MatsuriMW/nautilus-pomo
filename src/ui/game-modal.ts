import { Modal, Notice, type App } from "obsidian";
import type { SpiralTaskCandidate } from "../bridge/nautilus-spiral.ts";
import { getLogicalTodayStartMs } from "../engine/day-boundary.ts";
import {
  DICE_MULTIPLIERS,
  canRollDice,
  computeRollStats,
  getMaxBet,
  prestigeForCrown,
  rollDice,
} from "../engine/game.ts";
import { formatRankLabel, getRankLadder, resolveRank } from "../engine/ranks.ts";
import { formatCountdown, type TimerSnapshot } from "../engine/timer.ts";
import { isZhLocale, tr } from "../i18n.ts";
import type { PomoGameData } from "../types.ts";
import { attachLucide, createCoinSvg, createCrownSvg, createRankCrestSvg } from "./icons.ts";
import {
  playChipClickSound,
  playDiceOutcomeSound,
  playPrestigeSound,
  playRollTickSound,
  playStarUpSound,
  playTierUpSound,
  type SoundOptions,
} from "./sound.ts";
import { renderLeverageTrendSvg } from "./trend-chart.ts";

export interface GameModalHost {
  getData(): PomoGameData;
  saveAndRefresh(): Promise<void>;
  getTimerSnapshot(): TimerSnapshot;
  getActiveTaskLabel(): string;
  getDayCutoffHour(): number;
  getSoundOptions(): SoundOptions;
  isSpiralLinked(): boolean;
  isSpiralModeSelected(): boolean;
  getSpiralTaskCandidates(): Promise<SpiralTaskCandidate[]>;
  startSpiralWithCandidate(candidate: SpiralTaskCandidate | null): Promise<void>;
  openSpiralTodayJournal(): Promise<void>;
  syncSpiralNow(showNotice?: boolean): Promise<number>;
  updateDurations(workMinutes: number, breakMinutes: number): Promise<void>;
  toggleTimer(): void;
  toggleFloatingWidget(): Promise<void>;
}

export class PomoGameModal extends Modal {
  private host: GameModalHost;
  private viewMode: "main" | "log" = "main";
  private logTab: "rolls" | "focus" = "rolls";
  private ladderExpanded = false;
  private spiralCandidates: SpiralTaskCandidate[] = [];
  private spiralCandidatesLoaded = false;
  private lastBanner: { ok: boolean; text: string } | null = null;
  private lastRollEffect: {
    roll: number;
    appliedDelta: number;
    coinsFrom: number;
    coinsTo: number;
    bigWin: boolean;
    bigLoss: boolean;
  } | null = null;
  private rolling = false;
  private sweepTimeouts: number[] = [];
  private coinAnimRaf: number | null = null;
  private modalTickInterval: number | null = null;
  private countdownEl: HTMLElement | null = null;

  constructor(app: App, host: GameModalHost) {
    super(app);
    this.host = host;
  }

  onOpen(): void {
    this.modalEl.addClass("np-game-modal");
    this.render();
    if (this.host.isSpiralLinked()) {
      void this.loadSpiralCandidates();
    }
    this.modalTickInterval = window.setInterval(() => {
      if (this.countdownEl) {
        const snap = this.host.getTimerSnapshot();
        const labelEl = this.countdownEl.querySelector(".np-timer-pill-text");
        const txt = `${snap.phase === "work" ? tr("phaseWork") : tr("phaseBreak")} · ${formatCountdown(snap.remainingMs)}`;
        if (labelEl) {
          labelEl.textContent = txt;
        } else {
          this.countdownEl.setText(txt);
        }
        this.countdownEl.toggleClass("is-running", snap.status === "running");
      }
    }, 500);
  }

  onClose(): void {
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
    this.countdownEl = null;
    this.contentEl.empty();
  }

  refreshView(): void {
    if (this.rolling) return;
    this.render();
  }

  private async loadSpiralCandidates(): Promise<void> {
    try {
      this.spiralCandidates = await this.host.getSpiralTaskCandidates();
      this.spiralCandidatesLoaded = true;
      if (!this.rolling && this.viewMode === "main") {
        this.render();
      }
    } catch {
      this.spiralCandidatesLoaded = true;
    }
  }

  private clearSweepTimers(): void {
    for (const id of this.sweepTimeouts) {
      window.clearTimeout(id);
    }
    this.sweepTimeouts = [];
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
    const titleWrap = header.createDiv({ cls: "np-modal-title-wrap" });
    attachLucide(titleWrap, "dices", "np-lucide-title");
    titleWrap.createEl("h3", { text: tr("pluginName"), cls: "np-modal-title" });

    const headerActions = header.createDiv({ cls: "np-header-actions" });
    const pinBtn = headerActions.createEl("button", {
      cls: `np-pin-btn ${data.settings.floatingWidget ? "is-pinned" : ""}`,
    });
    attachLucide(pinBtn, "pin", "np-lucide-sm");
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
    attachLucide(timerBtn, snap.status === "running" ? "pause" : "play", "np-lucide-xs");
    timerBtn.createSpan({
      cls: "np-timer-pill-text",
      text: `${snap.phase === "work" ? tr("phaseWork") : tr("phaseBreak")} · ${formatCountdown(snap.remainingMs)}`,
    });
    this.countdownEl = timerBtn;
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

    // Card 1: Durations / Spiral link + Task picker
    const durCard = root.createDiv({ cls: "np-card" });
    if (this.host.isSpiralLinked()) {
      const linkRow = durCard.createDiv({ cls: "np-spiral-row" });
      const badge = linkRow.createSpan({ cls: "np-spiral-badge" });
      attachLucide(badge, "orbit", "np-lucide-sm");
      badge.createSpan({ text: tr("linkedSpiral") });

      const syncBtn = linkRow.createEl("button", { cls: "np-btn np-btn-ghost" });
      attachLucide(syncBtn, "refresh-cw", "np-lucide-xs");
      syncBtn.createSpan({ text: tr("syncNow") });
      syncBtn.addEventListener("click", async () => {
        await this.host.syncSpiralNow(true);
        await this.loadSpiralCandidates();
        this.render();
      });

      const activeLabel = this.host.getActiveTaskLabel();
      if (activeLabel) {
        durCard.createDiv({
          cls: "np-spiral-task",
          text: `${tr("activeTaskPrefix")} ${activeLabel}`,
        });
      } else if (this.spiralCandidatesLoaded && this.spiralCandidates.length > 0 && snap.status !== "running") {
        const pickerRow = durCard.createDiv({ cls: "np-spiral-picker" });
        const selectEl = pickerRow.createEl("select", { cls: "np-spiral-select" });
        selectEl.createEl("option", { value: "-1", text: tr("spiralTaskPickerDefault") });
        this.spiralCandidates.forEach((cand, idx) => {
          const prefix = cand.main ? "[#A] " : cand.isDoing ? "DOING · " : "";
          const label = `${prefix}${cand.label}`;
          selectEl.createEl("option", {
            value: String(idx),
            text: label.length > 36 ? `${label.slice(0, 35)}…` : label,
          });
        });
        const startTaskBtn = pickerRow.createEl("button", {
          cls: "np-btn np-btn-ghost",
          text: tr("spiralTaskStartBtn"),
        });
        startTaskBtn.addEventListener("click", async () => {
          const idx = Number(selectEl.value);
          const chosen = idx >= 0 ? this.spiralCandidates[idx] ?? null : null;
          await this.host.startSpiralWithCandidate(chosen);
          window.setTimeout(() => this.render(), 80);
        });
      }
    } else {
      if (this.host.isSpiralModeSelected()) {
        durCard.createDiv({ cls: "np-fallback-note", text: tr("spiralMissingFallback") });
      }
      const durHead = durCard.createDiv({ cls: "np-card-title-row" });
      attachLucide(durHead, "clock", "np-lucide-sm");
      durHead.createSpan({ text: useZh ? "番茄时长与任务" : "Durations & Task" });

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

    // Card 2: Tier-Colored Achievements & Prestige
    const achCard = root.createDiv({ cls: "np-card np-ach-card" });
    achCard.style.setProperty("--np-tier-color", rank.color);

    const achHead = achCard.createDiv({ cls: "np-card-title-row" });
    attachLucide(achHead, "trophy", "np-lucide-sm");
    achHead.createSpan({ text: tr("achievements") });

    const rankPill = achCard.createDiv({ cls: "np-rank-pill" });
    const rankNameWrap = rankPill.createSpan({ cls: "np-rank-name" });
    rankNameWrap.appendChild(createRankCrestSvg(rank.tierIndex, rank.color, 16));
    rankNameWrap.createSpan({ text: `${tr("currentRank")}: ${formatRankLabel(rank, useZh)}` });

    const starsWrap = rankPill.createSpan({ cls: "np-rank-stars" });
    for (let i = 0; i < rank.starsCount; i++) {
      starsWrap.createSpan({ text: "★", cls: "np-star" });
    }

    const totalRow = achCard.createDiv({ cls: "np-stat-row" });
    const totalLeft = totalRow.createSpan({ cls: "np-inline-label" });
    totalLeft.createSpan({ text: `${tr("totalLabel")} (` });
    totalLeft.appendChild(createCrownSvg(12));
    totalLeft.createSpan({ text: ` ×${data.state.crowns}):` });

    const totalRight = totalRow.createSpan({ cls: "np-stat-strong np-coin-inline" });
    if (this.lastRollEffect) {
      const d = this.lastRollEffect.appliedDelta;
      totalRight.createSpan({
        cls: `np-delta-pill ${d >= 0 ? "is-pos" : "is-neg"}`,
        text: `${d >= 0 ? "+" : ""}${d}`,
      });
    }
    const totalCoinNumEl = totalRight.createSpan({ text: String(data.state.coins) });
    totalRight.appendChild(createCoinSvg(13));

    if (this.lastRollEffect && this.lastRollEffect.coinsFrom !== this.lastRollEffect.coinsTo) {
      this.animateCoinNumber(totalCoinNumEl, this.lastRollEffect.coinsFrom, this.lastRollEffect.coinsTo);
    }

    const progRow = achCard.createDiv({ cls: "np-stat-row" });
    if (rank.isMaxRank) {
      progRow.createSpan({ text: tr("maxRankReached") });
      progRow.createSpan({ text: "MAX", cls: "np-stat-strong" });
    } else {
      progRow.createSpan({ text: tr("progressToNext") });
      const progRight = progRow.createSpan({ cls: "np-stat-strong np-coin-inline" });
      progRight.createSpan({ text: `${rank.progressCoins} / ${rank.stepCoins}` });
      progRight.appendChild(createCoinSvg(12));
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
      });
      prestigeBtn.appendChild(createCrownSvg(13));
      prestigeBtn.createSpan({ text: tr("prestigeBtn").replace(/\s*👑$/, "") });
      prestigeBtn.addEventListener("click", async () => {
        const res = prestigeForCrown(data);
        if (res.ok) {
          this.lastRollEffect = null;
          playPrestigeSound(this.host.getSoundOptions());
          this.lastBanner = { ok: true, text: tr("prestigedNotice", { crowns: data.state.crowns }) };
          await this.host.saveAndRefresh();
          this.render();
        }
      });
    } else {
      const ladder = getRankLadder(data.settings.rankTheme);
      const topStep = ladder[ladder.length - 1];
      const topName = useZh ? topStep.zhTierName : topStep.tierName;
      const teaserEl = achCard.createDiv({ cls: "np-prestige-teaser" });
      teaserEl.appendChild(createCrownSvg(11));
      teaserEl.createSpan({ text: tr("prestigeTeaser", { rank: topName }).replace(/\s*👑$/, "") });
    }

    // Card 3: Roll the Dice with 8-slot odds strip
    const diceCard = root.createDiv({ cls: "np-card np-dice-card" });
    if (this.lastRollEffect?.bigWin) diceCard.addClass("is-big-win");
    if (this.lastRollEffect?.bigLoss) diceCard.addClass("is-big-loss");

    const diceTop = diceCard.createDiv({ cls: "np-card-head-row" });
    const diceTitle = diceTop.createDiv({ cls: "np-card-title-row" });
    attachLucide(diceTitle, "dices", "np-lucide-sm");
    diceTitle.createSpan({ text: tr("rollTheDice") });

    if (data.settings.gameMode === "balanced") {
      const ticketBadge = diceTop.createSpan({
        cls: `np-ticket-badge ${data.state.tickets > 0 ? "has-tickets" : ""}`,
      });
      attachLucide(ticketBadge, "ticket", "np-lucide-xs");
      ticketBadge.createSpan({ text: tr("ticketsLeft", { n: data.state.tickets }) });
    }

    diceCard.createDiv({
      cls: "np-card-sub",
      text: data.settings.gameMode === "balanced" ? tr("diceSubtitleBalanced") : tr("diceSubtitleClassic"),
    });

    const oddsStrip = diceCard.createDiv({ cls: "np-odds-strip" });
    const slotEls: HTMLElement[] = [];
    for (let face = 1; face <= 8; face++) {
      const mult = DICE_MULTIPLIERS[face];
      const isPos = mult > 0;
      const slot = oddsStrip.createDiv({
        cls: `np-odds-slot ${isPos ? "is-pos" : "is-neg"}`,
      });
      if (this.lastRollEffect?.roll === face) {
        slot.addClass(isPos ? "is-landed-win" : "is-landed-loss");
      }
      slot.createSpan({ cls: "np-odds-face", text: String(face) });
      slot.createSpan({ cls: "np-odds-mult", text: `${isPos ? "+" : ""}${mult}x` });
      slotEls.push(slot);
    }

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
      cls: "np-btn np-btn-primary mod-cta",
      text: tr("rollBtn"),
    });
    rollBtn.disabled = !check.ok;

    const viewMoreBtn = diceControls.createEl("button", {
      cls: "np-btn np-btn-ghost",
    });
    attachLucide(viewMoreBtn, "bar-chart-2", "np-lucide-xs");
    viewMoreBtn.createSpan({ text: tr("viewMore") });
    viewMoreBtn.addEventListener("click", () => {
      this.viewMode = "log";
      this.render();
    });

    const chipEntries: Array<{ el: HTMLButtonElement; val: number }> = [];
    const syncSelectedChip = () => {
      const cur = Math.floor(Number(betInput.value));
      for (const c of chipEntries) {
        c.el.toggleClass("is-selected", cur === c.val);
      }
    };

    if (maxBet > 0) {
      const chipsRow = diceCard.createDiv({ cls: "np-chips-row" });
      const fracs: Array<{ label: string; ratio: number }> = [
        { label: "10%", ratio: 0.1 },
        { label: "25%", ratio: 0.25 },
        { label: "50%", ratio: 0.5 },
        { label: "Max", ratio: 1 },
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

    const triggerRoll = () => {
      if (this.rolling || !check.ok) return;
      const bet = Math.floor(Number(betInput.value));
      if (!Number.isFinite(bet) || bet < 1 || bet > maxBet) {
        new Notice(tr("rollInvalidBet", { max: maxBet }));
        return;
      }

      this.rolling = true;
      this.clearSweepTimers();
      rollBtn.disabled = true;
      betInput.disabled = true;
      for (const c of chipEntries) c.el.disabled = true;
      diceCard.removeClass("is-big-win", "is-big-loss");

      const targetRoll = Math.floor(Math.random() * 8) + 1;
      const hops = 12;
      const startFace = ((targetRoll - hops) % 8 + 8) % 8 + 1;
      let elapsedMs = 0;

      for (let i = 0; i < hops; i++) {
        const progress = i / (hops - 1);
        const stepDelay = Math.round(36 + progress * progress * 165);
        elapsedMs += stepDelay;
        const face = ((startFace - 1 + i) % 8) + 1;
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
            this.lastBanner = rec.appliedDelta >= 0
              ? { ok: true, text: tr("rollWinBanner", { roll: rec.roll, mult: multStr, delta: rec.appliedDelta }) }
              : { ok: false, text: tr("rollLossBanner", { roll: rec.roll, mult: multStr, delta: rec.appliedDelta }) };
            this.lastRollEffect = {
              roll: rec.roll,
              appliedDelta: rec.appliedDelta,
              coinsFrom: coinsBefore,
              coinsTo: rec.coinsAfter,
              bigWin: rec.roll >= 7,
              bigLoss: rec.roll <= 2,
            };
            await this.host.saveAndRefresh();
          }
          this.render();
        }, elapsedMs);

        this.sweepTimeouts.push(tid);
      }
    };

    rollBtn.addEventListener("click", triggerRoll);
    betInput.addEventListener("keydown", (evt: KeyboardEvent) => {
      if (evt.key === "Enter") {
        evt.preventDefault();
        triggerRoll();
      }
    });

    // Card 4: Collapsible Rank Ladder
    const ladderCard = root.createDiv({ cls: "np-card np-ladder-card" });
    const ladderToggle = ladderCard.createEl("button", {
      cls: `np-ladder-toggle ${this.ladderExpanded ? "is-expanded" : ""}`,
    });
    const toggleLeft = ladderToggle.createSpan({ cls: "np-card-title-row" });
    attachLucide(toggleLeft, "award", "np-lucide-sm");
    toggleLeft.createSpan({ text: tr("rankLadder") });

    const toggleRight = ladderToggle.createSpan({ cls: "np-ladder-toggle-right" });
    const summaryRange = rank.nextCoins !== null
      ? `${rank.minCoins} → ${rank.nextCoins}`
      : `${rank.minCoins}+`;
    toggleRight.createSpan({ cls: "np-ladder-summary", text: summaryRange });
    attachLucide(toggleRight, "chevron-down", "np-lucide-xs np-ladder-chevron");

    ladderToggle.addEventListener("click", () => {
      this.ladderExpanded = !this.ladderExpanded;
      this.render();
    });

    if (this.ladderExpanded) {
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
        const rankCell = trEl.createEl("td");
        const cellInner = rankCell.createSpan({ cls: "np-rank-cell" });
        cellInner.appendChild(createRankCrestSvg(step.tierIndex, step.color, 13));
        cellInner.createSpan({ text: useZh ? step.zhTierName : step.tierName });

        trEl.createEl("td", { text: step.romanStar || "★" });
        const rangeText = step.nextCoins !== null
          ? `${step.minCoins} → ${step.nextCoins}`
          : `${step.minCoins}+`;
        trEl.createEl("td", { text: rangeText, cls: "np-mono" });
      }

      if (activeRowEl) {
        window.requestAnimationFrame(() => {
          activeRowEl?.scrollIntoView({ block: "nearest" });
        });
      }
    }
  }

  private renderLogView(root: HTMLElement): void {
    const data = this.host.getData();

    const header = root.createDiv({ cls: "np-modal-header" });
    const titleWrap = header.createDiv({ cls: "np-modal-title-wrap" });
    attachLucide(titleWrap, "bar-chart-2", "np-lucide-title");
    titleWrap.createEl("h3", { text: tr("rollLogTitle"), cls: "np-modal-title" });

    const headerActions = header.createDiv({ cls: "np-header-actions" });
    const backBtn = headerActions.createEl("button", { cls: "np-btn np-btn-ghost", text: tr("backBtn") });
    backBtn.addEventListener("click", () => {
      this.viewMode = "main";
      this.render();
    });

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
    const bottomBack = footer.createEl("button", {
      cls: "np-btn np-btn-primary mod-cta",
      text: tr("backBtn"),
    });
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
      ? `W${stats.currentStreak.count}`
      : stats.currentStreak.type === "loss"
        ? `L${stats.currentStreak.count}`
        : "—";
    c4.createDiv({
      cls: `np-stat-cell-val ${stats.currentStreak.type === "win" ? "np-pos" : stats.currentStreak.type === "loss" ? "np-neg" : ""}`,
      text: streakText,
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
          cls: rec.appliedDelta >= 0 ? "np-pos" : "np-neg",
        });
      }
    }
  }

  private renderFocusTab(root: HTMLElement, data: PomoGameData): void {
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
      text: tr("todayFocusSummary", { mins: todayMins, coins: todayCoins, sessions: todaySessions }),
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
          row.addEventListener("click", async () => {
            await this.host.openSpiralTodayJournal();
            this.close();
          });
        }

        row.createEl("td", { text: formatShortDate(rec.ts), cls: "np-mono" });
        const taskTd = row.createEl("td");
        const taskWrap = taskTd.createSpan({ cls: "np-focus-task-cell" });
        if (rec.isMainline) {
          taskWrap.createSpan({ cls: "np-mainline-badge", text: "[#A] 1.5×" });
        }
        const label = rec.label || tr("untitledFocus");
        taskWrap.createSpan({ text: label.length > 20 ? `${label.slice(0, 19)}…` : label });

        row.createEl("td", { text: `${rec.minutes}m` });
        row.createEl("td", { text: `+${rec.coins}`, cls: "np-pos" });
      }
    }
  }

  private animateCoinNumber(el: HTMLElement, from: number, to: number): void {
    if (this.coinAnimRaf !== null) {
      window.cancelAnimationFrame(this.coinAnimRaf);
      this.coinAnimRaf = null;
    }
    const start = performance.now();
    const duration = 300;
    const step = (now: number) => {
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
