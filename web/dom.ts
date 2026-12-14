type Child = Node | string;

/** Builds an element. Text is always set as text, never parsed as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

export type Column<T> = { head: string; cell: (row: T) => Child; className?: string };

export function table<T>(caption: string, columns: Column<T>[], rows: T[]): HTMLElement {
  const cls = (c: Column<T>): Record<string, string> => (c.className ? { class: c.className } : {});
  return el(
    "div",
    { class: "scroll", tabindex: "0", role: "region", "aria-label": caption },
    el(
      "table",
      {},
      el("caption", {}, caption),
      el(
        "thead",
        {},
        el("tr", {}, ...columns.map((c) => el("th", { scope: "col", ...cls(c) }, c.head))),
      ),
      el(
        "tbody",
        {},
        ...rows.map((row) => el("tr", {}, ...columns.map((c) => el("td", cls(c), c.cell(row))))),
      ),
    ),
  );
}
