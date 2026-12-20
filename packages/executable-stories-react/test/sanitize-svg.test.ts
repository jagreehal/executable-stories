import { describe, expect, it } from "vitest";
import { sanitizeDiagramMarkup } from "../src/components/doc/sanitize-svg";

describe("sanitizeDiagramMarkup", () => {
  it("keeps the drawing and its JSON steps", () => {
    const html =
      '<svg><g><rect width="4"></rect><text>Cart</text></g></svg><script type="application/json">{"steps":[]}</script>';

    expect(sanitizeDiagramMarkup(html)).toBe(html);
  });

  it("drops anything that could run or fetch", () => {
    const out = sanitizeDiagramMarkup(
      '<svg><g onclick="alert(1)"><a href="javascript:alert(2)"><text>x</text></a>' +
        '<foreignObject><img src="x" onerror="alert(3)"></foreignObject><use href="https://evil.test/#a"></use></g></svg>' +
        '<script>alert(4)</script><script type="module">alert(5)</script>',
    );

    expect(out).toBe("<svg><g></g></svg>");
  });

  it("keeps local paint references and drops remote ones", () => {
    const out = sanitizeDiagramMarkup(
      '<svg><path style="fill:#0f0" marker-end="url(#arrow)"></path>' +
        '<rect fill="url(https://evil.test/p.svg#x)" style="background:url(//evil.test/a.png)" filter="url(#f)"></rect></svg>',
    );

    expect(out).toBe('<svg><path style="fill:#0f0" marker-end="url(#arrow)"></path><rect></rect></svg>');
  });

  it("drops CSS that reaches a resource another way", () => {
    const out = sanitizeDiagramMarkup(
      '<svg style="max-width:100%;--_bg:var(--ondine-bg,#fff)">' +
        String.raw`<rect style="background:u\72 l(//evil.test/a.png)"></rect>` +
        "<rect style=\"background:image-set('//evil.test/a.png' 1x)\"></rect>" +
        '<g transform="translate(4, 8) scale(2)" stroke-width="calc(var(--w) * 2)"></g></svg>',
    );

    expect(out).toBe(
      '<svg style="max-width:100%;--_bg:var(--ondine-bg,#fff)"><rect></rect><rect></rect><g transform="translate(4, 8) scale(2)" stroke-width="calc(var(--w) * 2)"></g></svg>',
    );
  });
});
