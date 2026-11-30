// The ONLY file that calls getGenerativeModel (plan section 6).
//
// Routing rules (plan section 1, hard rules 1 to 3):
//   - Public data (question paper, syllabus, concept names, mix-ups) -> ONLY_IN_CLOUD.
//   - Student data (answer images, transcripts, results) -> ONLY_ON_DEVICE.
//     Cloud only when the caller passes cloudConsent = true (teacher said Yes in ConsentDialog).
//   - PREFER_* modes are never used, so there is no silent fallback.
//   - The SDK's reported inferenceSource is checked against the requested mode: a student-data
//     call that comes back from the cloud without consent throws (defence in depth).
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
  type AI,
  type GenerativeModel,
  type Part,
} from 'firebase/ai';
import { getFirebaseApp } from '../data/firebase';
import { parseModelJson, validateSchema, type JsonSchema } from '../core/validate';
import { THINKING } from './thinking';

export type Purpose = 'scheme' | 'transcribe' | 'classify' | 'feedback' | 'reteach' | 'warmup' | 'detail' | 'lessonPlan' | 'summary';
export type Where = 'device' | 'cloud';

export interface AIRequest {
  purpose: Purpose;
  /** true when the prompt contains anything derived from a child's work. */
  studentData: boolean;
  /** Teacher explicitly agreed to send this (masked) student item to the cloud. */
  cloudConsent?: boolean;
  parts: Array<string | Part>;
  schema: JsonSchema;
}

export interface AIResult<T> {
  data: T;
  where: Where;
  latencyMs: number;
  attempts: number;
}

export interface AILogEntry {
  at: number;
  purpose: Purpose;
  where: Where | 'none';
  latencyMs: number;
  valid: boolean;
  error?: string;
}

/** Thrown when on-device inference is unavailable for student data. UI must show ConsentDialog. */
export class NeedsConsentError extends Error {
  readonly purpose: Purpose;
  readonly cause?: unknown;
  constructor(purpose: Purpose, cause?: unknown) {
    super('On-device model unavailable. Teacher consent is required to use the cloud for this item.');
    this.name = 'NeedsConsentError';
    this.purpose = purpose;
    this.cause = cause;
  }
}

/** The model answered but the JSON was invalid twice. Caller fails safe (needs_review / manual entry). */
export class InvalidModelOutputError extends Error {
  readonly errors: string[];
  constructor(errors: string[]) {
    super(`Model output failed validation: ${errors.slice(0, 3).join('; ')}`);
    this.name = 'InvalidModelOutputError';
    this.errors = errors;
  }
}

export class PrivacyViolationError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = 'PrivacyViolationError';
  }
}

const CLOUD_MODEL = (import.meta.env.VITE_CLOUD_MODEL as string | undefined) || 'gemini-3.8-flash';

// ---- dev toggle: Force cloud (still requires consent for student data) ----
let forceCloud = false;
export function setForceCloud(v: boolean) {
  forceCloud = v;
  emit();
}
export function isForceCloud() {
  return forceCloud;
}

// ---- tiny log/event bus for HybridBadge / AvailabilityPanel ----
const log: AILogEntry[] = [];
const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((l) => l());
}
export function subscribeAI(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function getAILog(): readonly AILogEntry[] {
  return log;
}
let logSink: ((e: AILogEntry) => void) | null = null;
/** localStore registers a sink to persist aiLog in IndexedDB. */
export function setAILogSink(fn: (e: AILogEntry) => void) {
  logSink = fn;
}
function record(e: AILogEntry) {
  log.push(e);
  if (log.length > 200) log.shift();
  logSink?.(e);
  emit();
}

// ---- model construction ----
let ai: AI | null = null;
function getAIInstance(): AI {
  if (!ai) ai = getAI(getFirebaseApp(), { backend: new GoogleAIBackend() });
  return ai;
}

function buildModel(mode: InferenceMode, schema: JsonSchema, purpose: Purpose = 'warmup'): GenerativeModel {
  return getGenerativeModel(getAIInstance(), {
    mode,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: 'text', languages: ['en'] }, { type: 'image' }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      },
      promptOptions: { responseConstraint: schema },
    },
    inCloudParams: {
      model: CLOUD_MODEL,
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: schema as unknown as Record<string, unknown>,
        temperature: 0,
        thinkingConfig: { thinkingLevel: THINKING[purpose] ?? 'LOW' },
      },
    },
  });
}

/** Decide the inference mode. Pure; exported for tests. */
export function chooseMode(req: Pick<AIRequest, 'studentData' | 'cloudConsent'>, force: boolean): InferenceMode {
  if (!req.studentData) return InferenceMode.ONLY_IN_CLOUD;
  if (req.cloudConsent) return InferenceMode.ONLY_IN_CLOUD;
  if (force) throw new NeedsConsentError('warmup'); // Force cloud still needs consent
  return InferenceMode.ONLY_ON_DEVICE;
}

/**
 * Run one structured generation call with schema validation and one retry.
 */
export async function runAI<T>(req: AIRequest): Promise<AIResult<T>> {
  let mode: InferenceMode;
  try {
    mode = chooseMode(req, forceCloud);
  } catch (e) {
    if (e instanceof NeedsConsentError) throw new NeedsConsentError(req.purpose);
    throw e;
  }
  const model = buildModel(mode, req.schema, req.purpose);
  const started = performance.now();
  let lastErrors: string[] = [];

  for (let attempt = 1; attempt <= 2; attempt++) {
    let text: string;
    let source: InferenceSource | undefined;
    try {
      const result = await model.generateContent(req.parts);
      text = result.response.text();
      source = result.response.inferenceSource;
    } catch (e) {
      const latencyMs = Math.round(performance.now() - started);
      record({ at: Date.now(), purpose: req.purpose, where: 'none', latencyMs, valid: false, error: String(e) });
      if (mode === InferenceMode.ONLY_ON_DEVICE) throw new NeedsConsentError(req.purpose, e);
      throw e;
    }

    const where: Where =
      source === InferenceSource.ON_DEVICE ? 'device'
      : source === InferenceSource.IN_CLOUD ? 'cloud'
      : mode === InferenceMode.ONLY_ON_DEVICE ? 'device' : 'cloud';

    if (req.studentData && !req.cloudConsent && where !== 'device') {
      throw new PrivacyViolationError('Student data was served by the cloud without consent. Aborting.');
    }

    const parsed = parseModelJson(text);
    lastErrors = parsed === undefined ? ['response is not valid JSON'] : validateSchema(parsed, req.schema);
    const latencyMs = Math.round(performance.now() - started);
    if (lastErrors.length === 0) {
      record({ at: Date.now(), purpose: req.purpose, where, latencyMs, valid: true });
      return { data: parsed as T, where, latencyMs, attempts: attempt };
    }
    record({ at: Date.now(), purpose: req.purpose, where, latencyMs, valid: false, error: lastErrors[0] });
  }
  throw new InvalidModelOutputError(lastErrors);
}

/**
 * Download / warm the on-device model. Must be called from a user gesture (click).
 */
export async function prepareDeviceModel(onProgress?: (p: number) => void): Promise<void> {
  const model = buildModel(InferenceMode.ONLY_ON_DEVICE, { type: 'object', properties: { ok: { type: 'boolean' } } });
  await model.initializeDeviceModel(onProgress);
}

/** Convert a base64 JPEG/PNG into an inline image part. */
export function imagePart(base64: string, mimeType: 'image/jpeg' | 'image/png' = 'image/jpeg'): Part {
  return { inlineData: { data: base64, mimeType } };
}
