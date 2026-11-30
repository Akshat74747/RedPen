// School view (HOD): the same concept across sections, from published aggregates only. Pure.
import { lostShare } from './aggregate';
import type { ConceptStat } from './types';

export interface PublishedTest {
  id: string;
  classId: string;
  section: string;
  subject: string;
  chapter: string;
  date: string;
  stats: Record<string, ConceptStat>;
}

export interface SchoolRow {
  conceptKey: string;
  /** classId -> share of students who lost marks (null = hidden, fewer than 5 students). */
  bySection: Record<string, number | null>;
  weakIn: string[];
  mean: number;
}

export const WEAK = 0.4;

/** For one subject + chapter: latest published test per class, concepts x sections. */
export function schoolMatrix(tests: PublishedTest[], subject: string, chapter: string): { sections: string[]; rows: SchoolRow[] } {
  const latest = new Map<string, PublishedTest>();
  for (const t of tests.filter((x) => x.subject === subject && x.chapter === chapter)) {
    const cur = latest.get(t.classId);
    if (!cur || t.date > cur.date || (t.date === cur.date && t.id > cur.id)) latest.set(t.classId, t);
  }
  const sections = [...latest.keys()].sort();
  const keys = new Set<string>();
  latest.forEach((t) => Object.keys(t.stats).forEach((k) => keys.add(k)));
  const rows: SchoolRow[] = [...keys].map((k) => {
    const bySection: Record<string, number | null> = {};
    for (const c of sections) {
      const s = latest.get(c)!.stats[k];
      bySection[c] = s ? lostShare(s) : null;
    }
    const vals = Object.values(bySection).filter((v): v is number => v !== null);
    return {
      conceptKey: k,
      bySection,
      weakIn: sections.filter((c) => (bySection[c] ?? 0) >= WEAK),
      mean: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0,
    };
  });
  rows.sort((a, b) => b.weakIn.length - a.weakIn.length || b.mean - a.mean || a.conceptKey.localeCompare(b.conceptKey));
  return { sections, rows };
}
