import { Notice, Plugin, PluginSettingTab, Setting, type App } from "obsidian";
import { appendFocusToDailyNote, formatDailyNoteFocusLine } from "./bridge/daily-note.ts";
import {
  computeSpiralSyncDelta,
  getNautilusSpiralApi,
  importTodayFocus,
  syncWorkLogBaseline,
  type NautilusSpiralApiLike,
} from "./bridge/nautilus-spiral.ts";
import { awardFocus, recordFocusSession } from "./engine/game.ts";
import { PomodoroTimer, type TimerSnapshot } from "./engine/timer.ts";
import { tr } from "./i18n.ts";
import {
  createDefaultData,
  normalizeData,
  type DataSourceMode,
  type GameMode,
  type PomoGameData,
  type RankThemeId,
} from "./types.ts";
import { PomoFloatingPill } from "./ui/floating-pill.ts";
import { PomoGameModal, type GameModalHost } from "./ui/game-modal.ts";
import {
  requestDesktopNotificationPermissionIfNeeded,
  sendDesktopNotification,
} from "./ui/notify.ts";
import { playCompleteSound } from "./ui/sound.ts";
import { PomoStatusBar } from "./ui/status-bar.ts";

export default class NautilusPomoPlugin extends Plugin implements GameModalHost {
  private dataModel: PomoGameData = createDefaultData();
  private timer = new PomodoroTimer(25, 5);
  private statusBar: PomoStatusBar | null = null;
  private floatingPill: PomoFloatingPill | null = null;
  private activeModal: PomoGameModal | null = null;
  private wasSpiralActive = false;

