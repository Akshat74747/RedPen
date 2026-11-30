// Demo data: a fictional class with a test whose public scheme is pre-drafted. Four students have
// synthetic handwritten sheets to read live; the other 26 come with deterministic pre-confirmed results
// so class insights have real counts (groups under 5 are hidden). All names are fictional.
import { suggestedMarks } from '../core/marks';
import type { ModelResult, PointResult, SchemeQuestion } from '../core/types';
import { EXTRA_SUBJECTS, seededSubjectQuestions, specPaper, specScheme } from './seedSubjects';
import { store, sheetId, type ClassRecord, type QuestionWork, type SheetRecord, type TestRecord } from './localStore';

export const DEMO_TEST_ID = 'demo-ds-unit1';
export const DEMO_CLASS_ID = 'DS-A';
export const DEMO_QUIZ_ID = 'demo-ds-quiz1';

// An earlier short quiz on the same chapter (same concept keys), before reteaching, so Insights can
// show a follow-up ("Quiz 1: 70% lost marks -> Unit Test 1: 46%").
const QUIZ_QNOS = ['19', '22', '26', '29', '31', '33'];
const QUIZ_WEAK: Record<string, { lose: number; mixup?: number }> = {
  '2': { lose: 0.7, mixup: 0.8 }, // overfitting vs underfitting (was Q22)
  '4': { lose: 0.6 }, // normalise for K-NN (was Q29)
  '5': { lose: 0.55, mixup: 0.8 }, // K in K-means (was Q31)
  '3': { lose: 0.3, mixup: 0.5 }, // structured vs semi-structured (was Q26)
};

/** Renumber a subset of the unit test as a 6-question quiz; concept keys are unchanged. */
function quizScheme(scheme: SchemeQuestion[]): SchemeQuestion[] {
  return QUIZ_QNOS.map((old, i) => {
    const q = scheme.find((x) => x.qNo === old)!;
    const qNo = String(i + 1);
    const { detail: _detail, ...rest } = q;
    return {
      ...rest,
      qNo,
      points: q.points.map((p, j) => ({
        ...p,
        id: `q${qNo}p${j + 1}`,
        mixups: p.mixups.map((m, k) => ({ ...m, id: `q${qNo}p${j + 1}m${k + 1}` })),
      })),
    };
  });
}

const NAMES = [
  'Aarav Mehta', 'Diya Kapoor', 'Ishaan Rao', 'Kavya Menon', 'Arjun Bhatt', 'Saanvi Joshi', 'Vihaan Gupta', 'Ananya Das',
  'Reyansh Pillai', 'Myra Kulkarni', 'Aditya Sen', 'Anika Reddy', 'Krish Malhotra', 'Tara Bose', 'Dhruv Chawla', 'Ira Sharma',
  'Kabir Anand', 'Meher Gill', 'Rudra Nanda', 'Zara Qureshi', 'Om Prakash', 'Siya Varghese', 'Neel Agarwal', 'Aisha Khan',
  'Yash Tiwari', 'Riya Banerjee',
];

