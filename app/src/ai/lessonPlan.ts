// Lesson plan drafting: ONLY_IN_CLOUD with public curriculum names and class-level aggregates only.
// The outbound guard allows exactly {grade, subject, chapter, periods, minutesPerPeriod,
// concepts[{name, lostPct (rounded), mixups}]} and scans it against roster names, roll numbers,
// transcripts and evidence quotes on this device.
import { normalizePlan, type LessonPlan } from '../core/lessonPlan';
import { guardOutbound, type SensitiveContext } from '../core/outboundGuard';
import { runAI } from './hybrid';
import { lessonPlanPrompt, type LessonPlanInput } from './prompts';
import { lessonPlanSchema } from './schemas';

export async function draftLessonPlan(input: LessonPlanInput, ctx: SensitiveContext) {
  const payload = guardOutbound('lessonPlan', input, ctx);
  const r = await runAI<LessonPlan>({ purpose: 'lessonPlan', studentData: false, parts: [lessonPlanPrompt(payload)], schema: lessonPlanSchema });
  r.data = normalizePlan(r.data, payload.periods);
  if (!r.data.periods.length) throw new Error('The lesson plan came back empty. Try again.');
  return { ...r, payload };
}
