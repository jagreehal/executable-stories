import { describe, expect, it } from "vitest";
import { withTargets } from "../src/components/doc/statechart-targets";

describe("withTargets", () => {
  it("writes shorthand transitions out at every level", () => {
    expect(
      withTargets({
        initial: "cart",
        on: { RESET: "cart" },
        states: {
          cart: { on: { SUBMIT: "paying" } },
          paying: { on: { PAID: [{ target: "confirmed", guard: "ok" }, "cart"] }, after: { 5000: "cart" } },
          confirmed: { type: "final", always: "done" },
        },
      }),
    ).toEqual({
      initial: "cart",
      on: { RESET: { target: "cart" } },
      states: {
        cart: { on: { SUBMIT: { target: "paying" } } },
        paying: {
          on: { PAID: [{ target: "confirmed", guard: "ok" }, { target: "cart" }] },
          after: { 5000: { target: "cart" } },
        },
        confirmed: { type: "final", always: { target: "done" } },
      },
    });
  });
});
