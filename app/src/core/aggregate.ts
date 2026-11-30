// Concept aggregation with small-group suppression (hard rules 4 and 9).
import { MIN_GROUP, type ConceptStat, type ConfirmedSheet, type SchemeQuestion } from './types';

export type ConceptOutcome = 'got' | 'missing' | 'partial' | 'mixup' | 'calcSlip';

/**
 * One outcome per student per concept, so counts always sum to n:
 * any mixup -> mixup; else any calc_slip -> calcSlip; else all missing -> missing;
 * else all got -> got; else partial. Unreadable points are ignored; a student whose points
 * for the concept are all unreadable is not counted.
 */
export function conceptOutcome(results: string[]): ConceptOutcome | null {
  const r = results.filter((x) => x !== 'unreadable');
  if (r.length === 0) return null;
  if (r.includes('mixup')) return 'mixup';
  if (r.includes('calc_slip')) return 'calcSlip';
  if (r.every((x) => x === 'missing')) return 'missing';
  if (r.every((x) => x === 'got')) return 'got';
  return 'partial';
}

export function emptyStat(): ConceptStat {
  return { n: 0, got: 0, missing: 0, partial: 0, mixup: 0, calcSlip: 0, mixups: {}, suppressed: false };
}

export function suppressedStat(): ConceptStat {
  return { ...emptyStat(), suppressed: true };
}

/**
 * Per-concept stats for one test. Groups with n < 5 are returned suppressed with all counts hidden.
 * Output keys are sorted, so the same input always gives the same output.
 */
export function aggregateConcepts(scheme: SchemeQuestion[], sheets: ConfirmedSheet[], minGroup = MIN_GROUP): Record<string, ConceptStat> {
  const conceptOf = new Map<string, string>();
  for (const q of scheme) for (const p of q.points) conceptOf.set(p.id, p.conceptKey);

  // concept -> student -> results / mixup ids
  const perConcept = new Map<string, Map<string, { results: string[]; mixups: Set<string> }>>();
  const studentIds = [...new Set(sheets.map((s) => s.studentId))].sort();
  const sheetByStudent = new Map<string, ConfirmedSheet>();
  for (const s of sheets) if (!sheetByStudent.has(s.studentId)) sheetByStudent.set(s.studentId, s);

  for (const sid of studentIds) {
    const sheet = sheetByStudent.get(sid)!;
    for (const pt of sheet.points) {
      const ck = conceptOf.get(pt.pointId);
      if (!ck) continue;
      let m = perConcept.get(ck);
      if (!m) perConcept.set(ck, (m = new Map()));
      let e = m.get(sid);
      if (!e) m.set(sid, (e = { results: [], mixups: new Set() }));
      e.results.push(pt.result);
      if (pt.result === 'mixup' && pt.mixupId) e.mixups.add(pt.mixupId);
    }
  }

  const out: Record<string, ConceptStat> = {};
  for (const ck of [...new Set(conceptOf.values())].sort()) {
    const students = perConcept.get(ck);
    const stat = emptyStat();
    const mix: Record<string, number> = {};
    if (students) {
      for (const sid of [...students.keys()].sort()) {
        const e = students.get(sid)!;
        const o = conceptOutcome(e.results);
        if (!o) continue;
        stat.n++;
        stat[o]++;
        if (o === 'mixup') for (const id of [...e.mixups].sort()) mix[id] = (mix[id] ?? 0) + 1;
      }
    }
    stat.mixups = Object.fromEntries(Object.entries(mix).sort(([a], [b]) => (a < b ? -1 : 1)));
    out[ck] = stat.n < minGroup ? suppressedStat() : stat;
  }
  return out;
}

/** Share of students who lost marks on the concept (null if suppressed or empty). */
export function lostShare(s: ConceptStat): number | null {
  if (s.suppressed || s.n === 0) return null;
  return (s.n - s.got) / s.n;
}

/** Concepts sorted by share of students who lost marks (desc), suppressed last, ties by key. */
export function rankConcepts(stats: Record<string, ConceptStat>): string[] {
  return Object.keys(stats).sort((a, b) => {
    const la = lostShare(stats[a]);
    const lb = lostShare(stats[b]);
    if (la === null && lb === null) return a < b ? -1 : 1;
    if (la === null) return 1;
    if (lb === null) return -1;
    return lb - la || (a < b ? -1 : 1);
  });
}
