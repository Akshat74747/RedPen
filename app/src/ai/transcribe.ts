import { imagePart, runAI, type AIResult } from './hybrid';
import { TRANSCRIBE_PROMPT } from './prompts';
import { transcribeSchema } from './schemas';
import { normalizeLines } from '../core/modelOutput';

export interface TranscribeOutput {
  lines: string[];
}

/**
 * Transcribe one masked answer image. ONLY_ON_DEVICE unless cloudConsent.
 * The image passed here must already have the header/name region masked.
 */
export async function transcribe(maskedJpegBase64: string, cloudConsent = false): Promise<AIResult<TranscribeOutput>> {
  const r = await runAI<TranscribeOutput>({
    purpose: 'transcribe',
    studentData: true,
    cloudConsent,
    parts: [TRANSCRIBE_PROMPT, imagePart(maskedJpegBase64, 'image/jpeg')],
    schema: transcribeSchema,
  });
  return { ...r, data: { lines: normalizeLines(r.data.lines) } };
}
