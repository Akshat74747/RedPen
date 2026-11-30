// Red-pen marks on the answer-sheet photo. The model returns text, not coordinates, so marks are
// placed from where each question label appears in the transcript (page, line index), and the
// teacher can drag any mark. Pure.
import { parseLabel, splitColumns } from './splitter';

export interface Pin {
  page: number;
  /** Relative position on the page, 0..1. */
  x: number;
  y: number;
}

const TOP_FIRST = 0.14; // below the name box on page 1
const TOP = 0.05;
const BOTTOM = 0.95;

/** Estimate a pin for each question number from the transcript (lines per page). */
export function estimatePins(transcript: string[][], qNos: string[]): Record<string, Pin> {
  const known = new Set(qNos);
  const pins: Record<string, Pin> = {};
  transcript.forEach((lines, page) => {
    const n = Math.max(lines.length, 1);
    const top = page === 0 ? TOP_FIRST : TOP;
    lines.forEach((line, i) => {
      const cols = splitColumns(line);
      cols.forEach((c, ci) => {
        const l = parseLabel(c, known);
        if (!l || pins[l.qNo]) return;
        const y = top + ((i + 0.5) / n) * (BOTTOM - top);
        pins[l.qNo] = { page, x: cols.length > 1 && ci === 0 ? 0.47 : 0.9, y: Math.min(BOTTOM, y) };
      });
    });
  });
  return pins;
}

/** Spread pins on the same page so they never overlap (min vertical gap, in page fraction). */
export function declutter(pins: Record<string, Pin>, gap = 0.028): Record<string, Pin> {
  const out: Record<string, Pin> = {};
  const byCol = new Map<string, [string, Pin][]>();
  for (const [k, p] of Object.entries(pins)) {
    const key = `${p.page}:${p.x}`;
    byCol.set(key, [...(byCol.get(key) ?? []), [k, p]]);
  }
  for (const list of byCol.values()) {
    list.sort((a, b) => a[1].y - b[1].y);
    let last = -1;
    for (const [k, p] of list) {
      const y = Math.max(p.y, last + gap);
      out[k] = { ...p, y };
      last = y;
    }
  }
  return out;
}

export type MarkKind = 'tick' | 'cross' | 'partial';

export function markKind(got: number, max: number): MarkKind {
  if (got >= max - 1e-9) return 'tick';
  if (got <= 1e-9) return 'cross';
  return 'partial';
}

/** "1.5" -> "1½" for a red-pen look. */
export function penNumber(n: number): string {
  const whole = Math.floor(n + 1e-9);
  const half = Math.abs(n - whole - 0.5) < 1e-9;
  return half ? `${whole || ''}½` : String(Math.round(n * 100) / 100);
}
