// Marking style. Measured on 50 real scripts: suggestions were about half of a lenient teacher's
// marks (below on 367 of 750 answers), a calibration gap rather than a reading failure. "Lenient"
// narrows it, in code and transparently: a point the student partly made is raised to "got" when a
// look-for phrase is clearly present, and a "missing" point to "partial" when one is present.
// Mix-ups (stated wrong ideas), calculation slips and unreadable points are never forgiven. Pure.
import { findCue } from './cues';
import type { PointResult, SchemePoint } from './types';

export type MarkingStyle = 'strict' | 'lenient';

export const MARKING_STYLES: { v: MarkingStyle; label: string; hint: string }[] = [
  { v: 'strict', label: 'Strict', hint: 'Every marking point must be clearly made.' },
  { v: 'lenient', label: 'Lenient', hint: 'Credit the main idea in the student’s own words, even if brief or shown through an example.' },
];

export function applyLeniency(results: PointResult[], points: SchemePoint[], answer: string, style: MarkingStyle = 'strict'): PointResult[] {
  if (style !== 'lenient') return results;
  return results.map((r) => {
    if (r.result !== 'partial' && r.result !== 'missing') return r;
    const p = points.find((x) => x.id === r.pointId);
    const cue = p ? findCue(answer, p.lookFor) : null;
    if (!cue) return r;
    if (r.result === 'partial') return { ...r, result: 'got', decidedBy: 'code', reason: `Lenient: “${cue.cue}” is in the answer, so partly counts as got.`, evidence: r.evidence || cue.snippet };
    return { ...r, result: 'partial', decidedBy: 'code', reason: `Lenient: “${cue.cue}” is in the answer, so missing counts as partly.`, evidence: r.evidence || cue.snippet };
  });
}
