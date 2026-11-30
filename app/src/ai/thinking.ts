// Cloud "thinking" level per AI task. Gemini 3.x thinks by default, which made scheme drafting take
// ~98 s; these presets (LOW is the lowest gemini-3.8-flash accepts; MINIMAL is rejected) keep cloud calls fast enough for a teacher (and the demo). On-device ignores them.
export type ThinkingPreset = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';

export const THINKING: Record<string, ThinkingPreset> = {
  scheme: 'LOW',
  reteach: 'LOW',
  classify: 'LOW',
  feedback: 'LOW',
  transcribe: 'LOW',
  warmup: 'LOW',
  detail: 'LOW',
  lessonPlan: 'LOW',
  summary: 'LOW',
};
