// "No, I'll type it": the teacher types a student's answers and marks are suggested by code alone
// (no AI, nothing leaves the device). A point is suggested as got when one of its look-for phrases is
// present; the teacher reviews every suggestion as usual. Pure.
import { findCue } from './cues';
import { suggestedMarks } from './marks';
import type { PointResult, SchemeQuestion } from './types';

export interface TypedWork {
  qNo: string;
  text: string;
  letter?: string;
  results: PointResult[];
  marks: Record<string, number>;
}

const isMcq = (q: SchemeQuestion) => q.maxMarks === 1 && q.points.length === 1 && /^[A-D]\b/.test(q.answerKey ?? '');

export function markTyped(scheme: SchemeQuestion[], typed: Record<string, string>): TypedWork[] {
  return scheme.map((q) => {
    const text = (typed[q.qNo] ?? '').trim();
    if (isMcq(q)) {
      const letter = /^\s*([A-Da-d])\b/.exec(text)?.[1]?.toUpperCase();
      const key = /^\s*([A-D])/.exec(q.answerKey ?? '')?.[1];
      const p = q.points[0];
      const got = !!letter && letter === key;
      return {
        qNo: q.qNo,
        text,
        letter,
        results: [{ pointId: p.id, result: got ? 'got' : 'missing', decidedBy: 'code', reason: letter ? `Typed ${letter}; key ${key}.` : 'No letter typed.' }],
        marks: { [p.id]: got ? p.marks : 0 },
      };
    }
    const results: PointResult[] = q.points.map((p) => {
      const hit = text ? findCue(text, p.lookFor) : undefined;
      return hit
        ? { pointId: p.id, result: 'got', evidence: hit.snippet, decidedBy: 'code', reason: `Found “${hit.cue}”. Check the wording.` }
        : { pointId: p.id, result: text ? 'needs_review' : 'missing', decidedBy: 'code', reason: text ? 'No look-for phrase found. Please decide.' : 'No answer typed.' };
    });
    return {
      qNo: q.qNo,
      text,
      results,
      marks: Object.fromEntries(results.map((r) => [r.pointId, suggestedMarks(r.result, q.points.find((p) => p.id === r.pointId)!.marks)])),
    };
  });
}
