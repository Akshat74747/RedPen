// Detailed answer key: build the (public) model input for one question and turn the model output
// into a QuestionDetail. Pure; shared by the app and the evaluation/demo scripts.
import { sanitizeSvg } from './svg';
import { BLOOM, type Bloom, type QuestionDetail, type SchemeQuestion } from './types';

export const isMcqQuestion = (q: SchemeQuestion) => q.maxMarks === 1 && q.points.length === 1 && /^[A-D]\b/.test(q.answerKey ?? '');

export interface RawDetail {
  solution: string[];
  markingNotes: string;
  topic: string;
  bloom: string;
  figureTitle: string;
  figureSvg: string;
}

export function detailInput(q: SchemeQuestion, subject: string, chapter: string) {
  return {
    subject,
    chapter,
    qNo: q.qNo,
    question: (q.question ?? '').slice(0, 1000),
    maxMarks: q.maxMarks,
    answerKey: (q.answerKey ?? '').slice(0, 1000),
    points: q.points.map((p) => ({ text: p.text.slice(0, 500), marks: p.marks })),
    mcq: isMcqQuestion(q),
  };
}

export function toFigure(raw: { figureTitle: string; figureSvg: string }): QuestionDetail['figure'] | undefined {
  const svg = sanitizeSvg(raw.figureSvg ?? '');
  return svg ? { title: raw.figureTitle?.trim() || 'Figure', svg } : undefined;
}

export function toDetail(raw: RawDetail): QuestionDetail {
  const bloom: Bloom = (BLOOM as readonly string[]).includes(raw.bloom) ? (raw.bloom as Bloom) : 'Understanding';
  const svg = sanitizeSvg(raw.figureSvg ?? '');
  return {
    solution: raw.solution.map((s) => s.trim().replace(/^(?:step\s*)?\d+\s*[:.)\-]\s*/i, '')).filter(Boolean).slice(0, 10),
    markingNotes: raw.markingNotes.trim(),
    topic: raw.topic.trim(),
    bloom,
    ...(svg ? { figure: { title: raw.figureTitle?.trim() || 'Figure', svg } } : {}),
  };
}
