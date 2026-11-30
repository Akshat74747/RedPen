// Reteach drafting (plan 7.7): ONLY_IN_CLOUD with public data only. The outbound guard rejects any
// payload that is not exactly {grade, subject, chapter, conceptName, mixupDescriptions}, and scans it
// against the device's roster names, roll numbers, transcripts and evidence quotes.
import { guardOutbound, type SensitiveContext } from '../core/outboundGuard';
import { runAI, type AIResult } from './hybrid';
import { reteachPrompt, type ReteachInput } from './prompts';
import { reteachSchema } from './schemas';

export interface ReteachPlan {
  activityTitle: string;
  activitySteps: string[];
  minutes: number;
  practice: { question: string; answer: string }[];
}

export async function draftReteach(input: ReteachInput, ctx: SensitiveContext): Promise<AIResult<ReteachPlan> & { payload: ReteachInput }> {
  const payload = guardOutbound('reteach', {
    grade: input.grade,
    subject: input.subject,
    chapter: input.chapter,
    conceptName: input.conceptName,
    mixupDescriptions: input.mixupDescriptions.slice(0, 5),
  }, ctx);
  const r = await runAI<ReteachPlan>({ purpose: 'reteach', studentData: false, parts: [reteachPrompt(payload)], schema: reteachSchema });
  return { ...r, payload };
}
