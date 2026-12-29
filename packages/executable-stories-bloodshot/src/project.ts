/** Any other field bloodshot reads. */
export type Json =
  | string
  | number
  | boolean
  | null
  | undefined
  | Array<Json>
  | { [field: string]: Json };

/** A value at a frame, counted from the start of its clip. */
export type Key = { at: number; value: number };

/** A file path, or something bloodshot draws: text, a gradient, particles, a path. */
export type Media = string | { type: string; [field: string]: Json };

export type Clip = {
  id: string;
  track: number;
  src: string;
  /** Frames: where it starts in the film, where it starts in its source, and how long it lasts. */
  at: number;
  in: number;
  duration: number;
  /** x, y, width and height, in even pixels. */
  rect?: [number, number, number, number];
  [field: string]: Json;
};

/**
 * A bloodshot project, as `bloodshot project schema` documents it. Only the fields this package
 * writes are typed: add any other to it.
 */
export type Project = {
  version: 1;
  rate: string;
  size: [number, number];
  media: Record<string, Media>;
  clips: Array<Clip>;
  /** Clips with a group as their `parent` move with it. */
  groups?: Record<string, { transform: Record<string, number | Array<Key>> }>;
  [field: string]: Json;
};

/** Things to show, and the media they show. */
export type Layer = { media: Record<string, Media>; clips: Array<Clip> };

export const even = (n: number): number => Math.round(n / 2) * 2;
