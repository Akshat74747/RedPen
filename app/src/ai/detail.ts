// Detailed answer key (worked solutions, marking notes, Bloom level, optional figure).
// ONLY_IN_CLOUD with public question-paper material; every payload passes the outbound guard.
import { detailInput, toDetail, toFigure, type RawDetail } from '../core/detail';
import { guardOutbound } from '../core/outboundGuard';
import type { QuestionDetail, SchemeQuestion } from '../core/types';
import { runAI } from './hybrid';
import { detailPrompt, figurePrompt } from './prompts';
import { detailSchema, figureSchema } from './schemas';

export async function draftDetail(q: SchemeQuestion, ctx: { subject: string; chapter: string; syllabus: string }): Promise<QuestionDetail> {
  const payload = guardOutbound('detail', detailInput(q, ctx.subject, ctx.chapter));
  const r = await runAI<RawDetail>({ purpose: 'detail', studentData: false, parts: [detailPrompt(payload, ctx.syllabus)], schema: detailSchema });
  return toDetail(r.data);
}

export async function draftFigure(q: SchemeQuestion, ctx: { subject: string; chapter: string }) {
  const payload = guardOutbound('detail', detailInput(q, ctx.subject, ctx.chapter));
  const r = await runAI<{ figureTitle: string; figureSvg: string }>({ purpose: 'detail', studentData: false, parts: [figurePrompt(payload)], schema: figureSchema });
  const f = toFigure(r.data);
  if (!f) throw new Error('The drawing came back empty or unsafe. Try again.');
  return f;
}

/** Draft details for many questions concurrently; onEach is called as each one lands. */
export async function draftDetails(
  qs: SchemeQuestion[],
  ctx: { subject: string; chapter: string; syllabus: string },
  onEach: (qNo: string, d: QuestionDetail | Error) => void,
  concurrency = 8,
): Promise<void> {
  let next = 0;
  async function worker() {
    while (next < qs.length) {
      const q = qs[next++];
      try {
        onEach(q.qNo, await draftDetail(q, ctx));
      } catch (e) {
        onEach(q.qNo, e instanceof Error ? e : new Error(String(e)));
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, qs.length) }, worker));
}
