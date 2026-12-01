export const MARKER: string;

export interface Shot {
  name: string;
  ok: boolean;
  codes: Array<string>;
  error: string | null;
  screenshot: string;
  compare?: {
    status: 'same' | 'changed' | 'new';
    ratio: number;
    image: string | null;
  };
}

export function buildComment(input: {
  shots: Array<Shot>;
  affected: Array<{ name: string; reasons: Array<{ kind: string; detail: string }> }>;
  unmatched: Array<string>;
  all: boolean;
  links: Record<string, string>;
  sha: string;
  note?: string;
}): string;