/** Mulberry32: tiny deterministic PRNG. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Per-question chance that a student loses the point, and how they lose it.
const WEAK: Record<string, { lose: number; mixup?: number }> = {
  '22': { lose: 0.45, mixup: 0.75 }, // overfitting vs underfitting
  '29': { lose: 0.4 }, // why normalise for K-NN
  '31': { lose: 0.3, mixup: 0.8 }, // K in K-means vs K in K-NN
  '34': { lose: 0.3 }, // comparing SVM margins
  '26': { lose: 0.2, mixup: 0.5 },
};
const BASE_LOSE = 0.06;

function seededQuestions(scheme: SchemeQuestion[], r: () => number, ability: number, weak: Record<string, { lose: number; mixup?: number }> = WEAK): QuestionWork[] {
  return scheme.map((q) => {
    const results: PointResult[] = [];
    const marks: Record<string, number> = {};
    const isMcq = q.maxMarks === 1 && q.points.length === 1 && /^[A-D]\b/.test(q.answerKey ?? '');
    for (const p of q.points) {
      const w = weak[q.qNo];
      const lose = Math.min(0.95, Math.max(0.02, (w?.lose ?? BASE_LOSE) + (0.5 - ability) * 0.25));
      let result: ModelResult = 'got';
      let mixupId: string | undefined;
      if (r() < lose) {
        if (isMcq) result = 'missing';
        else if (w?.mixup && p.mixups.length && r() < w.mixup) {
          result = 'mixup';
          mixupId = p.mixups[0].id;
        } else result = r() < 0.4 ? 'partial' : 'missing';
      }
      results.push({ pointId: p.id, result, mixupId, decidedBy: 'teacher' });
      marks[p.id] = suggestedMarks(result, p.marks);
    }
    const correct = /^\s*([A-D])/.exec(q.answerKey ?? '')?.[1];
    const letter = isMcq ? (results[0].result === 'got' ? correct : ['A', 'B', 'C', 'D'].filter((l) => l !== correct)[Math.floor(r() * 3)]) : undefined;
    return { qNo: q.qNo, text: '', letter, results, marks };
  });
}

export async function loadDemo(): Promise<void> {
  const base = import.meta.env.BASE_URL;
  const [paper, syllabus, key, schemeJson, sheets] = await Promise.all([
    fetch(`${base}demo/question-paper.txt`).then((r) => r.text()),
    fetch(`${base}demo/syllabus.txt`).then((r) => r.text()),
    fetch(`${base}demo/teacher-key.txt`).then((r) => r.text()),
    fetch(`${base}demo/scheme.json`).then((r) => r.json()),
    fetch(`${base}demo/sheets.json`).then((r) => r.json()) as Promise<{ id: string; name: string; roll: string; pages: string[] }[]>,
  ]);
  const scheme = (schemeJson as { scheme: SchemeQuestion[] }).scheme;

  const students = [
    ...sheets.map((s) => ({ id: s.id, rollNo: s.roll, name: s.name })),
    ...NAMES.map((n, i) => ({ id: `demo_s${i + 1}`, rollNo: `DS-${String(40 + i).padStart(2, '0')}`, name: n })),
  ];
  const cls: ClassRecord = { id: DEMO_CLASS_ID, name: 'Data Science · Section A', students };
  await store.putClass(cls);

  const test: TestRecord = {
    id: DEMO_TEST_ID,
    title: 'Data Science · Unit Test 1',
    classId: DEMO_CLASS_ID,
    section: 'A',
    subject: 'Data Science',
    chapter: 'Unit 1',
    grade: 'UG Year 1',
    date: new Date().toISOString().slice(0, 10),
    questionPaper: paper,
    syllabus,
    teacherKey: key,
    scheme,
    schemeApproved: true,
    createdAt: Date.now(),
    demo: true,
  };
  await store.putTest(test);
  await store.deleteStudentData(DEMO_TEST_ID);

  // Four synthetic sheets: images only, to be read on the laptop.
  for (const s of sheets) {
    const pages = await Promise.all(s.pages.map((p) => fetch(`${base}${p}`).then((r) => r.blob())));
    const rec: SheetRecord = {
      id: sheetId(DEMO_TEST_ID, s.id),
      testId: DEMO_TEST_ID,
      studentId: s.id,
      pages,
      // Header box on these sheets: top ~10% (name + roll). Teacher can redraw it.
      headerBox: { x: 0, y: 0, w: 1, h: 0.105 },
      status: 'new',
    };
    await store.putSheet(rec);
  }
  // Twenty-six pre-confirmed results.
  for (let i = 0; i < NAMES.length; i++) {
    const r = rng(7919 * (i + 1));
    const ability = r();
    const rec: SheetRecord = {
      id: sheetId(DEMO_TEST_ID, `demo_s${i + 1}`),
      testId: DEMO_TEST_ID,
      studentId: `demo_s${i + 1}`,
      pages: [],
      status: 'confirmed',
      confirmedAt: Date.now(),
      questions: seededQuestions(scheme, r, ability),
      seeded: true,
    };
    await store.putSheet(rec);
  }
  // Earlier quiz (follow-up comparison), all 30 students pre-confirmed.
  const quiz = quizScheme(scheme);
  await store.putTest({
    ...test,
    id: DEMO_QUIZ_ID,
    title: 'Data Science · Quiz 1',
    date: '2026-11-02',
    questionPaper: quiz.map((q) => `${q.qNo}. ${q.question} (${q.maxMarks} marks)`).join(String.fromCharCode(10)),
    teacherKey: undefined,
    scheme: quiz,
    createdAt: Date.parse('2026-11-02'),
  });
  await store.deleteStudentData(DEMO_QUIZ_ID);
  for (let i = 0; i < students.length; i++) {
    const st = students[i];
    const r = rng(104729 * (i + 3));
    const ability = r();
    await store.putSheet({
      id: sheetId(DEMO_QUIZ_ID, st.id),
      testId: DEMO_QUIZ_ID,
      studentId: st.id,
      pages: [],
      status: 'confirmed',
      confirmedAt: Date.parse('2026-11-02'),
      questions: seededQuestions(quiz, r, ability, QUIZ_WEAK),
      seeded: true,
    });
  }

  // Three more subject tests (fictional), so per-student profiles can compare subjects and topics.
  const hash = (t: string) => [...t].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
  const SYNTH_ABILITY = [0.85, 0.6, 0.45, 0.65];
  for (const spec of EXTRA_SUBJECTS) {
    const scheme = specScheme(spec);
    await store.putTest({
      id: spec.id,
      title: spec.title,
      classId: DEMO_CLASS_ID,
      section: 'A',
      subject: spec.subject,
      chapter: spec.chapter,
      grade: 'UG Year 1',
      date: spec.date,
      questionPaper: specPaper(spec),
      syllabus: spec.chapter,
      scheme,
      schemeApproved: true,
      createdAt: Date.parse(spec.date),
      demo: true,
    });
    await store.deleteStudentData(spec.id);
    for (let i = 0; i < students.length; i++) {
      const st = students[i];
      const k = i - sheets.length;
      const base = k >= 0 ? rng(7919 * (k + 1))() : SYNTH_ABILITY[i] ?? 0.6;
      const r = rng(hash(`${st.id}:${spec.id}`));
      const aptitude = Math.min(1, Math.max(0, base + (r() - 0.5) * 0.5));
      const topicOffset = Object.fromEntries([...new Set(spec.questions.map((x) => x.concept))].map((c) => [c, (r() - 0.5) * 0.5]));
      await store.putSheet({
        id: sheetId(spec.id, st.id),
        testId: spec.id,
        studentId: st.id,
        pages: [],
        status: 'confirmed',
        confirmedAt: Date.parse(spec.date),
        questions: seededSubjectQuestions(spec, scheme, r, aptitude, topicOffset),
        seeded: true,
      });
    }
  }
  await store.setMeta('demoLoaded', true);
}
