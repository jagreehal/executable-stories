import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReportDocStatechart } from "executable-stories-core";
import { useState } from "react";
import type { ReactNode } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { StatechartView } from "./StatechartView";

const meta: Meta<typeof StatechartView> = {
  title: "Doc/StatechartView",
  component: StatechartView,
};

export default meta;

type Story = StoryObj<typeof StatechartView>;

const entry: ReportDocStatechart = {
  kind: "statechart",
  phase: "static",
  title: "Order lifecycle",
  machine: {
    id: "order",
    initial: "cart",
    states: {
      cart: { on: { SUBMIT: { target: "paying" } } },
      paying: {
        on: { PAID: { target: "confirmed" }, DECLINED: { target: "cart" } },
      },
      confirmed: { type: "final" },
    },
  },
  walkthrough: [
    { event: "SUBMIT", note: "The shopper checks out." },
    { event: "DECLINED", note: "The card is refused, so the cart comes back." },
    { event: "SUBMIT", note: "They try another card." },
    { event: "PAID", note: "The order is confirmed." },
  ],
};

/** The real chart from the CDN. Left out of the test run, which stays off the network. */
export const Live: Story = {
  args: { entry },
  tags: ["!test"],
};

export const LiveWithPlayer: Story = {
  args: { entry: { ...entry, player: true } },
  tags: ["!test"],
};

/** Holds the fake chart's export until a story lets it go. Open unless a story's loader shuts it. */
let gate: Promise<void> = Promise.resolve();
let openGate = (): void => {};

/** Stands in for Autovisualizer: the stories below are about what the report does around it. */
function loadFake(): Promise<void> {
  if (customElements.get("auto-visualizer") === undefined) {
    customElements.define(
      "auto-visualizer",
      class extends HTMLElement {
        toAnimatedSvg = ({ direction }: { direction: string }) =>
          gate.then(
            () =>
              `<svg xmlns="http://www.w3.org/2000/svg" width="${direction === "right" ? 9000 : 80}" height="40"><title>${direction}</title></svg>`,
          );
      },
    );
  }

  return Promise.resolve();
}

/** The default: a picture and the steps as text, with no controls. */
export const ChartAlone: Story = {
  args: { entry, load: loadFake },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const image = await canvas.findByRole("img", { name: "Order lifecycle" });

    // Too wide for the column reading across, so it reads down.
    await expect(decodeURIComponent(image.getAttribute("src") ?? "")).toContain("<title>down</title>");
    await expect(canvas.getByRole("list", { name: "Walkthrough" })).toHaveTextContent("PAID: The order is confirmed.");
    await expect(canvas.queryByRole("button")).toBeNull();
    await waitFor(() => expect(canvasElement.querySelector("auto-visualizer")).toBeNull());
  },
};

export const HandsTheMachineToTheChart: Story = {
  args: {
    entry: { ...entry, player: { autoplay: true, rate: 1.2 } },
    load: loadFake,
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector("auto-visualizer")).not.toBeNull());
    const chart = canvasElement.querySelector("auto-visualizer");

    await expect(JSON.parse(chart?.getAttribute("definition") ?? "null")).toEqual(entry.machine);
    await expect(JSON.parse(chart?.getAttribute("walkthrough") ?? "null")).toEqual(entry.walkthrough);
    await expect(chart).toHaveAttribute("autoplay", "");
    await expect(chart).toHaveAttribute("rate", "1.2");
  },
};

export const Offline: Story = {
  args: {
    entry,
    load: () => Promise.reject(new Error("Failed to fetch")),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/"initial": "cart"/)).toBeVisible();
    await expect(canvas.getByRole("list", { name: "Walkthrough" })).toHaveTextContent("DECLINED: The card is refused");
  },
};

/** A report does not run code a doc entry carries, so this machine is never handed to the chart. */
export const WithInlineCode: Story = {
  args: {
    entry: {
      ...entry,
      machine: {
        id: "order",
        initial: "cart",
        states: { cart: { entry: { "@code": "() => alert(1)" } } },
      },
    },
    load: () => Promise.resolve(),
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/contains inline code/)).toBeVisible();
    await expect(canvasElement.querySelector("auto-visualizer")).toBeNull();
  },
};

/** Swaps the entry once its picture is up, as a rerendered report would. */
function Swapping(): ReactNode {
  const [shown, setShown] = useState(entry);

  return (
    <>
      <button type="button" onClick={() => setShown({ ...entry, title: "Refund lifecycle" })}>
        Swap
      </button>
      <StatechartView entry={shown} load={loadFake} />
    </>
  );
}

export const StartsAgainWhenTheEntryChanges: Story = {
  render: () => <Swapping />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await canvas.findByRole("img", { name: "Order lifecycle" });
    await userEvent.click(canvas.getByRole("button", { name: "Swap" }));

    await expect(await canvas.findByRole("img", { name: "Refund lifecycle" })).toBeVisible();
    await expect(canvas.queryByRole("img", { name: "Order lifecycle" })).toBeNull();
  },
};

/** A reader who tabbed into the definition while the chart loaded lands on the chart, not the page. */
export const KeepsTheReadersPlace: Story = {
  // The same gate holds the CDN load and the export, so the source the reader focused must last through both.
  args: { entry, load: () => gate.then(loadFake) },
  loaders: [
    () => {
      gate = new Promise((resolve) => {
        openGate = resolve;
      });
    },
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const source = await waitFor(async () => {
      const pre = canvasElement.querySelector<HTMLElement>("pre[tabindex]");

      await expect(pre).not.toBeNull();

      return pre;
    });

    source?.focus();
    openGate();

    await canvas.findByRole("img", { name: "Order lifecycle" });
    await waitFor(() => expect(canvas.getByRole("figure", { name: "Order lifecycle" })).toHaveFocus());
  },
};
