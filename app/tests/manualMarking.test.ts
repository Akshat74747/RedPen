import { describe, expect, it } from 'vitest';
import { markTyped } from '../src/core/manualMarking';
import type { SchemeQuestion } from '../src/core/types';

const scheme: SchemeQuestion[] = [
  { qNo: '1', maxMarks: 1, answerKey: 'B. Random forest', points: [{ id: 'q1p1', text: 'B', marks: 1, conceptKey: 'k', conceptName: 'k', skill: 'recall', mixups: [] }] },
  {
    qNo: '2',
    maxMarks: 2,
    points: [
      { id: 'q2p1', text: 'labelled', marks: 1, conceptKey: 'k', conceptName: 'k', skill: 'explain', mixups: [], lookFor: ['labelled data'] },
      { id: 'q2p2', text: 'predict', marks: 1, conceptKey: 'k', conceptName: 'k', skill: 'explain', mixups: [], lookFor: ['predict unseen data'] },
    ],
  },
  { qNo: '3', maxMarks: 1, points: [{ id: 'q3p1', text: 'x', marks: 1, conceptKey: 'k', conceptName: 'k', skill: 'explain', mixups: [], lookFor: ['x y z'] }] },
];

describe('markTyped (no AI)', () => {
  const out = markTyped(scheme, { '1': 'b', '2': 'It learns from labelled data.' });
  it('marks MCQ letters against the key', () => {
    expect(out[0]).toMatchObject({ letter: 'B', marks: { q1p1: 1 } });
  });
  it('suggests got only where a look-for phrase is found; otherwise asks the teacher', () => {
    expect(out[1].results.map((r) => r.result)).toEqual(['got', 'needs_review']);
    expect(out[1].marks).toEqual({ q2p1: 1, q2p2: 0 });
    expect(out[2].results[0].result).toBe('missing');
    expect(out.every((q) => q.results.every((r) => r.decidedBy === 'code'))).toBe(true);
  });
});
