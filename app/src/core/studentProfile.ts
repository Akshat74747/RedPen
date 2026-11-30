// Per-student profile across tests: overall and per-subject averages, topic (concept) and skill
// breakdowns, strengths and areas to improve, compared with the class. Pure; runs on the teacher's
// device only (student-level data never leaves it).
import type { SchemeQuestion, Skill } from './types';

export interface ProfileTest {
  id: string;
  title: string;
  subject: string;
  date: string;
  scheme: SchemeQuestion[];
}

export interface ProfileSheet {
  testId: string;
  studentId: string;
  questions: { qNo: string; results: { pointId: string; result: string; mixupId?: string }[]; marks: Record<string, number> }[];
}

export interface Score {
  got: number;
  max: number;
  pct: number; // 0..1
}

export interface TopicScore extends Score {
  subject: string;
  concept: string;
  classPct: number | null;
}

export interface SubjectScore extends Score {
  subject: string;
  tests: number;
  classPct: number | null;
}

export interface StudentProfile {
  overall: Score;
  classOverall: number | null;
  subjects: SubjectScore[];
  topics: TopicScore[];
  skills: (Score & { skill: Skill })[];
  tests: (Score & { testId: string; title: string; subject: string; date: string; classPct: number | null })[];
  strengths: TopicScore[];
  improve: TopicScore[];
  mixups: { subject: string; concept: string; description: string; count: number }[];
}

const score = (got: number, max: number): Score => ({ got, max, pct: max > 0 ? got / max : 0 });

interface Acc {
  got: number;
  max: number;
}
const add = (m: Map<string, Acc>, k: string, got: number, max: number) => {
  const a = m.get(k) ?? { got: 0, max: 0 };
  a.got += got;
  a.max += max;
  m.set(k, a);
};

/** Accumulate one sheet into subject / topic / skill / test maps. */
function accumulate(test: ProfileTest, sheet: ProfileSheet, maps: { subj: Map<string, Acc>; topic: Map<string, Acc>; skill: Map<string, Acc>; test: Map<string, Acc> }) {
  for (const q of test.scheme) {
    const w = sheet.questions.find((x) => x.qNo === q.qNo);
    for (const p of q.points) {
      const got = Math.min(p.marks, w?.marks[p.id] ?? 0);
      add(maps.subj, test.subject, got, p.marks);
      add(maps.topic, `${test.subject}\u0000${p.conceptName}`, got, p.marks);
      add(maps.skill, p.skill, got, p.marks);
      add(maps.test, test.id, got, p.marks);
    }
  }
}

const newMaps = () => ({ subj: new Map<string, Acc>(), topic: new Map<string, Acc>(), skill: new Map<string, Acc>(), test: new Map<string, Acc>() });

/**
 * @param tests  the class's tests
 * @param sheets confirmed sheets of the whole class (for class comparisons)
 * @param studentId the student
 * @param minTopicMarks topics with fewer possible marks are not called strengths/weaknesses
 */
