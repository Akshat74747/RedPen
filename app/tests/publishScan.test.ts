// Stand-in for the emulator integration test (plan section 10): build exactly what "Publish to school"
// writes, from a class whose sheets contain names, roll numbers and answers, and check that every
// payload passes the outbound guard and that no student string appears anywhere in it.
import { describe, expect, it } from 'vitest';
import { aggregateConcepts } from '../src/core/aggregate';
import { checkOutbound, findSensitive, type SensitiveContext } from '../src/core/outboundGuard';
import type { ConfirmedSheet, SchemeQuestion } from '../src/core/types';

const scheme: SchemeQuestion[] = [
  {
    qNo: '1',
    maxMarks: 2,
    question: 'What is overfitting?',
    answerKey: 'The model memorises the training data and fails on new data.',
    points: [
      { id: 'q1p1', text: 'Memorises training data', marks: 1, conceptKey: 'ds:u1:overfitting', conceptName: 'Overfitting', skill: 'explain', mixups: [{ id: 'q1p1m1', description: 'Calls it underfitting' }] },
      { id: 'q1p2', text: 'Fails on unseen data', marks: 1, conceptKey: 'ds:u1:overfitting', conceptName: 'Overfitting', skill: 'explain', mixups: [] },
    ],
  },
];

const names = Array.from({ length: 8 }, (_, i) => `Student${'ABCDEFGH'[i]} Kumarasamy`);
const answers = names.map((n) => `${n} thinks the model learnt every training example by heart number ${n.length}`);
const ctx: SensitiveContext = { names, rollNos: names.map((_, i) => `DS-${40 + i}`), transcriptLines: answers, evidence: answers.map((a) => a.slice(0, 30)) };
const sheets: ConfirmedSheet[] = names.map((_, i) => ({
  studentId: `s${i}`,
  testId: 't',
  points: [
    { pointId: 'q1p1', result: i % 3 === 0 ? 'mixup' : 'got', mixupId: i % 3 === 0 ? 'q1p1m1' : undefined, marks: i % 3 === 0 ? 0 : 1 },
    { pointId: 'q1p2', result: i % 2 ? 'missing' : 'got', marks: i % 2 ? 0 : 1 },
  ],
}));

describe('Publish to school writes only allowed, non-sensitive data', () => {
  const stats = aggregateConcepts(scheme, sheets);
  const payloads: [Parameters<typeof checkOutbound>[0], unknown][] = [
    ['test', { classId: 'DS-A', section: 'A', subject: 'Data Science', chapter: 'Unit 1', date: '2026-11-30', scheme }],
    ['concept', { subject: 'Data Science', chapter: 'Unit 1', name: 'Overfitting' }],
    ...Object.values(stats).map((s) => ['conceptStats', s] as [Parameters<typeof checkOutbound>[0], unknown]),
  ];
  it('every payload passes the guard with the class context', () => {
    for (const [kind, p] of payloads) expect(checkOutbound(kind, p, ctx)).toEqual([]);
  });
  it('no name, roll number or answer text appears in anything written', () => {
    const all = JSON.stringify(payloads);
    for (const n of names) expect(all).not.toContain(n.split(' ')[1]);
    expect(findSensitive(payloads.map((p) => p[1]), ctx)).toEqual([]);
  });
  it('a payload that leaks an answer is rejected', () => {
    const leaky = { ...stats[Object.keys(stats)[0]], mixups: { [answers[0].slice(0, 20).toLowerCase().replace(/[^a-z0-9]+/g, '-')]: 1 } };
    expect(checkOutbound('conceptStats', leaky, ctx).length).toBeGreaterThan(0);
  });
});
