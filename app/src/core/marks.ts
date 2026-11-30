// Marks: suggestions from results, totals from teacher-confirmed marks (hard rule 5).
import type { ConfirmedPoint, FinalResult, SchemeQuestion } from './types';

/** Work in integer "units" of the granularity to avoid float drift. */
function roundDownTo(x: number, granularity: number): number {
  return Math.floor(x / granularity + 1e-9) * granularity;
}

/**
 * Suggested marks for one point (plan 7.4): got = full, partial = half rounded down to the
 * scheme granularity, everything else 0. A suggestion only; marks change on teacher action.
 */
export function suggestedMarks(result: FinalResult, pointMarks: number, granularity = 0.5): number {
  if (result === 'got') return pointMarks;
  if (result === 'partial') return roundDownTo(pointMarks / 2, granularity);
  return 0;
}

export interface Totals {
  byQuestion: Record<string, number>;
  total: number;
  max: number;
}

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

/**
 * Totals from confirmed point marks. Each point is clamped to [0, point.marks] and each
 * question to [0, maxMarks]. Points not in the scheme are ignored. Deterministic.
 */
export function computeTotals(scheme: SchemeQuestion[], confirmed: ConfirmedPoint[]): Totals {
  const marksById = new Map<string, number>();
  for (const c of confirmed) if (!marksById.has(c.pointId)) marksById.set(c.pointId, c.marks);
  const byQuestion: Record<string, number> = {};
  let total = 0;
  let max = 0;
  for (const q of scheme) {
    let sum = 0;
    for (const p of q.points) {
      const m = marksById.get(p.id) ?? 0;
      sum += Number.isFinite(m) ? Math.min(Math.max(m, 0), p.marks) : 0;
    }
    const qTotal = r6(Math.min(Math.max(sum, 0), q.maxMarks));
    byQuestion[q.qNo] = qTotal;
    total += qTotal;
    max += q.maxMarks;
  }
  return { byQuestion, total: r6(total), max: r6(max) };
}
