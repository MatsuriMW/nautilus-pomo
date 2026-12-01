import { Modal, Notice, type App } from "obsidian";
import type { SpiralTaskCandidate } from "../bridge/nautilus-spiral.ts";
import { getLogicalTodayStartMs } from "../engine/day-boundary.ts";
import {
  DICE_MULTIPLIERS,
  canRollDice,
  computeRollStats,
  getMaxBet,
  getTicketUnitMinutes,
  prestigeForCrown,
  rollDice,
} from "../engine/game.ts";
import { formatRankLabel, getRankLadder, resolveRank, type RankStep } from "../engine/ranks.ts";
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

const SVG_NS = "http://www.w3.org/2000/svg";
const DIAL_R = 54;
const DIAL_CIRC = 2 * Math.PI * DIAL_R;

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
  switchPhase(): void;
  resetTimer(): void;
  toggleFloatingWidget(): Promise<void>;
}

export class PomoGameModal extends Modal {
  private host: GameModalHost;
  private topTab: "console" | "logs" | "ladder" = "console";
  private logTab: "rolls" | "focus" = "rolls";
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

  // Live dial DOM handles updated every 500ms without full re-render
  private dialWrapEl: HTMLElement | null = null;
  private dialArcEl: SVGCircleElement | null = null;
  private dialTimeEl: HTMLElement | null = null;
  private dialPhaseEl: HTMLElement | null = null;
  private dialPlayBtnEl: HTMLElement | null = null;
  private lastDialStatus: string | null = null;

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
      this.syncLiveDial();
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
    this.clearDialRefs();
    this.contentEl.empty();
  }

  refreshView(): void {
    if (this.rolling) return;
    this.render();
  }

  private clearDialRefs(): void {
    this.dialWrapEl = null;
    this.dialArcEl = null;
    this.dialTimeEl = null;
    this.dialPhaseEl = null;
    this.dialPlayBtnEl = null;
    this.lastDialStatus = null;
  }

  private syncLiveDial(): void {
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

  private async loadSpiralCandidates(): Promise<void> {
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

  private clearSweepTimers(): void {
    for (const id of this.sweepTimeouts) {
      window.clearTimeout(id);
    }
    this.sweepTimeouts = [];
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.clearDialRefs();

    const data = this.host.getData();

    // Top navigation bar
    const topBar = contentEl.createDiv({ cls: "np-console-topbar" });

    const brand = topBar.createDiv({ cls: "np-modal-title-wrap" });
    attachLucide(brand, "dices", "np-lucide-title");
    brand.createEl("h3", { text: tr("pluginName"), cls: "np-modal-title" });

    const navTabs = topBar.createDiv({ cls: "np-nav-seg" });
    const tabs: Array<{ id: "console" | "logs" | "ladder"; label: string }> = [
      { id: "console", label: tr("tabConsole") },
      { id: "logs", label: tr("tabLogs") },
      { id: "ladder", label: tr("tabLadder") },
    ];
    for (const tb of tabs) {
      const btn = navTabs.createEl("button", {
        cls: `np-nav-btn ${this.topTab === tb.id ? "is-active" : ""}`,
        text: tb.label,
      });
      btn.addEventListener("click", () => {
        if (this.rolling || this.topTab === tb.id) return;
        this.topTab = tb.id;
        this.render();
      });
    }

    const pinBtn = topBar.createEl("button", {
      cls: `np-pin-btn ${data.settings.floatingWidget ? "is-pinned" : ""}`,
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

  private renderConsoleTab(root: HTMLElement, data: PomoGameData): void {
    const useZh = isZhLocale();
    const rank = resolveRank(data.state.coins, data.settings.rankTheme);
    const snap = this.host.getTimerSnapshot();
    const spiralLinked = this.host.isSpiralLinked();

    const grid = root.createDiv({ cls: "np-cockpit" });

    // ─────────────────────────────────────────────────────────────────────
    // LEFT COLUMN: Radial Chrono-Dial + Controls + Context Deck
    // ─────────────────────────────────────────────────────────────────────
    const leftCol = grid.createDiv({ cls: "np-pane np-pane-chrono" });

    const dialWrap = leftCol.createDiv({ cls: "np-dial-wrap" });
    this.dialWrapEl = dialWrap;

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 148 148");
    svg.setAttribute("class", "np-dial-svg");

    // 12 subtle bezel ticks
    for (let i = 0; i < 12; i++) {
      const angle = (i * 30 * Math.PI) / 180;
      const r1 = 64;
      const r2 = i % 3 === 0 ? 69 : 67.5;
      const tick = document.createElementNS(SVG_NS, "line");
      tick.setAttribute("x1", (74 + Math.cos(angle) * r1).toFixed(1));
      tick.setAttribute("y1", (74 + Math.sin(angle) * r1).toFixed(1));
      tick.setAttribute("x2", (74 + Math.cos(angle) * r2).toFixed(1));
      tick.setAttribute("y2", (74 + Math.sin(angle) * r2).toFixed(1));
      tick.setAttribute("class", i % 3 === 0 ? "np-dial-tick-major" : "np-dial-tick");
      svg.appendChild(tick);
    }

    const track = document.createElementNS(SVG_NS, "circle");
    track.setAttribute("cx", "74");
    track.setAttribute("cy", "74");
    track.setAttribute("r", String(DIAL_R));
    track.setAttribute("class", "np-dial-track");
    svg.appendChild(track);

    const arc = document.createElementNS(SVG_NS, "circle");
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
      text: snap.phase === "work" ? tr("phaseWork") : tr("phaseBreak"),
    });

    // Control Trio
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

    // Context Dock (Standalone durations + task OR Spiral task picker)
    const contextDock = leftCol.createDiv({ cls: "np-context-dock" });
    if (spiralLinked) {
      const linkBadge = contextDock.createDiv({ cls: "np-spiral-badge" });
      attachLucide(linkBadge, "orbit", "np-lucide-sm");
      linkBadge.createSpan({ text: tr("linkedSpiral") });

      const activeLabel = this.host.getActiveTaskLabel();
      if (activeLabel) {
        contextDock.createDiv({
          cls: "np-spiral-task",
          text: `${tr("activeTaskPrefix")} ${activeLabel}`,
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
            text: label.length > 26 ? `${label.slice(0, 25)}…` : label,
          });
        });
        const startTaskBtn = pickerRow.createEl("button", {
          cls: "np-btn np-btn-ghost",
          text: tr("spiralTaskStartBtn"),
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
        value: String(data.settings.workMinutes),
      });
      workInput.min = "1";
      workInput.max = "240";
      wWrap.createSpan({ text: "m", cls: "np-mini-dur-unit" });

      const bWrap = durRow.createDiv({ cls: "np-mini-dur" });
      bWrap.createSpan({ text: tr("phaseBreak"), cls: "np-mini-dur-lbl" });
      const breakInput = bWrap.createEl("input", {
        type: "number",
        cls: "np-mini-num",
        value: String(data.settings.breakMinutes),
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
        value: data.state.currentTaskLabel,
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

    // ─────────────────────────────────────────────────────────────────────
    // RIGHT COLUMN: Rank Telemetry + Tactile 2×4 Dice Console
    // ─────────────────────────────────────────────────────────────────────
    const rightCol = grid.createDiv({ cls: "np-pane np-pane-game" });

    // Top: Rank Telemetry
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
        text: `${d >= 0 ? "+" : ""}${d}`,
      });
    }
    const coinHero = telCoinSide.createSpan({ cls: "np-coin-hero", text: String(data.state.coins) });
    telCoinSide.appendChild(createCoinSvg(16));
    if (this.lastRollEffect && this.lastRollEffect.coinsFrom !== this.lastRollEffect.coinsTo) {
      this.animateCoinNumber(coinHero, this.lastRollEffect.coinsFrom, this.lastRollEffect.coinsTo);
    }

    // Progress bar & Prestige row
    const barTrack = telemetry.createDiv({ cls: "np-progress-track" });
    const pct = rank.isMaxRank
      ? 100
      : rank.stepCoins > 0
        ? Math.min(100, Math.max(0, (rank.progressCoins / rank.stepCoins) * 100))
        : 0;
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
        text: `${rank.progressCoins} / ${rank.stepCoins} ${tr("coinsUnit")}`,
      });
      const teaser = telFoot.createSpan({ cls: "np-tel-teaser" });
      teaser.appendChild(createCrownSvg(11));
      teaser.createSpan({ text: `${topName} (8,500)` });
    }

    // Bottom: Tactile 2×4 Dice Console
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
          text: `${ticketProg}/${ticketUnit}m`,
        });
        progPill.setAttribute("title", tr("ticketProgressTooltip", { remain: ticketRemain }));
      }
      const ticketBadge = arenaMeta.createSpan({
        cls: `np-ticket-badge ${data.state.tickets > 0 ? "has-tickets" : ""}`,
      });
      ticketBadge.setAttribute("title", tr("ticketTooltip", { unit: ticketUnit }));
      attachLucide(ticketBadge, "ticket", "np-lucide-xs");
      ticketBadge.createSpan({ text: tr("ticketsLeft", { n: data.state.tickets }) });
    }

    // 2×4 Symmetrical Multiplier Pad
    const padGrid = arena.createDiv({ cls: "np-odds-pad" });
    const slotEls: HTMLElement[] = [];
    for (let face = 1; face <= 8; face++) {
      const mult = DICE_MULTIPLIERS[face];
      const isPos = mult > 0;
      const slot = padGrid.createDiv({
        cls: `np-odds-slot ${isPos ? "is-pos" : "is-neg"}`,
      });
      if (this.lastRollEffect?.roll === face) {
        slot.addClass(isPos ? "is-landed-win" : "is-landed-loss");
      }
      slot.createSpan({ cls: "np-odds-face", text: String(face) });
      slot.createSpan({ cls: "np-odds-mult", text: `${isPos ? "+" : ""}${mult}x` });
      slotEls.push(slot);
    }

    // Inline status / outcome line (stable height)
    const statusLine = arena.createDiv({ cls: "np-arena-status" });
    if (this.lastBanner) {
      statusLine.addClass(this.lastBanner.ok ? "is-win" : "is-loss");
      statusLine.setText(this.lastBanner.text);
    } else {
      statusLine.setText(
        data.settings.gameMode === "balanced"
          ? tr("diceSubtitleBalanced", { unit: ticketUnit })
          : tr("diceSubtitleClassic"),
      );
    }

    const maxBet = getMaxBet(data.state.coins, data.settings.gameMode);
    const check = canRollDice(data);

    const diceControls = arena.createDiv({ cls: "np-dice-controls" });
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

    const chipEntries: Array<{ el: HTMLButtonElement; val: number }> = [];
    const syncSelectedChip = () => {
      const cur = Math.floor(Number(betInput.value));
      for (const c of chipEntries) {
        c.el.toggleClass("is-selected", cur === c.val);
      }
    };

    if (maxBet > 0) {
      const bottomMetaRow = arena.createDiv({ cls: "np-arena-bottom-meta" });
      const chipsRow = bottomMetaRow.createDiv({ cls: "np-chips-row" });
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

      const netSign = data.state.totalDiceNet >= 0 ? "+" : "";
      bottomMetaRow.createSpan({
        cls: "np-focus-vs-dice",
        text: tr("focusVsDice", {
          focus: data.state.totalFocusCoins,
          dice: `${netSign}${data.state.totalDiceNet}`,
        }),
      });
    } else if (!check.ok) {
      arena.createDiv({
        cls: "np-dice-hint",
        text: check.reason === "no_coins" ? tr("noCoinsHint") : tr("noTicketsHint", { remain: ticketRemain }),
      });
    }

    if (maxBet > 0 && !check.ok) {
      arena.createDiv({
        cls: "np-dice-hint",
        text: tr("noTicketsHint", { remain: ticketRemain }),
      });
    }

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
      arena.removeClass("is-big-win", "is-big-loss");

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
  }

  private renderLogsTab(root: HTMLElement, data: PomoGameData): void {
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
      this.renderRollsSubtab(root, data);
    } else {
      this.renderFocusSubtab(root, data);
    }
  }

  private renderRollsSubtab(root: HTMLElement, data: PomoGameData): void {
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

  private renderFocusSubtab(root: HTMLElement, data: PomoGameData): void {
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

  private renderLadderTab(root: HTMLElement, data: PomoGameData): void {
    const useZh = isZhLocale();
    const current = resolveRank(data.state.coins, data.settings.rankTheme);
    const ladder = getRankLadder(data.settings.rankTheme);

    // Group 36 steps into 8 tiers
    const tiers = new Map<number, RankStep[]>();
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
        cls: `np-tier-card ${isCurrentTier ? "is-current-tier" : ""} ${isDoneTier ? "is-done-tier" : ""}`,
      });
      card.style.setProperty("--np-card-tier", first.color);

      const top = card.createDiv({ cls: "np-tier-card-top" });
      const titleWrap = top.createDiv({ cls: "np-tier-card-title" });
      titleWrap.appendChild(createRankCrestSvg(tierIdx, first.color, 16));
      titleWrap.createSpan({ text: useZh ? first.zhTierName : first.tierName });

      const rangeLabel = last.nextCoins !== null
        ? `${first.minCoins} → ${last.nextCoins}`
        : `${first.minCoins}+`;
      top.createSpan({ cls: "np-tier-range", text: rangeLabel });

      if (first.isMaxRank) {
        const badge = card.createDiv({
          cls: `np-tier-prestige-badge ${isCurrentTier ? "is-active" : ""}`,
        });
        badge.appendChild(createCrownSvg(12));
        badge.createSpan({
          text: isCurrentTier ? tr("prestigeReadyTag") : `8,500+ ${tr("coinsUnit")}`,
        });
      } else {
        const pipsRow = card.createDiv({ cls: "np-tier-pips" });
        for (const st of steps) {
          const isCurStar = isCurrentTier && st.star === current.star;
          const isDoneStar = isDoneTier || (isCurrentTier && st.star < current.star);
          const pip = pipsRow.createSpan({
            cls: `np-star-pip ${isCurStar ? "is-current" : isDoneStar ? "is-done" : "is-locked"}`,
            text: st.romanStar,
          });
          const tipRange = st.nextCoins !== null ? `${st.minCoins} → ${st.nextCoins}` : `${st.minCoins}+`;
          pip.setAttribute("title", `${useZh ? st.zhTierName : st.tierName} ${st.romanStar}: ${tipRange} ${tr("coinsUnit")}`);
        }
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
