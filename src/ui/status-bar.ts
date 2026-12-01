import { formatCountdown } from "../engine/timer.ts";
import { formatRankLabel, resolveRank } from "../engine/ranks.ts";
import { isZhLocale, tr } from "../i18n.ts";
import type { PomoGameData, TimerPhase, TimerStatus } from "../types.ts";
import { createCoinSvg, createCrownSvg, createRankCrestSvg } from "./icons.ts";

const SVG_NS = "http://www.w3.org/2000/svg";
const RING_R = 6;
const RING_CIRC = 2 * Math.PI * RING_R;

export interface StatusBarViewState {
  phase: TimerPhase;
  status: TimerStatus;
  remainingMs: number;
  progress: number;
  isSpiralLinked: boolean;
}

export interface StatusBarHandlers {
  onToggleStartPause: () => void;
  onSwitchPhase: () => void;
  onReset: () => void;
  onOpenModal: () => void;
}

export class PomoStatusBar {
  private rootEl: HTMLElement;
  private ringProgressEl: SVGCircleElement;
  private timeEl: HTMLElement;
  private coinTextEl: HTMLElement;
  private rankEl: HTMLElement;
  private tooltipAttached = false;
  private pulseTimer: number | null = null;
  private lastCrestSig = "";

  constructor(containerEl: HTMLElement, handlers: StatusBarHandlers) {
    this.rootEl = containerEl;
    this.rootEl.addClass("np-status-pill");

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("class", "np-status-ring");

    const bgCircle = document.createElementNS(SVG_NS, "circle");
    bgCircle.setAttribute("cx", "8");
    bgCircle.setAttribute("cy", "8");
    bgCircle.setAttribute("r", String(RING_R));
    bgCircle.setAttribute("class", "np-status-ring-bg");
    svg.appendChild(bgCircle);

    this.ringProgressEl = document.createElementNS(SVG_NS, "circle");
    this.ringProgressEl.setAttribute("cx", "8");
    this.ringProgressEl.setAttribute("cy", "8");
    this.ringProgressEl.setAttribute("r", String(RING_R));
    this.ringProgressEl.setAttribute("stroke-dasharray", RING_CIRC.toFixed(2));
    this.ringProgressEl.setAttribute("stroke-dashoffset", RING_CIRC.toFixed(2));
    this.ringProgressEl.setAttribute("class", "np-status-ring-fg");
    svg.appendChild(this.ringProgressEl);

    this.rootEl.appendChild(svg);

    this.timeEl = this.rootEl.createSpan({ cls: "np-status-time", text: "25:00" });
    this.rootEl.createSpan({ cls: "np-status-sep", text: "·" });

    const metaGroup = this.rootEl.createSpan({ cls: "np-status-meta" });
    const coinWrap = metaGroup.createSpan({ cls: "np-coin-inline" });
    coinWrap.appendChild(createCoinSvg(12));
    this.coinTextEl = coinWrap.createSpan({ cls: "np-status-coins", text: "0" });
    this.rankEl = metaGroup.createSpan({ cls: "np-status-rank" });

    metaGroup.addEventListener("click", (evt: MouseEvent) => {
      evt.preventDefault();
      evt.stopPropagation();
      this.clearCompletePulse();
      if (evt.shiftKey) {
        handlers.onReset();
      } else {
        handlers.onOpenModal();
      }
    });

    this.rootEl.addEventListener("click", (evt: MouseEvent) => {
      evt.preventDefault();
      this.clearCompletePulse();
      if (evt.metaKey || evt.ctrlKey) {
        handlers.onOpenModal();
      } else if (evt.shiftKey) {
        handlers.onReset();
      } else {
        handlers.onToggleStartPause();
      }
    });

    this.rootEl.addEventListener("contextmenu", (evt: MouseEvent) => {
      evt.preventDefault();
      this.clearCompletePulse();
      if (evt.ctrlKey || evt.metaKey) {
        handlers.onOpenModal();
      } else {
        handlers.onSwitchPhase();
      }
    });
  }

  triggerCompletePulse(): void {
    this.clearCompletePulse();
    this.rootEl.addClass("is-done-pulse");
    this.pulseTimer = window.setTimeout(() => {
      this.clearCompletePulse();
    }, 6000);
  }

  clearCompletePulse(): void {
    if (this.pulseTimer !== null) {
      window.clearTimeout(this.pulseTimer);
      this.pulseTimer = null;
    }
    this.rootEl.removeClass("is-done-pulse");
  }

  update(data: PomoGameData, view: StatusBarViewState): void {
    const dashOffset = RING_CIRC * (1 - Math.min(1, Math.max(0, view.progress)));
    this.ringProgressEl.setAttribute("stroke-dashoffset", dashOffset.toFixed(2));

    this.rootEl.toggleClass("is-running", view.status === "running");
    this.rootEl.toggleClass("is-paused", view.status === "paused");
    this.rootEl.toggleClass("is-break", view.phase === "break");

    this.timeEl.setText(formatCountdown(view.remainingMs));
    this.coinTextEl.setText(String(data.state.coins));

    if (data.settings.showRankInStatusBar) {
      const rank = resolveRank(data.state.coins, data.settings.rankTheme);
      const label = formatRankLabel(rank, isZhLocale());
      const sig = `${rank.tierIndex}|${rank.color}|${data.state.crowns}`;
      if (sig !== this.lastCrestSig) {
        this.lastCrestSig = sig;
        this.rankEl.empty();
        this.rankEl.appendChild(createRankCrestSvg(rank.tierIndex, rank.color, 13));
        if (data.state.crowns > 0) {
          const crownWrap = this.rankEl.createSpan({ cls: "np-crown-inline" });
          crownWrap.appendChild(createCrownSvg(11));
          crownWrap.createSpan({ text: String(data.state.crowns) });
        }
      }
      this.rankEl.setAttribute("aria-label", label);
      this.rankEl.show();
    } else {
      this.rankEl.hide();
    }

    const tip = view.isSpiralLinked ? tr("statusTooltipSpiral") : tr("statusTooltip");
    if (!this.tooltipAttached || this.rootEl.getAttribute("aria-label") !== tip) {
      this.rootEl.setAttribute("aria-label", tip);
      this.rootEl.setAttribute("title", tip);
      this.tooltipAttached = true;
    }
  }
}
