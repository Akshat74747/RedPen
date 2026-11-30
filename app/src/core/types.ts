// Shared domain types. Pure: no Firebase, no DOM.

export type Skill = 'explain' | 'setup' | 'calculate' | 'recall' | 'diagram' | 'write';

export interface Mixup {
  id: string;
  description: string;
}

export interface SchemePoint {
  id: string;
  text: string;
  marks: number;
  conceptKey: string;
  conceptName: string;
  skill: Skill;
  mixups: Mixup[];
  /** Short phrases a correct answer typically uses (drafted in the cloud from public material). */
  lookFor?: string[];
}

export interface SchemeQuestion {
  qNo: string;
  maxMarks: number;
  /** Question text as it appears on the paper (public). */
  question?: string;
  /** Generated answer key: correct option for MCQs, concise model answer otherwise (public). */
  answerKey?: string;
  points: SchemePoint[];
  /** Detailed key (cloud, public): worked solution steps, marking notes, curriculum tags, optional figure. */
  detail?: QuestionDetail;
}

export const BLOOM = ['Remembering', 'Understanding', 'Applying', 'Analysing', 'Evaluating', 'Creating'] as const;
export type Bloom = (typeof BLOOM)[number];

export interface QuestionDetail {
  solution: string[];
  markingNotes: string;
  topic: string;
  bloom: Bloom;
  /** Sanitised SVG markup, rendered only through <img> (scripts never run). */
  figure?: { title: string; svg: string };
}

export type ModelResult = 'got' | 'missing' | 'partial' | 'mixup' | 'calc_slip' | 'unreadable';
export type FinalResult = ModelResult | 'needs_review';

export interface PointResult {
  pointId: string;
  result: FinalResult;
  mixupId?: string;
  evidence?: string;
  /** Who decided: the model (verified), deterministic code, or the teacher. */
  decidedBy: 'model' | 'code' | 'teacher';
  reason?: string;
}

/** A teacher-confirmed result for one point on one student's sheet. */
export interface ConfirmedPoint {
  pointId: string;
  result: ModelResult; // needs_review must be resolved before confirming
  mixupId?: string;
  marks: number;
}

export interface ConfirmedSheet {
  studentId: string; // local id only; never leaves the device
  testId: string;
  points: ConfirmedPoint[];
}

/** Aggregate stats for one concept in one test (the only student-derived data published). */
export interface ConceptStat {
  n: number;
  got: number;
  missing: number;
  partial: number;
  mixup: number;
  calcSlip: number;
  mixups: Record<string, number>;
  suppressed: boolean;
}

export const MIN_GROUP = 5;

export function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** conceptKey = subject:chapter:slug (plan 7.1). */
export function conceptKey(subject: string, chapter: string, conceptName: string): string {
  return `${slugify(subject)}:${slugify(chapter)}:${slugify(conceptName)}`;
}
