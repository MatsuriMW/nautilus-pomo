import type { RollRecord } from "../types.ts";

const SVG_NS = "http://www.w3.org/2000/svg";

export function renderLeverageTrendSvg(container: HTMLElement, historyNewestFirst: RollRecord[]): void {
  container.empty();

  // Chronological order (oldest -> newest), capped at 30 points
  const recent = historyNewestFirst.slice(0, 30).reverse();

  const W = 440;
  const H = 132;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 14;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "np-trend-svg");

  const yMap = (mult: number): number => {
    const clamped = Math.max(-4, Math.min(4, mult));
    const ratio = (4 - clamped) / 8;
    return padT + ratio * plotH;
  };

  const yLevels: Array<{ val: number; label: string; isZero?: boolean }> = [
    { val: 4, label: "+4x" },
    { val: 2, label: "+2x" },
    { val: 0, label: "0x", isZero: true },
    { val: -2, label: "-2x" },
    { val: -4, label: "-4x" },
  ];

  for (const lvl of yLevels) {
    const y = yMap(lvl.val);
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("x1", String(padL));
    line.setAttribute("x2", String(W - padR));
    line.setAttribute("y1", y.toFixed(1));
    line.setAttribute("y2", y.toFixed(1));
    line.setAttribute("class", lvl.isZero ? "np-trend-zero" : "np-trend-grid");
    svg.appendChild(line);

    const text = document.createElementNS(SVG_NS, "text");
    text.setAttribute("x", String(padL - 6));
    text.setAttribute("y", (y + 3.5).toFixed(1));
    text.setAttribute("text-anchor", "end");
    text.setAttribute("class", "np-trend-axis-label");
    text.textContent = lvl.label;
    svg.appendChild(text);
  }

  if (recent.length > 0) {
    const stepX = recent.length === 1 ? 0 : plotW / (recent.length - 1);
    const points: Array<{ x: number; y: number; rec: RollRecord }> = recent.map((rec, i) => ({
      x: recent.length === 1 ? padL + plotW / 2 : padL + i * stepX,
      y: yMap(rec.multiplier),
      rec,
    }));

    // Vertical faint ticks
    for (const pt of points) {
      const vline = document.createElementNS(SVG_NS, "line");
      vline.setAttribute("x1", pt.x.toFixed(1));
      vline.setAttribute("x2", pt.x.toFixed(1));
      vline.setAttribute("y1", String(padT));
      vline.setAttribute("y2", String(H - padB));
      vline.setAttribute("class", "np-trend-vgrid");
      svg.appendChild(vline);
    }

    if (points.length >= 2) {
      const poly = document.createElementNS(SVG_NS, "polyline");
      poly.setAttribute(
        "points",
        points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "),
      );
      poly.setAttribute("class", "np-trend-line");
      svg.appendChild(poly);
    }

    for (const pt of points) {
      const circle = document.createElementNS(SVG_NS, "circle");
      circle.setAttribute("cx", pt.x.toFixed(1));
      circle.setAttribute("cy", pt.y.toFixed(1));
      circle.setAttribute("r", Math.abs(pt.rec.multiplier) >= 4 || points.length <= 12 ? "3.2" : "2.2");
      circle.setAttribute("class", pt.rec.multiplier >= 0 ? "np-trend-dot-pos" : "np-trend-dot-neg");
      const title = document.createElementNS(SVG_NS, "title");
      const sign = pt.rec.appliedDelta >= 0 ? "+" : "";
      title.textContent = `Roll ${pt.rec.roll} (${pt.rec.multiplier > 0 ? "+" : ""}${pt.rec.multiplier}x) · Bet ${pt.rec.bet} → ${sign}${pt.rec.appliedDelta}`;
      circle.appendChild(title);
      svg.appendChild(circle);
    }
  }

  container.appendChild(svg);
}