export function buildProfile(tests: ProfileTest[], sheets: ProfileSheet[], studentId: string, minTopicMarks = 2): StudentProfile {
  const byId = new Map(tests.map((t) => [t.id, t]));
  const mine = newMaps();
  const cls = newMaps();
  const mixCount = new Map<string, { subject: string; concept: string; description: string; count: number }>();

  for (const s of sheets) {
    const t = byId.get(s.testId);
    if (!t) continue;
    accumulate(t, s, cls);
    if (s.studentId !== studentId) continue;
    accumulate(t, s, mine);
    for (const q of t.scheme) {
      const w = s.questions.find((x) => x.qNo === q.qNo);
      for (const r of w?.results ?? []) {
        if (r.result !== 'mixup' || !r.mixupId) continue;
        const p = q.points.find((x) => x.id === r.pointId);
        const m = p?.mixups.find((x) => x.id === r.mixupId);
        if (!p || !m) continue;
        const k = `${t.subject}\u0000${m.description}`;
        const e = mixCount.get(k) ?? { subject: t.subject, concept: p.conceptName, description: m.description, count: 0 };
        e.count++;
        mixCount.set(k, e);
      }
    }
  }

  const clsPct = (m: Map<string, Acc>, k: string) => {
    const a = m.get(k);
    return a && a.max > 0 ? a.got / a.max : null;
  };

  const subjects: SubjectScore[] = [...mine.subj.entries()]
    .map(([subject, a]) => ({
      subject,
      ...score(a.got, a.max),
      tests: tests.filter((t) => t.subject === subject && sheets.some((s) => s.testId === t.id && s.studentId === studentId)).length,
      classPct: clsPct(cls.subj, subject),
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject));

  const topics: TopicScore[] = [...mine.topic.entries()].map(([k, a]) => {
    const [subject, concept] = k.split('\u0000');
    return { subject, concept, ...score(a.got, a.max), classPct: clsPct(cls.topic, k) };
  });

  const skills = [...mine.skill.entries()].map(([skill, a]) => ({ skill: skill as Skill, ...score(a.got, a.max) })).sort((a, b) => b.pct - a.pct);

  const testsOut = tests
    .filter((t) => mine.test.has(t.id))
    .map((t) => {
      const a = mine.test.get(t.id)!;
      return { testId: t.id, title: t.title, subject: t.subject, date: t.date, ...score(a.got, a.max), classPct: clsPct(cls.test, t.id) };
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const totalGot = [...mine.subj.values()].reduce((x, a) => x + a.got, 0);
  const totalMax = [...mine.subj.values()].reduce((x, a) => x + a.max, 0);
  const cGot = [...cls.subj.values()].reduce((x, a) => x + a.got, 0);
  const cMax = [...cls.subj.values()].reduce((x, a) => x + a.max, 0);

  const eligible = topics.filter((t) => t.max >= minTopicMarks);
  // Strength: high score AND not below the class. Improve: lowest scores, below 60%.
  const strengths = eligible
    .filter((t) => t.pct >= 0.75 && (t.classPct === null || t.pct >= t.classPct - 1e-9))
    .sort((a, b) => b.pct - a.pct || b.pct - (b.classPct ?? 0) - (a.pct - (a.classPct ?? 0)) || b.max - a.max)
    .slice(0, 5);
  const improve = eligible
    .filter((t) => t.pct < 0.6)
    .sort((a, b) => a.pct - b.pct || b.max - a.max)
    .slice(0, 5);

  return {
    overall: score(totalGot, totalMax),
    classOverall: cMax > 0 ? cGot / cMax : null,
    subjects,
    topics: topics.sort((a, b) => a.subject.localeCompare(b.subject) || b.pct - a.pct),
    skills,
    tests: testsOut,
    strengths,
    improve,
    mixups: [...mixCount.values()].sort((a, b) => b.count - a.count).slice(0, 5),
  };
}

/** Compact, name-free summary text for the on-device model. */
export function profileForPrompt(p: StudentProfile): string {
  const pc = (x: number) => `${Math.round(x * 100)}%`;
  return [
    `Overall: ${pc(p.overall.pct)}${p.classOverall !== null ? ` (class ${pc(p.classOverall)})` : ''}.`,
    `Subjects: ${p.subjects.map((s) => `${s.subject} ${pc(s.pct)}${s.classPct !== null ? ` (class ${pc(s.classPct)})` : ''}`).join('; ')}.`,
    p.strengths.length ? `Strong topics: ${p.strengths.map((t) => `${t.concept} (${t.subject}) ${pc(t.pct)}`).join('; ')}.` : '',
    p.improve.length ? `Weak topics: ${p.improve.map((t) => `${t.concept} (${t.subject}) ${pc(t.pct)}`).join('; ')}.` : '',
    p.mixups.length ? `Repeated mistakes: ${p.mixups.map((m) => m.description).join('; ')}.` : '',
    `Skills: ${p.skills.map((s) => `${s.skill} ${pc(s.pct)}`).join('; ')}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Plan 7.6: a profile is shown only after this many confirmed tests (fewer is not a pattern). */
export const MIN_PROFILE_TESTS = 3;
export const profileReady = (p: StudentProfile, min = MIN_PROFILE_TESTS) => p.tests.length >= min;
