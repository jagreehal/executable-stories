import type { MermaidPlayer, StatechartPlayer } from "executable-stories-core";

/** Attributes for a custom element, by name. */
export type ElementAttributes = ReadonlyMap<string, string>;

/** The options a doc entry's `player` sets: none of its own when it is `true`. */
export function playerOptions<Options extends MermaidPlayer | StatechartPlayer>(
  player: boolean | Options | undefined,
): Partial<Options> {
  return player === undefined || player === true || player === false ? {} : player;
}

/**
 * `player` options as the attributes the custom element reads. Only the names
 * listed pass: a report reads its JSON from disk, and an element takes
 * attributes, such as a code source, that a doc entry must not set.
 */
export function playerAttributes(
  player: MermaidPlayer | StatechartPlayer,
  names: Record<string, string>,
): ElementAttributes {
  const given = new Map<string, string | number | boolean | undefined>(Object.entries(player));
  const attributes = new Map<string, string>();

  for (const [option, attribute] of Object.entries(names)) {
    const value = given.get(option) ?? false;

    // These elements read a flag as on whenever it is present, so off is absent.
    if (value !== false) {
      attributes.set(attribute, value === true ? "" : String(value));
    }
  }

  return attributes;
}
