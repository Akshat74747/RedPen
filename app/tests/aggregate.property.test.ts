import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { aggregateConcepts, conceptOutcome, rankConcepts } from '../src/core/aggregate';
import { followups } from '../src/core/followup';
import { checkOutbound } from '../src/core/outboundGuard';
import type { ConfirmedSheet, ModelResult, SchemeQuestion } from '../src/core/types';

const RESULTS: ModelResult[] = ['got', 'missing', 'partial', 'mixup', 'calc_slip', 'unreadable'];

const scheme: SchemeQuestion[] = [
  {
    qNo: '1',
    maxMarks: 3,
    points: [
      { id: 'p1', text: 'a', marks: 1, conceptKey: 'sci:force:units', conceptName: 'Units', skill: 'recall', mixups: [{ id: 'm1', description: 'kg' }, { id: 'm2', description: 'none' }] },
      { id: 'p2', text: 'b', marks: 2, conceptKey: 'sci:force:units', conceptName: 'Units', skill: 'calculate', mixups: [] },
    ],
  },
  { qNo: '2', maxMarks: 2, points: [{ id: 'p3', text: 'c', marks: 2, conceptKey: 'sci:force:newton-2', conceptName: 'F=ma', skill: 'explain', mixups: [{ id: 'm3', description: 'x' }] }] },
];

const sheetsArb = fc
  .array(fc.tuple(fc.constantFrom(...RESULTS), fc.constantFrom(...RESULTS), fc.constantFrom(...RESULTS), fc.constantFrom('m1', 'm2')), { maxLength: 40 })
  .map((rows): ConfirmedSheet[] =>
    rows.map(([a, b, c, mx], i) => ({
      studentId: `s${i}`,
      testId: 't1',
      points: [
        { pointId: 'p1', result: a, mixupId: a === 'mixup' ? mx : undefined, marks: 0 },
        { pointId: 'p2', result: b, marks: 0 },
        { pointId: 'p3', result: c, mixupId: c === 'mixup' ? 'm3' : undefined, marks: 0 },
      ],
    })),
  );

describe('aggregateConcepts', () => {
  // Property 1: never publishes a group with n < 5.
  it('property: groups under 5 are suppressed with counts hidden', () => {
    fc.assert(
      fc.property(sheetsArb, (sheets) => {
        const stats = aggregateConcepts(scheme, sheets);
        return Object.values(stats).every((s) =>
          s.suppressed
            ? s.n === 0 && s.got + s.missing + s.partial + s.mixup + s.calcSlip === 0 && Object.keys(s.mixups).length === 0
            : s.n >= 5,
        );
      }),
    );
  });

  // Property 2: counts sum to n.
  it('property: outcome counts sum to n', () => {
    fc.assert(
      fc.property(sheetsArb, (sheets) =>
        Object.values(aggregateConcepts(scheme, sheets)).every((s) => s.got + s.missing + s.partial + s.mixup + s.calcSlip === s.n),
      ),
    );
  });

  // Property 6: same input -> identical output (also independent of sheet order).
  it('property: deterministic and order-independent', () => {
    fc.assert(
      fc.property(sheetsArb, (sheets) => {
        const a = JSON.stringify(aggregateConcepts(scheme, sheets));
        const b = JSON.stringify(aggregateConcepts(scheme, [...sheets].reverse()));
        const c = JSON.stringify(aggregateConcepts(scheme, sheets));
        return a === b && a === c && JSON.stringify(rankConcepts(JSON.parse(a))) === JSON.stringify(rankConcepts(JSON.parse(b)));
      }),
    );
  });

  it('property: every aggregate passes the outbound guard', () => {
    fc.assert(
      fc.property(sheetsArb, (sheets) =>
        Object.values(aggregateConcepts(scheme, sheets)).every((s) => checkOutbound('conceptStats', s).length === 0),
      ),
    );
  });

  it('counts a mixup student once per mistake id', () => {
    const sheets: ConfirmedSheet[] = Array.from({ length: 6 }, (_, i) => ({
      studentId: `s${i}`,
      testId: 't',
      points: [
        { pointId: 'p1', result: i < 4 ? 'mixup' : 'got', mixupId: 'm1', marks: 0 },
        { pointId: 'p2', result: 'got', marks: 2 },
      ],
    }));
    const s = aggregateConcepts(scheme, sheets)['sci:force:units'];
    expect(s).toMatchObject({ n: 6, mixup: 4, got: 2, mixups: { m1: 4 }, suppressed: false });
  });

  it('conceptOutcome precedence', () => {
    expect(conceptOutcome(['got', 'mixup', 'calc_slip'])).toBe('mixup');
    expect(conceptOutcome(['got', 'calc_slip'])).toBe('calcSlip');
    expect(conceptOutcome(['missing', 'unreadable'])).toBe('missing');
    expect(conceptOutcome(['got', 'missing'])).toBe('partial');
    expect(conceptOutcome(['unreadable'])).toBeNull();
  });
});

describe('followups', () => {
  it('compares earliest and latest unsuppressed test', () => {
    const stat = (n: number, got: number) => ({ n, got, missing: n - got, partial: 0, mixup: 0, calcSlip: 0, mixups: {}, suppressed: false });
    const out = followups([
      { testId: 'b', date: '2026-11-20', stats: { k: stat(25, 19) } },
      { testId: 'a', date: '2026-10-01', stats: { k: stat(28, 11), j: stat(10, 5) } },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ conceptKey: 'k', beforeTestId: 'a', afterTestId: 'b' });
    expect(out[0].before).toBeCloseTo(17 / 28);
    expect(out[0].after).toBeCloseTo(6 / 25);
  });
});
