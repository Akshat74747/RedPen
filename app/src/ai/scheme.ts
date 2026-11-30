// Answer-key / marking-scheme drafting from public material only (ONLY_IN_CLOUD), in parallel chunks.
import { runAI } from './hybrid';
import { draftSchemeParallel, type ParallelDraft } from './schemeParallel';
import type { DraftQuestion } from '../core/schemeDraft';

export async function draftScheme(input: {
  questionPaper: string;
  syllabus: string;
  teacherKey?: string;
  subject: string;
  chapter: string;
}): Promise<ParallelDraft & { seconds: number }> {
  const t0 = performance.now();
  const draft = await draftSchemeParallel(
    (prompt, schema) => runAI<{ questions: DraftQuestion[] }>({ purpose: 'scheme', studentData: false, parts: [prompt], schema }),
    input,
  );
  return { ...draft, seconds: Math.round((performance.now() - t0) / 100) / 10 };
}
