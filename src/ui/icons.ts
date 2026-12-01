import { setIcon } from "obsidian";

const SVG_NS = "http://www.w3.org/2000/svg";

export function attachLucide(parent: HTMLElement, iconName: string, cls = "np-lucide"): HTMLElement {
  const span = parent.createSpan({ cls });
  setIcon(span, iconName);
  return span;
}

export function createCoinSvg(size = 13): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", "np-svg-coin");

  const outer = document.createElementNS(SVG_NS, "circle");
  outer.setAttribute("cx", "8");
  outer.setAttribute("cy", "8");
  outer.setAttribute("r", "6.8");
  outer.setAttribute("fill", "#f7cf68");
  outer.setAttribute("stroke", "#d4961a");
  outer.setAttribute("stroke-width", "1.4");
  svg.appendChild(outer);

  const inner = document.createElementNS(SVG_NS, "circle");
  inner.setAttribute("cx", "8");
  inner.setAttribute("cy", "8");
  inner.setAttribute("r", "4.3");
  inner.setAttribute("fill", "none");
  inner.setAttribute("stroke", "#d4961a");
  inner.setAttribute("stroke-width", "0.9");
  inner.setAttribute("opacity", "0.65");
  svg.appendChild(inner);

  const highlight = document.createElementNS(SVG_NS, "path");
  highlight.setAttribute("d", "M5.3 5.2 A4 4 0 0 1 10.6 4.8");
  highlight.setAttribute("fill", "none");
  highlight.setAttribute("stroke", "#fff8dc");
  highlight.setAttribute("stroke-width", "1.1");
  highlight.setAttribute("stroke-linecap", "round");
  svg.appendChild(highlight);

  return svg;
}

export function createCrownSvg(size = 13): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", "np-svg-crown");

  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", "M2 12.2L1.5 5.2L5.1 8L8 3.3L10.9 8L14.5 5.2L14 12.2Z");
  path.setAttribute("fill", "#f5b82e");
  path.setAttribute("stroke", "#c28408");
  path.setAttribute("stroke-width", "1.1");
  path.setAttribute("stroke-linejoin", "round");
  svg.appendChild(path);

  const base = document.createElementNS(SVG_NS, "rect");
  base.setAttribute("x", "2.4");
  base.setAttribute("y", "12.6");
  base.setAttribute("width", "11.2");
  base.setAttribute("height", "1.5");
  base.setAttribute("rx", "0.6");
  base.setAttribute("fill", "#d99b10");
  svg.appendChild(base);

  return svg;
}

export function createRankCrestSvg(tierIndex: number, color: string, size = 16): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", "np-svg-crest");

  const makeEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>) => {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    svg.appendChild(el);
    return el;
  };

  switch (tierIndex) {
    case 0: // Chevron
      makeEl("path", {
        d: "M3.5 9.5L8 4.5L12.5 9.5",
        fill: "none",
        stroke: color,
        "stroke-width": "1.9",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
      makeEl("path", {
        d: "M5 12.2L8 9L11 12.2",
        fill: "none",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: "0.65",
      });
      break;
    case 1: // Shield
      makeEl("path", {
        d: "M8 2L13 4V8.2C13 11.2 10.9 13.4 8 14.3C5.1 13.4 3 11.2 3 8.2V4L8 2Z",
        fill: color,
        "fill-opacity": "0.18",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linejoin": "round",
      });
      break;
    case 2: // Diamond
      makeEl("polygon", {
        points: "8,1.8 14,8 8,14.2 2,8",
        fill: color,
        "fill-opacity": "0.2",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linejoin": "round",
      });
      makeEl("circle", { cx: "8", cy: "8", r: "1.6", fill: color });
      break;
    case 3: // 4-point star
      makeEl("path", {
        d: "M8 1.5L9.8 6.2L14.5 8L9.8 9.8L8 14.5L6.2 9.8L1.5 8L6.2 6.2Z",
        fill: color,
        "fill-opacity": "0.22",
        stroke: color,
        "stroke-width": "1.4",
        "stroke-linejoin": "round",
      });
      break;
    case 4: // Hexagon
      makeEl("polygon", {
        points: "8,1.8 13.4,4.9 13.4,11.1 8,14.2 2.6,11.1 2.6,4.9",
        fill: color,
        "fill-opacity": "0.2",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linejoin": "round",
      });
      makeEl("polygon", {
        points: "8,4.6 10.8,8 8,11.4 5.2,8",
        fill: color,
        "fill-opacity": "0.75",
      });
      break;
    case 5: // Prism
      makeEl("polygon", {
        points: "8,1.8 14,12.8 2,12.8",
        fill: color,
        "fill-opacity": "0.22",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linejoin": "round",
      });
      makeEl("line", {
        x1: "8",
        y1: "2",
        x2: "8",
        y2: "12.8",
        stroke: color,
        "stroke-width": "1.2",
        opacity: "0.7",
      });
      break;
    case 6: // Sunburst
      makeEl("circle", {
        cx: "8",
        cy: "8",
        r: "3.4",
        fill: color,
        "fill-opacity": "0.28",
        stroke: color,
        "stroke-width": "1.5",
      });
      makeEl("path", {
        d: "M8 1.4V3.1M8 12.9V14.6M1.4 8H3.1M12.9 8H14.6M3.3 3.3L4.5 4.5M11.5 11.5L12.7 12.7M12.7 3.3L11.5 4.5M4.5 11.5L3.3 12.7",
        stroke: color,
        "stroke-width": "1.4",
        "stroke-linecap": "round",
      });
      break;
    default: // Crown crest (tier 7)
      makeEl("path", {
        d: "M2.2 12L1.8 5L5.2 7.8L8 3L10.8 7.8L14.2 5L13.8 12Z",
        fill: color,
        "fill-opacity": "0.3",
        stroke: color,
        "stroke-width": "1.4",
        "stroke-linejoin": "round",
      });
      makeEl("line", {
        x1: "2.5",
        y1: "13.5",
        x2: "13.5",
        y2: "13.5",
        stroke: color,
        "stroke-width": "1.5",
        "stroke-linecap": "round",
      });
      break;
  }

  return svg;
}

export function createGripSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 8 14");
  svg.setAttribute("width", "7");
  svg.setAttribute("height", "12");
  svg.setAttribute("class", "np-svg-grip");

  for (const cx of [2, 6]) {
    for (const cy of [3, 7, 11]) {
      const dot = document.createElementNS(SVG_NS, "circle");
      dot.setAttribute("cx", String(cx));
      dot.setAttribute("cy", String(cy));
      dot.setAttribute("r", "1");
      dot.setAttribute("fill", "currentColor");
      svg.appendChild(dot);
    }
  }
  return svg;
}
