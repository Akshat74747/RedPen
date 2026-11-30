// Parallel answer-key / marking-scheme drafting: the paper is split into question chunks that are
// drafted concurrently and merged in order. Measured: one 35-question call took ~56 s at LOW thinking.
// The generator is injected so the app (firebase/ai) and the evaluation scripts (REST) share this code.
import { chunkPaper } from '../core/paperSplit';
import { normalizeDraft, type DraftIssue, type DraftQuestion } from '../core/schemeDraft';
import type { SchemeQuestion } from '../core/types';
import type { JsonSchema } from '../core/validate';
import { schemePrompt } from './prompts';
import { schemeSchema } from './schemas';

export type SchemeGen = (prompt: string, schema: JsonSchema) => Promise<{ data: { questions: DraftQuestion[] } }>;

export interface ParallelDraft {
  scheme: SchemeQuestion[];
  issues: DraftIssue[];
  chunks: number;
  missing: string[];
}

export async function draftSchemeParallel(
  gen: SchemeGen,
  input: { questionPaper: string; syllabus: string; teacherKey?: string; subject: string; chapter: string },
  chunkSize = 9,
): Promise<ParallelDraft> {
  const chunks = chunkPaper(input.questionPaper, chunkSize);
  const results = await Promise.all(
    chunks.map((c) =>
      gen(
        schemePrompt(c.text, input.syllabus, input.teacherKey) +
          (c.qNos.length ? `\n\nDraft ONLY these questions: ${c.qNos.join(', ')}.` : ''),
        schemeSchema,
      ),
    ),
  );
  const all: DraftQuestion[] = results.flatMap((r, i) => {
    const allowed = new Set(chunks[i].qNos);
    return r.data.questions.filter((q) => allowed.size === 0 || allowed.has(String(q.qNo).replace(/\D/g, '')));
  });
  all.sort((a, b) => Number(String(a.qNo).replace(/\D/g, '')) - Number(String(b.qNo).replace(/\D/g, '')));
  const { scheme, issues } = normalizeDraft({ questions: all }, input.subject, input.chapter);
  const expected = chunks.flatMap((c) => c.qNos);
  const got = new Set(scheme.map((q) => q.qNo));
  const missing = expected.filter((q) => !got.has(q));
  for (const m of missing) issues.push({ qNo: m, message: 'question was not drafted; add it by hand' });
  return { scheme, issues, chunks: chunks.length, missing };
}
