// Build the outbound-guard context from what is on this device for a test: roster names and roll
// numbers, transcript lines and evidence quotes. Used to scan anything that leaves the device.
import type { SensitiveContext } from '../core/outboundGuard';
import { store } from '../data/localStore';

export async function sensitiveContextFor(testId: string): Promise<SensitiveContext> {
  const test = await store.getTest(testId);
  const cls = test ? await store.getClass(test.classId) : undefined;
  const sheets = await store.sheetsForTest(testId);
  return {
    names: cls?.students.map((s) => s.name) ?? [],
    rollNos: cls?.students.map((s) => s.rollNo) ?? [],
    transcriptLines: sheets.flatMap((s) => [
      ...(s.transcript?.flat() ?? []),
      // Typed answers (no transcript) and split answer text are scanned too.
      // Single letters (MCQ answers) are skipped: they would block public answer keys like "B".
      ...(s.questions?.flatMap((q) => (q.text ? q.text.split('\n').filter((l) => l.trim().length >= 4) : [])) ?? []),
    ]),
    evidence: sheets.flatMap((s) => s.questions?.flatMap((q) => q.results.map((r) => r.evidence ?? '').filter(Boolean)) ?? []),
  };
}
