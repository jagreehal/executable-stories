import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReportDocMermaid } from "executable-stories-core";
import { expect, waitFor, within } from "storybook/test";
import { OndineView } from "./OndineView";
import type { OndineLoader } from "./OndineView";

const meta: Meta<typeof OndineView> = {
  title: "Doc/OndineView",
  component: OndineView,
};

export default meta;

type Story = StoryObj<typeof OndineView>;

const entry: ReportDocMermaid = {
  kind: "mermaid",
  phase: "static",
  title: "Discount pipeline, step by step",
  player: true,
  code: "flowchart LR\n  Cart --> Loyalty --> Total\n  %% narrate Cart: The cart is priced at list price.\n  %% narrate Loyalty: Then the loyalty discount comes off.\n  %% narrate Total: The discount is capped at 30 percent.",
};

/** The real player from the CDN. Left out of the test run, which stays off the network. */
export const Live: Story = {
  args: { entry, fallback: <p>Plain diagram</p> },
  tags: ["!test"],
};

// Compiles without a network: the stories below are about what the report does around the player.
const fakeLoad: OndineLoader = () => Promise.resolve((source) => ({ html: `<p>${source.split("\n")[0]}</p>` }));

export const FollowsTheTheme: Story = {
  args: { entry, fallback: null, load: fakeLoad },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Discount pipeline, step by step")).toBeVisible();

    const player = await waitFor(() => {
      const found = canvasElement.querySelector("ondine-player");

      if (found === null) {
        throw new Error("The player has not mounted");
      }

      return found;
    });

    const root = document.documentElement;
    const before = root.getAttribute("data-theme") ?? "light";

    root.setAttribute("data-theme", "dark");
    await waitFor(() => expect(player).toHaveAttribute("theme", "dark"));
    root.setAttribute("data-theme", "light");
    await waitFor(() => expect(player).toHaveAttribute("theme", "light"));
    root.setAttribute("data-theme", before);
  },
};

export const TakesPlayerOptions: Story = {
  args: {
    entry: {
      ...entry,
      player: {
        controls: "previous next",
        autoplay: true,
        stepMs: 800,
        narration: false,
      },
    },
    fallback: null,
    load: fakeLoad,
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector("ondine-player")).not.toBeNull());
    const player = canvasElement.querySelector("ondine-player");

    await expect(player).toHaveAttribute("controls", "previous next");
    await expect(player).toHaveAttribute("autoplay", "");
    await expect(player).toHaveAttribute("step-ms", "800");
    await expect(player).toHaveAttribute("progress", "");
    await expect(player).not.toHaveAttribute("narration");
  },
};

/** Offline, or a diagram kind Ondine does not step through: the plain diagram takes over. */
export const FallsBackToThePlainDiagram: Story = {
  args: {
    entry: {
      ...entry,
      code: 'pie\n  %% narrate: Most carts are small.\n  "Small": 3',
    },
    fallback: <p>Plain diagram</p>,
    load: () =>
      Promise.resolve(() => {
        throw new Error("UNSUPPORTED_DIAGRAM");
      }),
  },
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByText("Plain diagram")).toBeVisible();
  },
};

/** Holds the compiler until a story lets it go. */
let gate: Promise<void> = Promise.resolve();
let openGate = (): void => {};

const shutGate = (): void => {
  gate = new Promise((resolve) => {
    openGate = resolve;
  });
};

const gatedLoad: OndineLoader = () => gate.then(fakeLoad);

async function focusedSource(canvasElement: HTMLElement): Promise<HTMLElement | null> {
  return waitFor(async () => {
    const pre = canvasElement.querySelector<HTMLElement>("pre[tabindex]");

    await expect(pre).not.toBeNull();
    pre?.focus();

    return pre;
  });
}

/** A reader who tabbed into the source while the player loaded lands on the player, not the page. */
export const KeepsTheReadersPlace: Story = {
  args: { entry, fallback: null, load: gatedLoad },
  loaders: [shutGate],
  play: async ({ canvasElement }) => {
    await focusedSource(canvasElement);
    openGate();

    await waitFor(() => expect(within(canvasElement).getByRole("figure")).toHaveFocus());
  },
};

/** One who has moved on keeps their focus where it is. */
export const LeavesFocusAlone: Story = {
  args: { entry, fallback: null, load: gatedLoad },
  loaders: [shutGate],
  play: async ({ canvasElement }) => {
    const source = await focusedSource(canvasElement);

    source?.blur();
    openGate();

    const figure = await within(canvasElement).findByRole("figure");

    await expect(figure).not.toHaveFocus();
  },
};

/** When the player cannot load, the plain diagram takes the reader's focus in its place. */
export const KeepsTheReadersPlaceOnFallback: Story = {
  args: {
    entry,
    fallback: <p>Plain diagram</p>,
    load: () =>
      gate.then(() => {
        throw new Error("Failed to fetch");
      }),
  },
  loaders: [shutGate],
  play: async ({ canvasElement }) => {
    await focusedSource(canvasElement);
    openGate();

    const plain = await within(canvasElement).findByText("Plain diagram");

    await waitFor(() => expect(plain.parentElement).toHaveFocus());
  },
};
