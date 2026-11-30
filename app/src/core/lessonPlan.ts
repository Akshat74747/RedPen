// Lesson plan: the only student-derived input is class-level, from groups of 5+ students
// (suppressed groups are never used), rounded to the nearest 10%. Pure.
import { lostShare } from './aggregate';
import type { Bloom, ConceptStat, SchemeQuestion } from './types';

export interface LessonPeriod {
  period: number;
  concept: string;
  objectives: string[];
  outcomes: { text: string; bloom: Bloom }[];
  process: { engage: string; explore: string; explain: string; elaborate: string; evaluate: string };
  assessment: string[];
  resources: string[];
  skills: { skill: string; text: string }[];
}

export interface LessonPlan {
  title: string;
  topic: string;
  book: string;
  chapters: string[];
  periods: LessonPeriod[];
  practice: { question: string; answer: string }[];
}

export interface SavedLessonPlan {
  id: string;
  testId: string;
  createdAt: number;
  plan: LessonPlan;
  /** Exactly what was sent to the cloud. */
  payload: unknown;
  latencyMs: number;
  subject: string;
  grade: string;
  minutesPerPeriod: number;
}

/** Map free-text Bloom labels ("Apply", "application", "Analyze") to the six levels. */
export function toBloom(s: string): Bloom {
  const t = (s ?? '').toLowerCase();
  const m: [string, Bloom][] = [
    ['remem', 'Remembering'],
    ['recall', 'Remembering'],
    ['under', 'Understanding'],
    ['compreh', 'Understanding'],
    ['appl', 'Applying'],
    ['analy', 'Analysing'],
    ['evalu', 'Evaluating'],
    ['creat', 'Creating'],
  ];
  return m.find(([k]) => t.includes(k))?.[1] ?? 'Understanding';
}

/** Enforce what the (deliberately flat) schema cannot: period count, list sizes, Bloom labels. */
export function normalizePlan(p: LessonPlan, periods: number): LessonPlan {
  const list = (a: unknown, max: number) => (Array.isArray(a) ? a.map((x) => String(x).trim()).filter(Boolean).slice(0, max) : []);
  return {
    title: String(p.title ?? '').trim() || 'Reteaching lesson plan',
    topic: String(p.topic ?? '').trim(),
    book: String(p.book ?? '').trim(),
    chapters: list(p.chapters, 4),
    periods: (p.periods ?? []).slice(0, periods).map((r, i) => ({
      period: i + 1,
      concept: String(r.concept ?? '').trim(),
      objectives: list(r.objectives, 5),
      outcomes: (r.outcomes ?? []).slice(0, 5).map((o) => ({ text: String(o.text ?? '').trim(), bloom: toBloom(o.bloom) })),
      process: r.process,
      assessment: list(r.assessment, 5),
      resources: list(r.resources, 6),
      skills: (r.skills ?? []).slice(0, 4),
    })),
    practice: (p.practice ?? []).slice(0, 8),
  };
}

export function conceptCatalog(scheme: SchemeQuestion[]) {
  const m = new Map<string, { name: string; qNos: string[]; mixups: Map<string, string> }>();
  for (const q of scheme)
    for (const p of q.points) {
      const e = m.get(p.conceptKey) ?? { name: p.conceptName, qNos: [] as string[], mixups: new Map<string, string>() };
      if (!e.qNos.includes(q.qNo)) e.qNos.push(q.qNo);
      p.mixups.forEach((x) => e.mixups.set(x.id, x.description));
      m.set(p.conceptKey, e);
    }
  return m;
}

export function roundPct(share: number): number {
  return Math.min(100, Math.max(0, Math.round(share * 10) * 10));
}

/** Build the lesson-plan concepts from aggregate stats. Suppressed groups are skipped. */
export function lessonConcepts(scheme: SchemeQuestion[], stats: Record<string, ConceptStat>, keys: string[]) {
  const cat = conceptCatalog(scheme);
  const out: { name: string; lostPct: number; mixups: string[] }[] = [];
  for (const k of keys) {
    const s = stats[k];
    const info = cat.get(k);
    if (!s || s.suppressed || !info) continue;
    const share = lostShare(s);
    if (share === null) continue;
    const mixups = Object.entries(s.mixups)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => info.mixups.get(id))
      .filter((d): d is string => !!d)
      .slice(0, 3);
    out.push({ name: info.name, lostPct: roundPct(share), mixups });
  }
  return out.slice(0, 6);
}
