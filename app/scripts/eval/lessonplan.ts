// Time one lesson-plan draft with the app's prompt, schema and guard (public aggregates only).
// Usage: tsx scripts/eval/lessonplan.ts [periods]
import { guardOutbound } from '../../src/core/outboundGuard';
import { lessonPlanPrompt, type LessonPlanInput } from '../../src/ai/prompts';
import { lessonPlanSchema } from '../../src/ai/schemas';
import { generate } from './aiLogic';

const input: LessonPlanInput = {
  grade: 'UG Year 1',
  subject: 'Data Science',
  chapter: 'Unit 1',
  periods: Number(process.argv[2] ?? 2),
  minutesPerPeriod: 40,
  concepts: [
    { name: 'Overfitting and underfitting', lostPct: 50, mixups: ['Calls it underfitting'] },
    { name: 'K-means clustering', lostPct: 40, mixups: ['K is the number of neighbours'] },
  ],
};
const t0 = Date.now();
const r = await generate<{ periods: unknown[]; title: string }>([lessonPlanPrompt(guardOutbound('lessonPlan', input))], lessonPlanSchema);
console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s, ${r.data.periods.length} periods: ${r.data.title}`);
console.log(JSON.stringify(r.data).length, 'chars');
