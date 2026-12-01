import { Notice, Plugin, PluginSettingTab, Setting, TFile, type App } from "obsidian";
import { appendFocusToDailyNote, formatDailyNoteFocusLine } from "./bridge/daily-note.ts";
import {
  checkMainlineClearReward,
  collectMainlineLabelsFromSnapshot,
  computeSpiralSyncDelta,
  extractSpiralTaskCandidates,
  findSpiralTaskItem,
  getNautilusSpiralApi,
  importTodayFocus,
  spiralWorkKey,
  syncWorkLogBaseline,
  type NautilusSpiralApiLike,
  type SpiralSnapshotLike,
  type SpiralTaskCandidate,
} from "./bridge/nautilus-spiral.ts";
import { getLogicalDayKey } from "./engine/day-boundary.ts";
import {
  awardFocus,
  claimDailyFirstTicketBonus,
  getTicketUnitMinutes,
  recordFocusSession,
} from "./engine/game.ts";
import { resolveRank } from "./engine/ranks.ts";
import { PomodoroTimer, type TimerSnapshot } from "./engine/timer.ts";
import { tr } from "./i18n.ts";
import {
  createDefaultData,
  normalizeData,
  type DataSourceMode,
  type GameMode,
  type PomoGameData,
  type RankThemeId,
  type SoundProfile,
} from "./types.ts";
import { PomoFloatingPill } from "./ui/floating-pill.ts";
import { PomoGameModal, type GameModalHost } from "./ui/game-modal.ts";
import {
  requestDesktopNotificationPermissionIfNeeded,
  sendDesktopNotification,
} from "./ui/notify.ts";
import {
  configureCustomSoundFolder,
  playCoinSound,
  playCompleteSound,
  playStarUpSound,
  playStartSound,
  playStopSound,
  playTierUpSound,
  type SoundOptions,
} from "./ui/sound.ts";
import { PomoStatusBar } from "./ui/status-bar.ts";

export default class NautilusPomoPlugin extends Plugin implements GameModalHost {
  private dataModel: PomoGameData = createDefaultData();
  private timer = new PomodoroTimer(25, 5);
  private statusBar: PomoStatusBar | null = null;
  private floatingPill: PomoFloatingPill | null = null;
  private activeModal: PomoGameModal | null = null;
  private wasSpiralActive = false;
  private isFreshInstall = false;

