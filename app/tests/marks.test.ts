import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeTotals, suggestedMarks } from '../src/core/marks';
import type { ConfirmedPoint, SchemeQuestion } from '../src/core/types';

describe('suggestedMarks', () => {
  it('follows the plan rule', () => {
    expect(suggestedMarks('got', 3)).toBe(3);
    expect(suggestedMarks('partial', 3)).toBe(1.5);
    expect(suggestedMarks('partial', 3, 1)).toBe(1);
    expect(suggestedMarks('partial', 1, 1)).toBe(0);
    expect(suggestedMarks('mixup', 3)).toBe(0);
    expect(suggestedMarks('needs_review', 3)).toBe(0);
  });
});

const schemeArb = fc
  .array(
    fc.record({
      max: fc.integer({ min: 1, max: 10 }),
      pts: fc.array(fc.integer({ min: 1, max: 8 }).map((h) => h / 2), { minLength: 1, maxLength: 4 }),
    }),
    { minLength: 1, maxLength: 6 },
  )
  .map((qs): SchemeQuestion[] =>
    qs.map((q, qi) => ({
      qNo: String(qi + 1),
      maxMarks: q.max,
      points: q.pts.map((m, pi) => ({ id: `q${qi}p${pi}`, text: 't', marks: m, conceptKey: 'k', conceptName: 'c', skill: 'recall', mixups: [] })),
    })),
  );

describe('computeTotals', () => {
  // Property 3: totals equal the sum of confirmed point marks and never exceed max marks.
  it('property: totals = clamped sums, never above max', () => {
    fc.assert(
      fc.property(schemeArb, fc.array(fc.double({ min: -5, max: 15, noNaN: true }), { minLength: 30, maxLength: 30 }), (scheme, raw) => {
        let i = 0;
        const confirmed: ConfirmedPoint[] = scheme.flatMap((q) => q.points.map((p) => ({ pointId: p.id, result: 'got', marks: raw[i++ % raw.length] })));
        const t = computeTotals(scheme, confirmed);
        let expected = 0;
        for (const q of scheme) {
          const s = q.points.reduce((acc, p) => acc + Math.min(Math.max(confirmed.find((c) => c.pointId === p.id)!.marks, 0), p.marks), 0);
          const qt = Math.min(s, q.maxMarks);
          if (Math.abs(t.byQuestion[q.qNo] - qt) > 1e-6) return false;
          if (t.byQuestion[q.qNo] > q.maxMarks) return false;
          expected += qt;
        }
        return Math.abs(t.total - expected) < 1e-6 && t.total <= t.max;
      }),
    );
  });

  it('property: valid confirmed marks sum exactly', () => {
    fc.assert(
      fc.property(schemeArb, (scheme) => {
        const confirmed = scheme.flatMap((q) => q.points.map((p) => ({ pointId: p.id, result: 'got' as const, marks: p.marks })));
        const t = computeTotals(scheme, confirmed);
        return scheme.every((q) => t.byQuestion[q.qNo] === Math.min(q.points.reduce((a, p) => a + p.marks, 0), q.maxMarks));
      }),
    );
  });
});
