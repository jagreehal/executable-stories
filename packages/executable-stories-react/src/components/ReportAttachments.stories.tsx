import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReportAttachment } from "executable-stories-core";
import { expect, within } from "storybook/test";
import { ReportAttachments } from "./ReportAttachments";

const meta: Meta<typeof ReportAttachments> = {
  title: "Report/Attachments",
  component: ReportAttachments,
};

export default meta;

type Story = StoryObj<typeof ReportAttachments>;

// 1×1 transparent PNG — embeds inline as an <img>.
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8BQDwAFgwJ/lYd9KgAAAABJRU5ErkJggg==";

const attachments: Array<ReportAttachment> = [
  { name: "checkout-screenshot.png", mediaType: "image/png", body: PNG, contentEncoding: "BASE64" },
  { name: "notes.md", mediaType: "text/markdown", body: "## Checkout notes\n\nPaid with **test card**.", contentEncoding: "IDENTITY" },
  { name: "trace.json", mediaType: "application/json", body: '{"requestId":"abc123"}', contentEncoding: "IDENTITY" },
];

// Mixed attachments: the image renders with an alt and caption, the markdown
// document previews inline, and the JSON gets a labelled download link.
export const Populated: Story = {
  args: { attachments },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const group = canvas.getByRole("group", { name: "Attachments" });
    await expect(within(group).getByRole("img", { name: "checkout-screenshot.png" })).toBeVisible();
    await expect(within(group).getByRole("heading", { name: "Checkout notes" })).toBeVisible();
    await expect(within(group).getByRole("link", { name: /trace\.json/ })).toBeVisible();
  },
};

// No attachments → the component renders nothing.
export const Empty: Story = {
  args: { attachments: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("group", { name: "Attachments" })).toBeNull();
  },
};

// A failed toHaveScreenshot: expected, actual and diff render side by side,
// whatever order the adapter attached them in.
export const ScreenshotComparison: Story = {
  args: {
    attachments: ["diff", "actual", "expected"].map((role) => ({
      name: `home-${role}.png`,
      mediaType: "image/png",
      body: PNG,
      contentEncoding: "BASE64" as const,
    })),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const comparison = canvas.getByRole("group", { name: "Screenshot comparison: home" });
    await expect(within(comparison).getByRole("img", { name: "home expected" })).toBeVisible();
    await expect(within(comparison).getByRole("img", { name: "home diff" })).toBeVisible();
  },
};
