/** The SVG elements Ondine draws with, plus the JSON script that holds its steps. */
const ALLOWED = new Set([
  "svg",
  "g",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "title",
  "desc",
  "defs",
  "marker",
  "lineargradient",
  "radialgradient",
  "stop",
  "clippath",
  "pattern",
  "script",
]);

/** The attributes Ondine draws with: geometry, paint, text and its own data. No href, src or handler. */
const ATTRIBUTES = new Set([
  "class",
  "id",
  "style",
  "role",
  "xmlns",
  "viewbox",
  "width",
  "height",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "d",
  "points",
  "transform",
  "offset",
  "type",
  "opacity",
  "xml:space",
  "preserveaspectratio",
  "dominant-baseline",
  "alignment-baseline",
]);

/** Paint, text and data attribute families: `fill-opacity`, `font-size`, `data-id`, `aria-label`. */
const FAMILY = /^(?:fill|stroke|font|marker|stop|clip|mask|paint|letter|word|text|data|aria)(?:-|$)/i;

/** CSS and SVG functions that draw. `url()` is allowed only to a `#fragment` in the same document. */
const FUNCTIONS = new Set([
  "var",
  "calc",
  "min",
  "max",
  "clamp",
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "color-mix",
  "translate",
  "rotate",
  "scale",
  "matrix",
  "skewx",
  "skewy",
]);

/**
 * A value that cannot fetch or run anything: no CSS escapes (which could spell
 * `url` another way) and every function call one that only draws.
 */
function safeValue(value: string): boolean {
  if (value.includes("\\")) {
    return false;
  }

  for (const [, name = "", next = ""] of value.matchAll(/([\w-]+)\s*\((?=\s*['"]?(.?))/g)) {
    const fn = name.toLowerCase();

    if (fn === "url" ? next !== "#" : !FUNCTIONS.has(fn)) {
      return false;
    }
  }

  return true;
}

const allowed = (name: string, value: string): boolean =>
  (ATTRIBUTES.has(name.toLowerCase()) || FAMILY.test(name)) && safeValue(value);

/**
 * Keeps only drawing elements and data from compiled diagram markup before it
 * reaches the page. Ondine escapes what it emits; this holds even if a later
 * version does not, since a report renders doc entries it read from disk.
 */
export function sanitizeDiagramMarkup(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = html;

  // A static list, so removing as it goes is safe.
  for (const element of template.content.querySelectorAll("*")) {
    const tag = element.localName.toLowerCase();
    const inert = tag !== "script" || element.getAttribute("type") === "application/json";

    if (!ALLOWED.has(tag) || !inert) {
      element.remove();
      continue;
    }

    for (const name of element.getAttributeNames()) {
      if (!allowed(name, element.getAttribute(name) ?? "")) {
        element.removeAttribute(name);
      }
    }
  }

  return template.innerHTML;
}
