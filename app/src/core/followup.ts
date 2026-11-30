// Follow-up comparison: did the gap close? (plan 7.6)
import { lostShare } from './aggregate';
import type { ConceptStat } from './types';

export interface TestStats {
  testId: string;
  date: string; // ISO yyyy-mm-dd
  stats: Record<string, ConceptStat>;
}

export interface Followup {
  conceptKey: string;
  beforeTestId: string;
  afterTestId: string;
  before: number; // share lost, 0..1
  after: number;
}

/**
 * For each concept present (unsuppressed) in at least two tests of the same class,
 * compare the earliest and the latest test. Deterministic ordering.
 */
export function followups(tests: TestStats[]): Followup[] {
  const ordered = [...tests].sort((a, b) => (a.date === b.date ? (a.testId < b.testId ? -1 : 1) : a.date < b.date ? -1 : 1));
  const seen = new Map<string, { testId: string; share: number }[]>();
  for (const t of ordered) {
    for (const ck of Object.keys(t.stats).sort()) {
      const share = lostShare(t.stats[ck]);
      if (share === null) continue;
      if (!seen.has(ck)) seen.set(ck, []);
      seen.get(ck)!.push({ testId: t.testId, share });
    }
  }
  const out: Followup[] = [];
  for (const ck of [...seen.keys()].sort()) {
    const list = seen.get(ck)!;
    if (list.length < 2) continue;
    const first = list[0];
    const last = list[list.length - 1];
    out.push({ conceptKey: ck, beforeTestId: first.testId, afterTestId: last.testId, before: first.share, after: last.share });
  }
  return out;
}
