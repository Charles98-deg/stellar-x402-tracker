import { count, type Day } from "./format.js";

const SVG = "http://www.w3.org/2000/svg";

function bar(x: number, y: number, height: number, className: string, label: string): SVGElement {
  const rect = document.createElementNS(SVG, "rect");
  const attributes = { x, y, width: 0.8, height, class: className };
  for (const [name, value] of Object.entries(attributes)) rect.setAttribute(name, String(value));
  const title = document.createElementNS(SVG, "title");
  title.textContent = label;
  rect.append(title);
  return rect;
}

/** Payments per day, organic at the bottom and self-payments stacked above. */
export function dailyChart(days: Day[]): SVGElement {
  const tallest = Math.max(1, ...days.map((d) => d.organic + d.self));
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${days.length} 100`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("class", "chart");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    `Payments per day, ${days.length} days, busiest day ${count(tallest)}`,
  );
  days.forEach((d, i) => {
    const organic = (100 * d.organic) / tallest;
    const self = (100 * d.self) / tallest;
    const label = `${d.day}: ${count(d.organic)} organic, ${count(d.self)} self-payments`;
    svg.append(
      bar(i, 100 - organic, organic, "bar-organic", label),
      bar(i, 100 - organic - self, self, "bar-self", label),
    );
  });
  return svg;
}
