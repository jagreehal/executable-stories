import { appendFileSync } from "node:fs";

/** Names the file a reporter appends each test's start and end to. run_scenarios sets it to spot a hung test. */
export const PROGRESS_ENV = "EXECUTABLE_STORIES_PROGRESS";

export interface ProgressEvent {
  event: "start" | "end";
  /** The runner's id for the test, the same at start and end. */
  id: string;
  title: string;
  file?: string;
}

/** Appends one JSON line when PROGRESS_ENV is set; does nothing otherwise. */
export function reportProgress(progress: ProgressEvent): void {
  const path = process.env[PROGRESS_ENV];

  if (path) {
    appendFileSync(path, JSON.stringify(progress) + "\n");
  }
}
