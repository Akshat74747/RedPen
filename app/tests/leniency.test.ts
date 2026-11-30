import { describe, expect, it } from 'vitest';
import { applyLeniency } from '../src/core/leniency';
import type { PointResult, SchemePoint } from '../src/core/types';

const pt = (id: string, lookFor: string[]): SchemePoint => ({ id, text: 't', marks: 1, conceptKey: 'k', conceptName: 'k', skill: 'explain', mixups: [], lookFor });
const points = [pt('p1', ['labelled data']), pt('p2', ['predict new outputs']), pt('p3', ['labelled data']), pt('p4', ['unseen data'])];
const answer = 'The model learns from labelled data so it can predict new outputs.';
const results: PointResult[] = [
  { pointId: 'p1', result: 'partial', decidedBy: 'model', evidence: 'learns from labelled data' },
  { pointId: 'p2', result: 'missing', decidedBy: 'model' },
  { pointId: 'p3', result: 'mixup', mixupId: 'm1', decidedBy: 'model', evidence: 'labelled data' },
  { pointId: 'p4', result: 'missing', decidedBy: 'model' },
];

describe('applyLeniency', () => {
  it('leaves strict results unchanged', () => {
    expect(applyLeniency(results, points, answer, 'strict')).toBe(results);
  });
  it('raises partial to got and missing to partial only when a look-for phrase is present; never forgives mix-ups', () => {
    const out = applyLeniency(results, points, answer, 'lenient');
    expect(out.map((r) => r.result)).toEqual(['got', 'partial', 'mixup', 'missing']);
    expect(out[0].decidedBy).toBe('code');
    expect(out[1].evidence && answer.includes(out[1].evidence)).toBe(true);
  });
});
