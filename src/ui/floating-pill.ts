import { formatCountdown } from "../engine/timer.ts";
import type { FloatingPos, PomoGameData, TimerPhase, TimerStatus } from "../types.ts";
import { attachLucide, createCoinSvg, createGripSvg } from "./icons.ts";

const SVG_NS = "http://www.w3.org/2000/svg";
const RING_R = 6;
const RING_CIRC = 2 * Math.PI * RING_R;

export interface FloatingPillHandlers {
  onToggleStartPause: () => void;
  onSwitchPhase: () => void;
  onReset: () => void;
  onOpenModal: () => void;
  onClose: () => void;
  onSavePosition: (pos: FloatingPos) => void;
}

export interface FloatingPillViewState {
  phase: TimerPhase;
  status: TimerStatus;
  remainingMs: number;
  progress: number;
  taskLabel: string;
}

export class PomoFloatingPill {
  private el: HTMLElement;
  private ringProgressEl: SVGCircleElement;
  private timeEl: HTMLElement;
  private taskEl: HTMLElement;
  private coinTextEl: HTMLElement;
  private closeBtn: HTMLElement;
  private handlers: FloatingPillHandlers;
  private pulseTimer: number | null = null;
  private dragging = false;
  private didMove = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private origLeft = 0;
  private origTop = 0;
  private onResizeBound: () => void;

  constructor(pos: FloatingPos | null, handlers: FloatingPillHandlers) {
    this.handlers = handlers;

    this.el = document.body.createDiv({ cls: "np-floating-pill" });
    this.applyPosition(pos);

    const grip = this.el.createSpan({ cls: "np-float-grip" });
    grip.appendChild(createGripSvg());

    const timerGroup = this.el.createSpan({ cls: "np-float-timer" });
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
    timerGroup.appendChild(svg);

    this.timeEl = timerGroup.createSpan({ cls: "np-status-time", text: "25:00" });
    this.taskEl = this.el.createSpan({ cls: "np-float-task", text: "" });
    this.taskEl.hide();

    const metaGroup = this.el.createSpan({ cls: "np-status-meta np-coin-inline" });
    metaGroup.appendChild(createCoinSvg(12));
    this.coinTextEl = metaGroup.createSpan({ cls: "np-status-coins", text: "0" });

    this.closeBtn = this.el.createEl("button", { cls: "np-float-close" });
    attachLucide(this.closeBtn, "x", "np-lucide-xs");
    this.closeBtn.addEventListener("pointerdown", (evt: PointerEvent) => {
      evt.stopPropagation();
    });
    this.closeBtn.addEventListener("click", (evt: MouseEvent) => {
      evt.preventDefault();
      evt.stopPropagation();
      this.handlers.onClose();
    });

    this.el.addEventListener("pointerdown", (evt: PointerEvent) => {
      if (evt.button !== 0 || this.closeBtn.contains(evt.target as Node)) return;
      this.dragging = true;
      this.didMove = false;
      this.dragStartX = evt.clientX;
      this.dragStartY = evt.clientY;
      const rect = this.el.getBoundingClientRect();
      this.origLeft = rect.left;
      this.origTop = rect.top;
      this.el.setPointerCapture(evt.pointerId);
    });

    this.el.addEventListener("pointermove", (evt: PointerEvent) => {
      if (!this.dragging) return;
      const dx = evt.clientX - this.dragStartX;
      const dy = evt.clientY - this.dragStartY;
      if (!this.didMove && Math.hypot(dx, dy) < 5) return;
      this.didMove = true;
      this.applyClampedCoords(this.origLeft + dx, this.origTop + dy);
    });

    this.el.addEventListener("pointerup", (evt: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      try {
        this.el.releasePointerCapture(evt.pointerId);
      } catch {
        // ignore
      }
      if (this.didMove) {
        const rect = this.el.getBoundingClientRect();
        this.handlers.onSavePosition({ x: Math.round(rect.left), y: Math.round(rect.top) });
        return;
      }

      this.clearCompletePulse();
      if (evt.metaKey || evt.ctrlKey || metaGroup.contains(evt.target as Node)) {
        this.handlers.onOpenModal();
      } else if (evt.shiftKey) {
        this.handlers.onReset();
      } else {
        this.handlers.onToggleStartPause();
      }
    });

    this.el.addEventListener("contextmenu", (evt: MouseEvent) => {
      evt.preventDefault();
      this.clearCompletePulse();
      if (evt.ctrlKey || evt.metaKey) {
        this.handlers.onOpenModal();
      } else {
        this.handlers.onSwitchPhase();
      }
    });

    this.onResizeBound = () => {
      const rect = this.el.getBoundingClientRect();
      this.applyClampedCoords(rect.left, rect.top);
    };
    window.addEventListener("resize", this.onResizeBound);
  }

  update(data: PomoGameData, view: FloatingPillViewState): void {
    const dashOffset = RING_CIRC * (1 - Math.min(1, Math.max(0, view.progress)));
    this.ringProgressEl.setAttribute("stroke-dashoffset", dashOffset.toFixed(2));
    this.el.toggleClass("is-running", view.status === "running");
    this.el.toggleClass("is-paused", view.status === "paused");
    this.el.toggleClass("is-break", view.phase === "break");

    this.timeEl.setText(formatCountdown(view.remainingMs));
    this.coinTextEl.setText(String(data.state.coins));

    const cleanTask = view.taskLabel.trim();
    if (cleanTask) {
      this.taskEl.setText(cleanTask.length > 16 ? `${cleanTask.slice(0, 15)}…` : cleanTask);
      this.taskEl.show();
    } else {
      this.taskEl.hide();
    }

    // Re-clamp horizontal/vertical bounds after content width changes
    const curLeft = parseFloat(this.el.style.left);
    const curTop = parseFloat(this.el.style.top);
    if (Number.isFinite(curLeft) && Number.isFinite(curTop)) {
      this.applyClampedCoords(curLeft, curTop);
    }
  }

  triggerCompletePulse(): void {
    this.clearCompletePulse();
    this.el.addClass("is-done-pulse");
    this.pulseTimer = window.setTimeout(() => {
      this.clearCompletePulse();
    }, 6000);
  }

  clearCompletePulse(): void {
    if (this.pulseTimer !== null) {
      window.clearTimeout(this.pulseTimer);
      this.pulseTimer = null;
    }
    this.el.removeClass("is-done-pulse");
  }

  destroy(): void {
    this.clearCompletePulse();
    window.removeEventListener("resize", this.onResizeBound);
    this.el.remove();
  }

  private applyPosition(pos: FloatingPos | null): void {
    if (pos) {
      this.applyClampedCoords(pos.x, pos.y);
    } else {
      const defaultX = Math.max(16, window.innerWidth - 230);
      const defaultY = 48;
      this.applyClampedCoords(defaultX, defaultY);
    }
  }

  private applyClampedCoords(x: number, y: number): void {
    const maxX = Math.max(8, window.innerWidth - (this.el.offsetWidth || 180) - 8);
    const maxY = Math.max(8, window.innerHeight - (this.el.offsetHeight || 36) - 8);
    const cx = Math.min(maxX, Math.max(8, Math.round(x)));
    const cy = Math.min(maxY, Math.max(8, Math.round(y)));
    this.el.style.left = `${cx}px`;
    this.el.style.top = `${cy}px`;
  }
}