  async onload(): Promise<void> {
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
      onOpenModal: () => this.openGameModal(),
    });

    this.addRibbonIcon("dices", tr("pluginName"), () => this.openGameModal());

    this.addCommand({
      id: "open-nautilus-pomo",
      name: tr("cmdOpenModal"),
      callback: () => this.openGameModal(),
    });
    this.addCommand({
      id: "toggle-pomodoro",
      name: tr("cmdToggle"),
      callback: () => this.toggleTimer(),
    });
    this.addCommand({
      id: "switch-pomodoro-phase",
      name: tr("cmdSwitchPhase"),
      callback: () => this.switchPhase(),
    });
    this.addCommand({
      id: "reset-pomodoro",
      name: tr("cmdReset"),
      callback: () => this.resetTimer(),
    });
    this.addCommand({
      id: "sync-nautilus-spiral",
      name: tr("cmdSyncSpiral"),
      callback: async () => {
        await this.syncSpiralNow(true);
      },
    });
    this.addCommand({
      id: "toggle-floating-timer",
      name: tr("cmdToggleFloating"),
      callback: async () => {
        await this.toggleFloatingWidget();
      },
    });

    this.addSettingTab(new NautilusPomoSettingTab(this.app, this));

    this.registerInterval(
      window.setInterval(() => {
        this.onTick();
      }, 1000),
    );

    this.registerInterval(
      window.setInterval(() => {
        if (this.dataModel.settings.dataSource !== "standalone") {
          void this.syncSpiralNow(false);
        }
      }, 15_000),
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

  onunload(): void {
    if (this.activeModal) {
      this.activeModal.close();
      this.activeModal = null;
    }
    if (this.floatingPill) {
      this.floatingPill.destroy();
      this.floatingPill = null;
    }
  }

  getData(): PomoGameData {
    return this.dataModel;
  }

  getSoundOptions(): SoundOptions {
    return {
      enabled: this.dataModel.settings.soundEnabled,
      volume: this.dataModel.settings.soundVolume,
      profile: this.dataModel.settings.soundProfile,
    };
  }

  getDayCutoffHour(): number {
    const api = this.isSpiralLinked() ? getNautilusSpiralApi(this.app) : null;
    return api ? resolveSpiralDayCutoff(api) : 0;
  }

  async saveAndRefresh(): Promise<void> {
    await this.saveData(this.dataModel);
    this.refreshAllUi();
  }

  isSpiralModeSelected(): boolean {
    return this.dataModel.settings.dataSource !== "standalone";
  }

  isSpiralLinked(): boolean {
    return this.isSpiralModeSelected() && getNautilusSpiralApi(this.app) !== null;
  }

  getActiveTaskLabel(): string {
    if (this.isSpiralLinked()) {
      const summary = getNautilusSpiralApi(this.app)?.getPomodoroSummary?.(Date.now());
      return summary?.label || "";
    }
    return this.dataModel.state.currentTaskLabel || "";
  }

  async getSpiralTaskCandidates(): Promise<SpiralTaskCandidate[]> {
    const api = this.isSpiralLinked() ? getNautilusSpiralApi(this.app) : null;
    if (!api || typeof api.snapshot !== "function") return [];
    const snap = await api.snapshot();
    const defaultPath = typeof api.todayPath === "function" ? api.todayPath() : "";
    return extractSpiralTaskCandidates(snap, defaultPath);
  }

  async startSpiralWithCandidate(candidate: SpiralTaskCandidate | null): Promise<void> {
    const api = getNautilusSpiralApi(this.app);
    if (!api || typeof api.startPomodoro !== "function") return;
    this.cancelLocalBreakIfActive();
    let taskSpec: Record<string, unknown> | null = null;
    if (candidate) {
      const targetPath = candidate.refPath || (typeof api.todayPath === "function" ? api.todayPath() : "");
      const file = targetPath ? this.app.vault.getAbstractFileByPath(targetPath) : null;
      if (file instanceof TFile && typeof api.parseJournal === "function") {
        try {
          const content = await this.app.vault.cachedRead(file);
          const item = findSpiralTaskItem(api.parseJournal(content), candidate.label, candidate.refLine);
          if (item) {
            taskSpec = { file, item };
          }
        } catch {
          // fallback to ref below
        }
      }
      if (!taskSpec) {
        taskSpec = {
          ref: {
            path: targetPath,
            key: spiralWorkKey(candidate.label),
            label: candidate.label,
          },
        };
      }
    }
    await api.startPomodoro(null, taskSpec);
    this.refreshAllUi();
  }

  async openSpiralTodayJournal(): Promise<void> {
    const api = getNautilusSpiralApi(this.app);
    if (api && typeof api.openToday === "function") {
      await api.openToday(true);
    }
  }

  async toggleFloatingWidget(): Promise<void> {
    this.dataModel.settings.floatingWidget = !this.dataModel.settings.floatingWidget;
    this.syncFloatingPill();
    await this.saveAndRefresh();
  }

  syncFloatingPill(): void {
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
          },
        });
      }
      this.refreshStatusBar();
    } else if (this.floatingPill) {
      this.floatingPill.destroy();
      this.floatingPill = null;
    }
  }

  getTimerSnapshot(): TimerSnapshot {
    const api = this.isSpiralModeSelected() ? getNautilusSpiralApi(this.app) : null;
    if (api && typeof api.getPomodoroSummary === "function") {
      const summary = api.getPomodoroSummary(Date.now());
      if (summary) {
        const totalMs = Math.max(60_000, summary.minutes * 60_000);
        const remainingMs = Math.max(0, summary.end - Date.now());
        const progress = Math.min(1, Math.max(0, (totalMs - remainingMs) / totalMs));
        return {
          phase: "work",
          status: "running",
          remainingMs,
          totalMs,
          progress,
        };
      }

      // If local auto-break countdown is running after a Spiral Pomodoro, expose it cleanly
      const localSnap = this.timer.getSnapshot(Date.now());
      if (localSnap.phase === "break" && localSnap.status !== "idle") {
        return localSnap;
      }

      const spiralMins = resolveSpiralIdleMinutes(api, this.dataModel.settings.workMinutes);
      const totalMs = spiralMins * 60_000;
      return {
        phase: "work",
        status: "idle",
        remainingMs: totalMs,
        totalMs,
        progress: 0,
      };
    }
    return this.timer.getSnapshot(Date.now());
  }

  toggleTimer(): void {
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

  switchPhase(): void {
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

  resetTimer(): void {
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

  private creditStandalonePartialFocus(elapsedMinutes: number, nowMs: number): void {
    const rankBefore = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
    const ticketsBefore = this.dataModel.state.tickets;
    const gained = awardFocus(this.dataModel, {
      minutes: elapsedMinutes,
      completedSession: false,
      dayKey: getLogicalDayKey(nowMs, this.getDayCutoffHour()),
      ts: nowMs,
    });
    if (gained <= 0) return;

    const rankAfter = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
    this.playFocusOrRankCue(rankBefore, rankAfter, true);

    const ticketsGained = this.dataModel.state.tickets - ticketsBefore;
    if (this.dataModel.settings.gameMode === "balanced") {
      if (ticketsGained > 0) {
        new Notice(tr("partialWorkTicketNotice", { coins: gained, tickets: ticketsGained }));
      } else {
        const unit = getTicketUnitMinutes(this.dataModel.settings.workMinutes);
        new Notice(
          tr("partialWorkProgressNotice", {
            coins: gained,
            prog: this.dataModel.state.ticketProgressMinutes,
            unit,
          }),
        );
      }
    } else {
      new Notice(tr("partialWorkNotice", { coins: gained }));
    }
    void this.saveData(this.dataModel);
  }

  async updateDurations(workMinutes: number, breakMinutes: number): Promise<void> {
    this.dataModel.settings.workMinutes = workMinutes;
    this.dataModel.settings.breakMinutes = breakMinutes;
    this.timer.updateDurations(workMinutes, breakMinutes);
    await this.saveAndRefresh();
  }

  openGameModal(): void {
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

  async syncSpiralNow(showNotice = false, opts: { fromPomodoroCompletion?: boolean } = {}): Promise<number> {
    if (this.dataModel.settings.dataSource === "standalone") return 0;
    const api = getNautilusSpiralApi(this.app);
    if (!api) return 0;

    const mode = this.dataModel.settings.dataSource;
    const state = api.getState?.();
    const dayCutoffHour = resolveSpiralDayCutoff(api);
    const todayKey = resolveSpiralTodayKey(api);
    const needBaseline = !this.dataModel.state.spiralSync.baselineInitialized;

    let snap: SpiralSnapshotLike | null = null;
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
      mainlineBonusEnabled: this.dataModel.settings.spiralMainlineBonus,
    });

    this.dataModel.state.spiralSync = delta.nextSyncState;
    this.dataModel.state.ticketProgressMinutes = delta.nextSyncState.ticketBucketMinutes;

    const rankBefore = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
    let totalAddedCoins = delta.coinsDelta;
    let totalAddedTickets = delta.ticketsDelta;

    // Check daily [#A] Mainline Clear Chest
    const clearReward = checkMainlineClearReward({
      todayKey,
      mainSummary: snap?.main,
      syncState: this.dataModel.state.spiralSync,
      enabled: !needBaseline && this.dataModel.settings.spiralMainlineBonus,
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
        bonusCoins: clearReward.coinsDelta,
      });
    }

    // Record detailed focus entries preserving real task names
    for (const item of delta.focusItems) {
      recordFocusSession(this.dataModel, {
        ts: item.ts,
        minutes: item.minutes,
        coinsOverride: item.coins,
        completedSession: item.completed,
        label: item.label,
        source: mode,
        isMainline: item.isMainline,
        bonusCoins: item.bonusCoins,
      });
    }

    if (totalAddedCoins > 0 || totalAddedTickets > 0 || delta.sessionsDelta > 0) {
      this.dataModel.state.coins += totalAddedCoins;
      this.dataModel.state.totalFocusCoins += totalAddedCoins;
      this.dataModel.state.totalFocusMinutes += delta.focusMinutesDelta;
      this.dataModel.state.tickets += totalAddedTickets;
      this.dataModel.state.completedSessions += delta.sessionsDelta;

      const dailyBonus = !needBaseline && delta.ticketsDelta > 0
        ? claimDailyFirstTicketBonus(this.dataModel, getLogicalDayKey(Date.now(), dayCutoffHour))
        : 0;
      const syncedTicketsWithDaily = delta.ticketsDelta + dailyBonus;

      const rankAfter = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
      const soundOpts = this.getSoundOptions();

      if (opts.fromPomodoroCompletion) {
        // Avoid competing with Spiral's DONE chime & PomodoroDoneModal; play coin/rank cue softly after 900ms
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
        new Notice(
          tr("mainlineClearNotice", {
            coins: clearReward.coinsDelta,
            tickets: clearReward.ticketsDelta,
          }),
          6000,
        );
      } else if (showNotice && delta.coinsDelta > 0) {
        const msg = delta.bonusCoinsDelta > 0
          ? tr("syncedBonusNotice", { coins: delta.coinsDelta, bonus: delta.bonusCoinsDelta })
          : dailyBonus > 0
            ? tr("syncedDailyTicketsNotice", { coins: delta.coinsDelta, tickets: syncedTicketsWithDaily })
            : syncedTicketsWithDaily > 0
              ? tr("syncedTicketsNotice", { coins: delta.coinsDelta, tickets: syncedTicketsWithDaily })
              : tr("syncedNotice", { coins: delta.coinsDelta });
        new Notice(msg, 4500);
      }
      return totalAddedCoins;
    }

    if (delta.didInitializeBaseline) {
      await this.saveAndRefresh();
    } else if (showNotice) {
      new Notice(tr("nothingNewToSync"));
    }
    return 0;
  }

  async importSpiralToday(): Promise<number> {
    if (this.dataModel.settings.dataSource === "standalone") return 0;
    const api = getNautilusSpiralApi(this.app);
    if (!api) return 0;

    const todayKey = resolveSpiralTodayKey(api);
    if (!todayKey) return 0;

    let snap: SpiralSnapshotLike | null = null;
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
      mainlineBonusEnabled: this.dataModel.settings.spiralMainlineBonus,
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
          bonusCoins: item.bonusCoins,
        });
      }
      const rankAfter = resolveRank(this.dataModel.state.coins, this.dataModel.settings.rankTheme);
      this.playFocusOrRankCue(rankBefore, rankAfter, true);
      await this.saveAndRefresh();
      new Notice(tr("importedTodayNotice", { coins: delta.coinsDelta }));
    } else {
      await this.saveAndRefresh();
      new Notice(tr("nothingNewToSync"));
    }
    return delta.coinsDelta;
  }

  async resetSaveData(): Promise<void> {
    const keepSettings = { ...this.dataModel.settings };
    this.dataModel = createDefaultData();
    this.dataModel.settings = keepSettings;
    if (this.dataModel.settings.dataSource !== "standalone") {
      await this.syncSpiralNow(false);
    }
    await this.saveAndRefresh();
  }

  private startLocalBreak(): void {
    this.timer.reset(Date.now());
    if (this.timer.getSnapshot(Date.now()).phase !== "break") {
      this.timer.switchPhase(Date.now());
    }
    this.timer.toggleStartPause(Date.now());
    new Notice(tr("spiralAutoBreakNotice", { mins: this.dataModel.settings.breakMinutes }), 5000);
  }

  private cancelLocalBreakIfActive(): void {
    const snap = this.timer.getSnapshot(Date.now());
    if (snap.phase === "break" || snap.status !== "idle") {
      this.timer.reset(Date.now());
      if (this.timer.getSnapshot(Date.now()).phase !== "work") {
        this.timer.switchPhase(Date.now());
      }
    }
  }

  private playFocusOrRankCue(
    rankBefore: ReturnType<typeof resolveRank>,
    rankAfter: ReturnType<typeof resolveRank>,
    playCoinWhenSameRank: boolean,
  ): void {
    const soundOpts = this.getSoundOptions();
    if (rankAfter.tierIndex > rankBefore.tierIndex) {
      playTierUpSound(soundOpts);
    } else if (rankAfter.tierIndex === rankBefore.tierIndex && rankAfter.star > rankBefore.star) {
      playStarUpSound(soundOpts);
    } else if (playCoinWhenSameRank) {
      playCoinSound(soundOpts);
    }
  }

  private onTick(): void {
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
            ts: nowMs,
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

          const msg = gotDailyBonus && ticketsGained > 0
            ? tr("pomoWorkDoneDailyNotice", { coins: gained, tickets: ticketsGained })
            : ticketsGained > 0
              ? tr("pomoWorkDoneTicketsNotice", { coins: gained, tickets: ticketsGained })
              : tr("pomoWorkDoneNotice", { coins: gained });
          new Notice(msg, 6000);
          sendDesktopNotification(this.dataModel.settings.desktopNotifications, tr("pluginName"), msg);
          if (this.dataModel.settings.writeToDailyNote) {
            const startMs = nowMs - done.elapsedMinutes * 60_000;
            const line = formatDailyNoteFocusLine(
              startMs,
              nowMs,
              done.elapsedMinutes,
              this.dataModel.state.currentTaskLabel,
            );
            void appendFocusToDailyNote(this.app, line, nowMs).then((ok) => {
              if (!ok) new Notice(tr("dailyNoteMissingNotice"));
            });
          }
          void this.saveAndRefresh();
          return;
        } else {
          playCompleteSound(soundOpts);
          const msg = tr("pomoBreakDoneNotice");
          new Notice(msg, 5000);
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

      // Also tick local auto-break timer while Spiral is idle
      if (!active) {
        const localSnap = this.timer.getSnapshot(nowMs);
        if (localSnap.phase === "break" && localSnap.status === "running") {
          const breakDone = this.timer.tick(nowMs);
          if (breakDone) {
            playCompleteSound(soundOpts);
            this.statusBar?.triggerCompletePulse();
            this.floatingPill?.triggerCompletePulse();
            const msg = tr("pomoBreakDoneNotice");
            new Notice(msg, 5000);
            sendDesktopNotification(this.dataModel.settings.desktopNotifications, tr("pluginName"), msg);
          }
        }
      }
    }

    this.refreshStatusBar();
  }

  private refreshStatusBar(): void {
    const snap = this.getTimerSnapshot();
    if (this.statusBar) {
      this.statusBar.update(this.dataModel, {
        phase: snap.phase,
        status: snap.status,
        remainingMs: snap.remainingMs,
        progress: snap.progress,
        isSpiralLinked: this.isSpiralLinked(),
      });
    }
    if (this.floatingPill) {
      this.floatingPill.update(this.dataModel, {
        phase: snap.phase,
        status: snap.status,
        remainingMs: snap.remainingMs,
        progress: snap.progress,
        taskLabel: this.getActiveTaskLabel(),
      });
    }
  }

  private refreshAllUi(): void {
    this.refreshStatusBar();
    this.activeModal?.refreshView();
  }
}

