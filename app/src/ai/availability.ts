// Chrome built-in AI (Gemini Nano) availability via the Prompt API global.
// Firebase AI Logic uses the same model; this only reports status for the UI.

export type NanoStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported';

interface LanguageModelGlobal {
  availability(options?: unknown): Promise<string>;
}

function getLM(): LanguageModelGlobal | undefined {
  return (globalThis as unknown as { LanguageModel?: LanguageModelGlobal }).LanguageModel;
}

export async function getNanoStatus(): Promise<NanoStatus> {
  const lm = getLM();
  if (!lm) return 'unsupported';
  try {
    const s = await lm.availability({
      expectedInputs: [{ type: 'text', languages: ['en'] }, { type: 'image' }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
    if (s === 'available' || s === 'downloadable' || s === 'downloading' || s === 'unavailable') return s;
    // Older Chrome builds used 'readily' / 'after-download' / 'no'.
    if (s === 'readily') return 'available';
    if (s === 'after-download') return 'downloadable';
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export const NANO_STATUS_LABEL: Record<NanoStatus, string> = {
  available: 'Ready on this laptop',
  downloadable: 'Not downloaded yet (click Prepare)',
  downloading: 'Downloading model…',
  unavailable: 'Not available on this device',
  unsupported: 'This browser has no built-in AI (needs Chrome desktop 139+)',
};
