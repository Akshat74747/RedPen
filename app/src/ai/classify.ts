import { runAI, type AIResult } from './hybrid';
import { classifyPrompt, type PromptPoint } from './prompts';
import { classifySchemaFor } from './schemas';
import { localIds, remapResults } from '../core/modelOutput';

export type ModelResult = 'got' | 'missing' | 'partial' | 'mixup' | 'calc_slip' | 'unreadable';

export interface RawPointResult {
  pointId: string;
  result: ModelResult;
  mixupId?: string;
  evidence?: string;
}

/**
 * Raw model classification for one answer, returned with the caller's point ids.
 * The prompt uses short ids (p1, m1) because small on-device models do not echo long ids reliably.
 * Callers MUST pass the output through core/verifier.
 */
export async function classifyAnswer(
  transcript: string,
  points: PromptPoint[],
  cloudConsent = false,
): Promise<AIResult<{ results: RawPointResult[] }>> {
  const ids = localIds(points);
  const r = await runAI<{ results: RawPointResult[] }>({
    purpose: 'classify',
    studentData: true,
    cloudConsent,
    parts: [classifyPrompt(transcript, ids.local)],
    schema: classifySchemaFor(points.length),
  });
  return { ...r, data: { results: remapResults(r.data.results, ids) } };
}