function resolveSpiralIdleMinutes(api: NautilusSpiralApiLike, fallback: number): number {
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
    // fallback
  }
  return fallback;
}

function resolveSpiralDayCutoff(api: NautilusSpiralApiLike): number {
  try {
    if (typeof api.dayCutoff === "function") {
      const c = Number(api.dayCutoff());
      if (Number.isFinite(c)) return c;
    }
    const cfgCutoff = Number(api.getConfig?.()?.dayCutoff);
    if (Number.isFinite(cfgCutoff)) return cfgCutoff;
  } catch {
    // fallback
  }
  return 0;
}

function resolveSpiralTodayKey(api: NautilusSpiralApiLike): string {
  try {
    const fmt = api.getConfig?.()?.format || "YYYY-MM-DD";
    const t = api.today?.();
    if (typeof t === "string") return t;
    if (t && typeof t.format === "function") return t.format(fmt);
  } catch {
    // fallback
  }
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

class NautilusPomoSettingTab extends PluginSettingTab {
  private plugin: NautilusPomoPlugin;
  private confirmReset = false;

  constructor(app: App, plugin: NautilusPomoPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    this.confirmReset = false;

    const data = this.plugin.getData();

    containerEl.createEl("h2", { text: tr("settingsTitle") });

    new Setting(containerEl)
      .setName(tr("settingDataSource"))
      .setDesc(tr("settingDataSourceDesc"))
      .addDropdown((dd) =>
        dd
          .addOption("standalone", tr("optStandalone"))
          .addOption("spiral-pomodoro", tr("optSpiralPomo"))
          .addOption("spiral-all", tr("optSpiralAll"))
          .setValue(data.settings.dataSource)
          .onChange(async (val) => {
            const prev = data.settings.dataSource;
            const next = val as DataSourceMode;
            data.settings.dataSource = next;
            if (prev === "spiral-pomodoro" && next === "spiral-all" && data.state.spiralSync.baselineInitialized) {
              const api = getNautilusSpiralApi(this.app);
              if (api) {
                data.state.spiralSync = syncWorkLogBaseline(
                  api.getState?.(),
                  resolveSpiralDayCutoff(api),
                  data.state.spiralSync,
                );
              }
            }
            await this.plugin.saveAndRefresh();
            if (next !== "standalone") {
              await this.plugin.syncSpiralNow(false);
            }
            this.display();
          }),
      );

    if (data.settings.dataSource !== "standalone") {
      if (this.plugin.isSpiralLinked()) {
        new Setting(containerEl)
          .setName(tr("settingImportToday"))
          .setDesc(tr("settingImportTodayDesc"))
          .addButton((btn) =>
            btn.setButtonText(tr("btnImportToday")).onClick(async () => {
              await this.plugin.importSpiralToday();
            }),
          );
      }

      new Setting(containerEl)
        .setName(tr("settingSpiralMainlineBonus"))
        .setDesc(tr("settingSpiralMainlineBonusDesc"))
        .addToggle((tog) =>
          tog.setValue(data.settings.spiralMainlineBonus).onChange(async (val) => {
            data.settings.spiralMainlineBonus = val;
            await this.plugin.saveAndRefresh();
          }),
        );

      new Setting(containerEl)
        .setName(tr("settingSpiralAutoBreak"))
        .setDesc(tr("settingSpiralAutoBreakDesc"))
        .addToggle((tog) =>
          tog.setValue(data.settings.spiralAutoBreak).onChange(async (val) => {
            data.settings.spiralAutoBreak = val;
            await this.plugin.saveAndRefresh();
          }),
        );
    }

    new Setting(containerEl)
      .setName(tr("settingGameMode"))
      .setDesc(tr("settingGameModeDesc"))
      .addDropdown((dd) =>
        dd
          .addOption("balanced", tr("optBalanced"))
          .addOption("classic", tr("optClassic"))
          .setValue(data.settings.gameMode)
          .onChange(async (val) => {
            data.settings.gameMode = val as GameMode;
            await this.plugin.saveAndRefresh();
          }),
      );

    new Setting(containerEl)
      .setName(tr("settingRankTheme"))
      .setDesc(tr("settingRankThemeDesc"))
      .addDropdown((dd) =>
        dd
          .addOption("classic", tr("optThemeClassic"))
          .addOption("minimalist", tr("optThemeMinimalist"))
          .setValue(data.settings.rankTheme)
          .onChange(async (val) => {
            data.settings.rankTheme = val as RankThemeId;
            await this.plugin.saveAndRefresh();
          }),
      );

    new Setting(containerEl)
      .setName(tr("settingWorkMin"))
      .addText((txt) =>
        txt
          .setValue(String(data.settings.workMinutes))
          .onChange(async (val) => {
            const trimmed = val.trim();
            if (!/^\d+$/.test(trimmed)) return;
            const parsed = Number(trimmed);
            if (!Number.isFinite(parsed) || parsed < 1) return;
            const n = Math.min(240, Math.round(parsed));
            await this.plugin.updateDurations(n, data.settings.breakMinutes);
          }),
      );

    new Setting(containerEl)
      .setName(tr("settingBreakMin"))
      .addText((txt) =>
        txt
          .setValue(String(data.settings.breakMinutes))
          .onChange(async (val) => {
            const trimmed = val.trim();
            if (!/^\d+$/.test(trimmed)) return;
            const parsed = Number(trimmed);
            if (!Number.isFinite(parsed) || parsed < 1) return;
            const n = Math.min(120, Math.round(parsed));
            await this.plugin.updateDurations(data.settings.workMinutes, n);
          }),
      );

    new Setting(containerEl)
      .setName(tr("settingSound"))
      .setDesc(tr("settingSoundDesc"))
      .addToggle((tog) =>
        tog.setValue(data.settings.soundEnabled).onChange(async (val) => {
          data.settings.soundEnabled = val;
          await this.plugin.saveAndRefresh();
        }),
      );

    new Setting(containerEl)
      .setName(tr("settingSoundVolume"))
      .setDesc(tr("settingSoundVolumeDesc"))
      .addSlider((sl) =>
        sl
          .setLimits(0, 100, 5)
          .setValue(data.settings.soundVolume)
          .setDynamicTooltip()
          .onChange(async (val) => {
            data.settings.soundVolume = val;
            await this.plugin.saveAndRefresh();
          }),
      );

    new Setting(containerEl)
      .setName(tr("settingSoundProfile"))
      .setDesc(tr("settingSoundProfileDesc"))
      .addDropdown((dd) =>
        dd
          .addOption("soft", tr("optProfileSoft"))
          .addOption("arcade", tr("optProfileArcade"))
          .setValue(data.settings.soundProfile)
          .onChange(async (val) => {
            data.settings.soundProfile = val as SoundProfile;
            await this.plugin.saveAndRefresh();
          }),
      );

    new Setting(containerEl)
      .setName(tr("settingCustomSoundFolder"))
      .setDesc(tr("settingCustomSoundFolderDesc"))
      .addText((txt) =>
        txt
          .setPlaceholder("Assets/PomoSounds")
          .setValue(data.settings.customSoundFolder)
          .onChange(async (val) => {
            data.settings.customSoundFolder = val.trim().replace(/\/+$/, "");
            configureCustomSoundFolder(this.app, data.settings.customSoundFolder);
            await this.plugin.saveAndRefresh();
          }),
      );

    new Setting(containerEl)
      .setName(tr("settingDesktopNotify"))
      .setDesc(tr("settingDesktopNotifyDesc"))
      .addToggle((tog) =>
        tog.setValue(data.settings.desktopNotifications).onChange(async (val) => {
          data.settings.desktopNotifications = val;
          if (val) requestDesktopNotificationPermissionIfNeeded(true);
          await this.plugin.saveAndRefresh();
        }),
      );

    new Setting(containerEl)
      .setName(tr("settingShowRank"))
      .setDesc(tr("settingShowRankDesc"))
      .addToggle((tog) =>
        tog.setValue(data.settings.showRankInStatusBar).onChange(async (val) => {
          data.settings.showRankInStatusBar = val;
          await this.plugin.saveAndRefresh();
        }),
      );

    new Setting(containerEl)
      .setName(tr("settingFloatingWidget"))
      .setDesc(tr("settingFloatingWidgetDesc"))
      .addToggle((tog) =>
        tog.setValue(data.settings.floatingWidget).onChange(async (val) => {
          data.settings.floatingWidget = val;
          this.plugin.syncFloatingPill();
          await this.plugin.saveAndRefresh();
        }),
      );

    new Setting(containerEl)
      .setName(tr("settingWriteDailyNote"))
      .setDesc(tr("settingWriteDailyNoteDesc"))
      .addToggle((tog) =>
        tog.setValue(data.settings.writeToDailyNote).onChange(async (val) => {
          data.settings.writeToDailyNote = val;
          await this.plugin.saveAndRefresh();
        }),
      );

    new Setting(containerEl)
      .setName(tr("settingResetData"))
      .setDesc(tr("settingResetDataDesc"))
      .addButton((btn) => {
        btn
          .setWarning()
          .setButtonText(tr("btnResetData"))
          .onClick(async () => {
            if (!this.confirmReset) {
              this.confirmReset = true;
              btn.setButtonText(tr("btnResetConfirm"));
              return;
            }
            this.confirmReset = false;
            await this.plugin.resetSaveData();
            new Notice(tr("resetDoneNotice"));
            this.display();
          });
      });
  }
}
