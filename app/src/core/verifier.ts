// Evidence verifier (hard rule 6): every model result that claims something was written must
// quote text that exists in the transcript. Otherwise the result becomes needs_review.
import { editDistance, normalizeText } from './normalize';
import type { FinalResult, ModelResult, PointResult, SchemePoint } from './types';

export const SHORT_QUOTE_MAX = 40;

/** Edits tolerated for a short quote: 0 for very short strings, at most 3. */
export function allowedEdits(normalizedLength: number): number {
  if (normalizedLength > SHORT_QUOTE_MAX) return 0;
  return Math.min(3, Math.floor(normalizedLength / 6));
}

/** Numbers, units and other short tokens carry the meaning: they must match exactly. */
function strictToken(tok: string): boolean {
  return tok.length <= 3 || /\d/.test(tok);
}

/**
 * Exact substring after normalization, or, for short quotes, a token-aligned near match:
 * same token count, strict tokens identical, total edits over long words <= allowedEdits.
 * So "mass x acceleratoin" matches "mass x acceleration", but "10 N" never matches "10 kg".
 */
export function evidenceInTranscript(evidence: string | undefined, transcript: string): boolean {
  if (!evidence) return false;
  const e = normalizeText(evidence);
  const t = normalizeText(transcript);
  if (!e) return false;
  if (t.includes(e)) return true;
  const k = allowedEdits(e.length);
  if (k === 0) return false;
  const et = e.split(' ');
  const tt = t.split(' ');
  for (let i = 0; i + et.length <= tt.length; i++) {
    let edits = 0;
    let ok = true;
    for (let j = 0; j < et.length && ok; j++) {
      const a = et[j];
      const b = tt[i + j];
      if (a === b) continue;
      if (strictToken(a) || strictToken(b)) ok = false;
      else {
        edits += editDistance(a, b);
        if (edits > k) ok = false;
      }
    }
    if (ok) return true;
  }
  return false;
}

const NEEDS_EVIDENCE: ReadonlySet<ModelResult> = new Set(['got', 'partial', 'mixup', 'calc_slip']);
const VALID: ReadonlySet<string> = new Set(['got', 'missing', 'partial', 'mixup', 'calc_slip', 'unreadable']);

export interface RawResult {
  pointId: string;
  result: string;
  mixupId?: string;
  evidence?: string;
}

/**
 * Turn raw model output into one verified PointResult per scheme point (in scheme order).
 * - Unknown point ids are dropped; duplicates keep the first.
 * - A scheme point the model skipped becomes needs_review.
 * - got/partial/mixup/calc_slip without verifiable evidence -> needs_review.
 * - mixup with an unknown mixupId -> needs_review.
 */
export function verifyResults(raw: RawResult[], points: SchemePoint[], transcript: string): PointResult[] {
  const byId = new Map<string, RawResult>();
  for (const r of raw) if (!byId.has(r.pointId)) byId.set(r.pointId, r);

  return points.map((p): PointResult => {
    const r = byId.get(p.id);
    if (!r) return { pointId: p.id, result: 'needs_review', decidedBy: 'code', reason: 'Model gave no result for this point' };
    if (!VALID.has(r.result)) {
      return { pointId: p.id, result: 'needs_review', decidedBy: 'code', reason: `Unknown result "${r.result}"` };
    }
    const result = r.result as ModelResult;
    if (NEEDS_EVIDENCE.has(result) && !evidenceInTranscript(r.evidence, transcript)) {
      return {
        pointId: p.id,
        result: 'needs_review',
        evidence: r.evidence,
        decidedBy: 'code',
        reason: r.evidence ? 'Quoted evidence not found in the answer' : 'No evidence quoted',
      };
    }
    if (result === 'mixup' && !p.mixups.some((m) => m.id === r.mixupId)) {
      return { pointId: p.id, result: 'needs_review', evidence: r.evidence, decidedBy: 'code', reason: 'Unknown mistake id' };
    }
    const out: PointResult = { pointId: p.id, result: result as FinalResult, decidedBy: 'model' };
    if (NEEDS_EVIDENCE.has(result)) out.evidence = r.evidence;
    if (result === 'mixup') out.mixupId = r.mixupId;
    return out;
  });
}