  async onload(): Promise<void> {
    this.dataModel = normalizeData(await this.loadData());
    this.timer.updateDurations(this.dataModel.settings.workMinutes, this.dataModel.settings.breakMinutes);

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

    // 1-second timer & UI tick
    this.registerInterval(
      window.setInterval(() => {
        this.onTick();
      }, 1000),
    );

    // 15-second Spiral sync polling when linked
    this.registerInterval(
      window.setInterval(() => {
        if (this.dataModel.settings.dataSource !== "standalone") {
          void this.syncSpiralNow(false);
        }
      }, 15_000),
    );

    this.app.workspace.onLayoutReady(() => {
      if (this.dataModel.settings.dataSource !== "standalone") {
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
      } else if (!active && typeof api.startPomodoro === "function") {
        void api.startPomodoro(null, null).then(() => this.refreshAllUi());
      }
      return;
    }

    const nextStatus = this.timer.toggleStartPause(Date.now());
    if (nextStatus === "running") {
      requestDesktopNotificationPermissionIfNeeded(this.dataModel.settings.desktopNotifications);
    }
    this.refreshAllUi();
  }

  switchPhase(): void {
    if (this.isSpiralLinked()) {
      this.openGameModal();
      return;
    }
    const partial = this.timer.switchPhase(Date.now());
    if (partial && partial.elapsedMinutes >= 1) {
      const gained = awardFocus(this.dataModel, {
        minutes: partial.elapsedMinutes,
        completedSession: false,
      });
      if (gained > 0) {
        new Notice(tr("partialWorkNotice", { coins: gained }));
        void this.saveData(this.dataModel);
      }
    }
    this.refreshAllUi();
  }

  resetTimer(): void {
    if (this.isSpiralLinked()) return;
    const partial = this.timer.reset(Date.now());
    if (partial && partial.elapsedMinutes >= 1) {
      const gained = awardFocus(this.dataModel, {
        minutes: partial.elapsedMinutes,
        completedSession: false,
      });
      if (gained > 0) {
        new Notice(tr("partialWorkNotice", { coins: gained }));
        void this.saveData(this.dataModel);
      }
    }
    this.refreshAllUi();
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

  async syncSpiralNow(showNotice = false): Promise<number> {
    if (this.dataModel.settings.dataSource === "standalone") return 0;
    const api = getNautilusSpiralApi(this.app);
    if (!api) return 0;

    const mode = this.dataModel.settings.dataSource;
    const state = api.getState?.();
    const dayCutoffHour = resolveSpiralDayCutoff(api);
    const todayKey = resolveSpiralTodayKey(api);
    const needBaseline = !this.dataModel.state.spiralSync.baselineInitialized;

    const delta = computeSpiralSyncDelta({
      mode,
      state,
      dayCutoffHour,
      workMinutes: this.dataModel.settings.workMinutes,
      syncState: this.dataModel.state.spiralSync,
      initializeBaselineOnly: needBaseline,
      todayKey,
    });

    this.dataModel.state.spiralSync = delta.nextSyncState;

    if (delta.coinsDelta > 0 || delta.ticketsDelta > 0 || delta.sessionsDelta > 0) {
      this.dataModel.state.coins += delta.coinsDelta;
      this.dataModel.state.totalFocusCoins += delta.coinsDelta;
      this.dataModel.state.totalFocusMinutes += delta.focusMinutesDelta;
      this.dataModel.state.tickets += delta.ticketsDelta;
      this.dataModel.state.completedSessions += delta.sessionsDelta;
      if (delta.focusMinutesDelta > 0) {
        recordFocusSession(this.dataModel, {
          minutes: delta.focusMinutesDelta,
          completedSession: delta.sessionsDelta > 0,
          label: mode === "spiral-pomodoro" ? "Nautilus Spiral · Pomodoro" : "Nautilus Spiral · Focus",
          source: mode,
        });
      }
      await this.saveAndRefresh();
      if (showNotice) {
        new Notice(tr("syncedNotice", { coins: delta.coinsDelta }));
      }
      return delta.coinsDelta;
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

    const delta = importTodayFocus({
      mode: this.dataModel.settings.dataSource,
      state: api.getState?.(),
      dayCutoffHour: resolveSpiralDayCutoff(api),
      workMinutes: this.dataModel.settings.workMinutes,
      syncState: this.dataModel.state.spiralSync,
      todayKey,
    });

    this.dataModel.state.spiralSync = delta.nextSyncState;
    if (delta.coinsDelta > 0 || delta.ticketsDelta > 0 || delta.sessionsDelta > 0) {
      this.dataModel.state.coins += delta.coinsDelta;
      this.dataModel.state.totalFocusCoins += delta.coinsDelta;
      this.dataModel.state.totalFocusMinutes += delta.focusMinutesDelta;
      this.dataModel.state.tickets += delta.ticketsDelta;
      this.dataModel.state.completedSessions += delta.sessionsDelta;
      if (delta.focusMinutesDelta > 0) {
        recordFocusSession(this.dataModel, {
          minutes: delta.focusMinutesDelta,
          completedSession: delta.sessionsDelta > 0,
          label: "Nautilus Spiral (Today Import)",
          source: this.dataModel.settings.dataSource,
        });
      }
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

  private onTick(): void {
    if (!this.isSpiralLinked()) {
      this.wasSpiralActive = false;
      const nowMs = Date.now();
      const done = this.timer.tick(nowMs);
      if (done) {
        playCompleteSound(this.dataModel.settings.soundEnabled);
        this.statusBar?.triggerCompletePulse();
        this.floatingPill?.triggerCompletePulse();
        if (done.completedPhase === "work") {
          const gained = awardFocus(this.dataModel, {
            minutes: done.elapsedMinutes,
            completedSession: true,
            ts: nowMs,
          });
          const msg = tr("pomoWorkDoneNotice", { coins: gained });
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
          const msg = tr("pomoBreakDoneNotice");
          new Notice(msg, 5000);
          sendDesktopNotification(this.dataModel.settings.desktopNotifications, tr("pluginName"), msg);
        }
      }
    } else {
      const api = getNautilusSpiralApi(this.app);
      const active = Boolean(api?.getPomodoroSummary?.(Date.now()));
      if (this.wasSpiralActive && !active) {
        this.statusBar?.triggerCompletePulse();
        this.floatingPill?.triggerCompletePulse();
        void this.syncSpiralNow(true);
      }
      this.wasSpiralActive = active;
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

    if (data.settings.dataSource !== "standalone" && this.plugin.isSpiralLinked()) {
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
