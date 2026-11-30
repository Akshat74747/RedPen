import { describe, expect, it } from 'vitest';
import { schoolMatrix, type PublishedTest } from '../src/core/school';
import type { ConceptStat } from '../src/core/types';

const st = (n: number, got: number): ConceptStat => ({ n, got, missing: n - got, partial: 0, mixup: 0, calcSlip: 0, mixups: {}, suppressed: false });
const hidden: ConceptStat = { n: 0, got: 0, missing: 0, partial: 0, mixup: 0, calcSlip: 0, mixups: {}, suppressed: true };
const t = (id: string, classId: string, date: string, stats: Record<string, ConceptStat>): PublishedTest => ({ id, classId, section: classId, subject: 'DS', chapter: 'U1', date, stats });

describe('schoolMatrix', () => {
  const tests = [
    t('a-old', 'A', '2026-10-01', { k1: st(10, 10) }),
    t('a', 'A', '2026-11-01', { k1: st(10, 5), k2: st(10, 9) }),
    t('b', 'B', '2026-11-02', { k1: st(10, 4), k2: hidden }),
    t('c', 'C', '2026-11-03', { k1: st(10, 9), k2: st(10, 2) }),
    { ...t('x', 'A', '2026-11-05', { k1: st(10, 0) }), subject: 'Other' },
  ];
  it('uses the latest test per section within the subject and chapter, and hides suppressed groups', () => {
    const m = schoolMatrix(tests, 'DS', 'U1');
    expect(m.sections).toEqual(['A', 'B', 'C']);
    const k1 = m.rows.find((r) => r.conceptKey === 'k1')!;
    expect(k1.bySection).toEqual({ A: 0.5, B: 0.6, C: 0.1 });
    expect(m.rows.find((r) => r.conceptKey === 'k2')!.bySection.B).toBeNull();
  });
  it('ranks concepts weak in more sections first', () => {
    const m = schoolMatrix(tests, 'DS', 'U1');
    expect(m.rows[0].conceptKey).toBe('k1');
    expect(m.rows[0].weakIn).toEqual(['A', 'B']);
  });
});
