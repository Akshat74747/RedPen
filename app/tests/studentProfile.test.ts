import { describe, expect, it } from 'vitest';
import { buildProfile, profileReady, type ProfileSheet, type ProfileTest } from '../src/core/studentProfile';
import type { SchemeQuestion } from '../src/core/types';

const q = (qNo: string, concept: string, marks: number, skill = 'explain'): SchemeQuestion => ({
  qNo,
  maxMarks: marks,
  points: [{ id: `q${qNo}p1`, text: 't', marks, conceptKey: concept, conceptName: concept, skill: skill as never, mixups: [{ id: `q${qNo}p1m1`, description: `${concept} mix-up` }] }],
});
const tests: ProfileTest[] = [
  { id: 'm', title: 'Maths', subject: 'Maths', date: '2026-10-01', scheme: [q('1', 'Algebra', 4, 'calculate'), q('2', 'Geometry', 4, 'diagram')] },
  { id: 'p', title: 'Physics', subject: 'Physics', date: '2026-11-01', scheme: [q('1', 'Motion', 4), q('2', 'Optics', 4)] },
];
const sheet = (studentId: string, testId: string, a: number, b: number, mix = false): ProfileSheet => ({
  testId,
  studentId,
  questions: [
    { qNo: '1', results: [{ pointId: 'q1p1', result: 'got' }], marks: { q1p1: a } },
    { qNo: '2', results: [{ pointId: 'q2p1', result: mix ? 'mixup' : 'partial', mixupId: mix ? 'q2p1m1' : undefined }], marks: { q2p1: b } },
  ],
});

describe('buildProfile', () => {
  const sheets = [sheet('s1', 'm', 4, 1, true), sheet('s1', 'p', 3, 4), sheet('s2', 'm', 2, 2), sheet('s2', 'p', 2, 2)];
  const p = buildProfile(tests, sheets, 's1');
  it('computes overall, per-subject and class figures', () => {
    expect(p.overall).toMatchObject({ got: 12, max: 16 });
    expect(p.subjects.map((s) => [s.subject, s.got, s.max])).toEqual([
      ['Maths', 5, 8],
      ['Physics', 7, 8],
    ]);
    expect(p.subjects[0].classPct).toBeCloseTo(9 / 16);
    expect(p.classOverall).toBeCloseTo(20 / 32);
  });
  it('names strengths and areas to improve by topic, and repeated mix-ups', () => {
    expect(p.strengths.map((t) => t.concept)).toEqual(['Algebra', 'Optics', 'Motion']);
    expect(p.improve.map((t) => t.concept)).toEqual(['Geometry']);
    expect(p.mixups[0]).toMatchObject({ concept: 'Geometry', count: 1 });
  });
  it('ignores other students and unknown tests', () => {
    const solo = buildProfile(tests, [sheet('s9', 'x', 4, 4), ...sheets], 's2');
    expect(solo.overall).toMatchObject({ got: 8, max: 16 });
    expect(solo.strengths).toEqual([]);
  });
});

describe('profileReady (plan property 7)', () => {
  it('hides profiles for students with fewer than 3 confirmed tests', () => {
    const p = buildProfile(tests, [sheet('s1', 'm', 4, 1), sheet('s1', 'p', 3, 4)], 's1');
    expect(profileReady(p)).toBe(false);
    const three = buildProfile([...tests, { ...tests[0], id: 'm2' }], [sheet('s1', 'm', 4, 1), sheet('s1', 'p', 3, 4), sheet('s1', 'm2', 1, 1)], 's1');
    expect(profileReady(three)).toBe(true);
  });
});
