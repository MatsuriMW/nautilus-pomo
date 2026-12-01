import type { RollRecord } from "../types.ts";

const SVG_NS = "http://www.w3.org/2000/svg";

export function renderLeverageTrendSvg(container: HTMLElement, historyNewestFirst: RollRecord[]): void {
  container.empty();
  container.addClass("np-trend-wrap");

  const recent = historyNewestFirst.slice(0, 30).reverse();

  const W = 440;
  const H = 140;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 14;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const yMap = (mult: number): number => {
    const clamped = Math.max(-4, Math.min(4, mult));
    const ratio = (4 - clamped) / 8;
    return padT + ratio * plotH;
  };
  const yZero = yMap(0);

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "np-trend-svg");

  // Defs for dual-color positive/negative area fills
  const uid = Math.random().toString(36).slice(2, 8);
  const defs = document.createElementNS(SVG_NS, "defs");

  const posGrad = document.createElementNS(SVG_NS, "linearGradient");
  posGrad.setAttribute("id", `np-pos-grad-${uid}`);
  posGrad.setAttribute("x1", "0");
  posGrad.setAttribute("y1", "0");
  posGrad.setAttribute("x2", "0");
  posGrad.setAttribute("y2", "1");
  posGrad.appendChild(makeStop("0%", "#22c55e", "0.28"));
  posGrad.appendChild(makeStop("100%", "#22c55e", "0.02"));
  defs.appendChild(posGrad);

  const negGrad = document.createElementNS(SVG_NS, "linearGradient");
  negGrad.setAttribute("id", `np-neg-grad-${uid}`);
  negGrad.setAttribute("x1", "0");
  negGrad.setAttribute("y1", "0");
  negGrad.setAttribute("x2", "0");
  negGrad.setAttribute("y2", "1");
  negGrad.appendChild(makeStop("0%", "#ef4444", "0.02"));
  negGrad.appendChild(makeStop("100%", "#ef4444", "0.28"));
  defs.appendChild(negGrad);

  const clipPos = document.createElementNS(SVG_NS, "clipPath");
  clipPos.setAttribute("id", `np-clip-pos-${uid}`);
  clipPos.appendChild(makeRect(padL, padT, plotW, yZero - padT));
  defs.appendChild(clipPos);

  const clipNeg = document.createElementNS(SVG_NS, "clipPath");
  clipNeg.setAttribute("id", `np-clip-neg-${uid}`);
  clipNeg.appendChild(makeRect(padL, yZero, plotW, H - padB - yZero));
  defs.appendChild(clipNeg);

  svg.appendChild(defs);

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

  const tooltip = container.createDiv({ cls: "np-chart-tooltip" });
  tooltip.hide();

  if (recent.length > 0) {
    const stepX = recent.length === 1 ? 0 : plotW / (recent.length - 1);
    const points = recent.map((rec, i) => ({
      x: recent.length === 1 ? padL + plotW / 2 : padL + i * stepX,
      y: yMap(rec.multiplier),
      rec,
    }));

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
      const firstX = points[0].x.toFixed(1);
      const lastX = points[points.length - 1].x.toFixed(1);
      const lineSegs = points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
      const areaD = `M ${firstX} ${yZero.toFixed(1)} ${lineSegs} L ${lastX} ${yZero.toFixed(1)} Z`;

      const areaPos = document.createElementNS(SVG_NS, "path");
      areaPos.setAttribute("d", areaD);
      areaPos.setAttribute("fill", `url(#np-pos-grad-${uid})`);
      areaPos.setAttribute("clip-path", `url(#np-clip-pos-${uid})`);
      svg.appendChild(areaPos);

      const areaNeg = document.createElementNS(SVG_NS, "path");
      areaNeg.setAttribute("d", areaD);
      areaNeg.setAttribute("fill", `url(#np-neg-grad-${uid})`);
      areaNeg.setAttribute("clip-path", `url(#np-clip-neg-${uid})`);
      svg.appendChild(areaNeg);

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
      circle.setAttribute("r", Math.abs(pt.rec.multiplier) >= 4 || points.length <= 12 ? "3.2" : "2.4");
      circle.setAttribute("class", pt.rec.multiplier >= 0 ? "np-trend-dot-pos" : "np-trend-dot-neg");
      svg.appendChild(circle);

      // Larger transparent hit target for instant hover feedback
      const hit = document.createElementNS(SVG_NS, "circle");
      hit.setAttribute("cx", pt.x.toFixed(1));
      hit.setAttribute("cy", pt.y.toFixed(1));
      hit.setAttribute("r", "8");
      hit.setAttribute("fill", "transparent");
      hit.setAttribute("class", "np-trend-hit");

      const showTip = () => {
        const sign = pt.rec.appliedDelta >= 0 ? "+" : "";
        const multSign = pt.rec.multiplier > 0 ? "+" : "";
        tooltip.setText(
          `#${pt.rec.roll} (${multSign}${pt.rec.multiplier}x) · Bet ${pt.rec.bet} → ${sign}${pt.rec.appliedDelta}`,
        );
        tooltip.toggleClass("is-pos", pt.rec.appliedDelta >= 0);
        tooltip.toggleClass("is-neg", pt.rec.appliedDelta < 0);
        const pctX = Math.min(82, Math.max(18, (pt.x / W) * 100));
        const pctY = Math.max(8, (pt.y / H) * 100 - 18);
        tooltip.setCssStyles({
          left: `${pctX.toFixed(1)}%`,
          top: `${pctY.toFixed(1)}%`,
        });
        tooltip.show();
      };

      hit.addEventListener("mouseenter", showTip);
      hit.addEventListener("mousemove", showTip);
      hit.addEventListener("mouseleave", () => tooltip.hide());
      svg.appendChild(hit);
    }
  }

  container.appendChild(svg);
}

function makeStop(offset: string, color: string, opacity: string): SVGStopElement {
  const stop = document.createElementNS(SVG_NS, "stop");
  stop.setAttribute("offset", offset);
  stop.setAttribute("stop-color", color);
  stop.setAttribute("stop-opacity", opacity);
  return stop;
}

function makeRect(x: number, y: number, w: number, h: number): SVGRectElement {
  const rect = document.createElementNS(SVG_NS, "rect");
  rect.setAttribute("x", String(x));
  rect.setAttribute("y", String(y));
  rect.setAttribute("width", String(Math.max(0, w)));
  rect.setAttribute("height", String(Math.max(0, h)));
  return rect;
}
