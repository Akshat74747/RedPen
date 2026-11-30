// Red-pen feedback for one sheet. Student data: runs on-device (ONLY_ON_DEVICE), or in the cloud only
// if the teacher already said yes for this masked sheet. One call per answer that lost marks.
// Code keeps the model honest: "student wrote" quotes are checked against the answer, and the
// marks impact comes from the teacher's marks, never from the model.
import { NeedsConsentError, runAI } from '../ai/hybrid';
import { feedbackPrompt, sheetFeedbackPrompt, type FeedbackPoint } from '../ai/prompts';
import { feedbackSchema, sheetFeedbackSchema } from '../ai/schemas';
import { isMcqQuestion } from '../core/detail';
import { evidenceInTranscript } from '../core/verifier';
import type { SchemeQuestion } from '../core/types';
import { store, type QuestionFeedback, type QuestionWork, type SheetRecord } from '../data/localStore';

export interface LostPoint {
  pointId: string;
  text: string;
  result: string;
  lost: number;
  mistake?: string;
  evidence?: string;
}

export function lostPoints(q: SchemeQuestion, w: QuestionWork): LostPoint[] {
  return q.points
    .map((p) => {
      const r = w.results.find((x) => x.pointId === p.id);
      const got = w.marks[p.id] ?? 0;
      return {
        pointId: p.id,
        text: p.text,
        result: r?.result ?? 'missing',
        lost: Math.max(0, p.marks - got),
        mistake: r?.mixupId ? p.mixups.find((m) => m.id === r.mixupId)?.description : undefined,
        evidence: r?.evidence,
      };
    })
    .filter((x) => x.lost > 0);
}

export async function writeSheetFeedback(
  scheme: SchemeQuestion[],
  sheet: SheetRecord,
  onProgress: (done: number, total: number) => void,
): Promise<{ needsConsent: boolean }> {
  const questions = [...(sheet.questions ?? [])];
  const todo = scheme.filter((q) => !isMcqQuestion(q)).filter((q) => {
    const w = questions.find((x) => x.qNo === q.qNo);
    return w && w.text.trim() && lostPoints(q, w).length > 0;
  });
  let done = 0;
  let needsConsent = false;
  const gen = async <T,>(parts: string[], schema: Parameters<typeof runAI>[0]['schema']) =>
    runAI<T>({ purpose: 'feedback', studentData: true, cloudConsent: !!sheet.cloudConsent, parts, schema });

  onProgress(0, todo.length + 1);
  for (const q of todo) {
    const i = questions.findIndex((x) => x.qNo === q.qNo);
    const w = questions[i];
    const lost = lostPoints(q, w);
    try {
      const pts: FeedbackPoint[] = lost.map((l) => ({ text: l.text, result: l.result, mistake: l.mistake }));
      const r = await gen<{ notes: { studentWrote: string; correction: string; why: string }[]; overall: string }>(
        [sheetFeedbackPrompt(q.question ?? `Question ${q.qNo}`, q.answerKey ?? '', w.text, pts)],
        sheetFeedbackSchema(lost.length),
      );
      const fb: QuestionFeedback = {
        notes: lost.map((l, k) => {
          const n = r.data.notes[k] ?? { studentWrote: '', correction: l.text, why: '' };
          const quoted = !!n.studentWrote.trim() && evidenceInTranscript(n.studentWrote, w.text);
          // An unverifiable quote is replaced by the verified marking evidence, or dropped.
          const studentWrote = quoted ? n.studentWrote.trim() : l.evidence && evidenceInTranscript(l.evidence, w.text) ? l.evidence : '';
          return { pointId: l.pointId, studentWrote, correction: n.correction.trim() || l.text, why: n.why.trim(), quoted: !!studentWrote };
        }),
        overall: r.data.overall.trim(),
        where: r.where,
        latencyMs: r.latencyMs,
      };
      questions[i] = { ...w, feedback: fb };
      await store.patchSheet(sheet.id, { questions: [...questions] });
    } catch (e) {
      if (e instanceof NeedsConsentError) {
        needsConsent = true;
        break;
      }
      questions[i] = { ...w, feedback: { notes: [], overall: '', where: undefined } };
    }
    onProgress(++done, todo.length + 1);
  }

  if (!needsConsent) {
    // One short, kind note for the whole sheet (from results only, no answer text).
    const summary = scheme
      .flatMap((q) => {
        const w = questions.find((x) => x.qNo === q.qNo);
        if (!w) return [];
        return q.points.map((p) => `Q${q.qNo} ${p.conceptName}: ${w.results.find((r) => r.pointId === p.id)?.result ?? 'missing'}`);
      })
      .slice(0, 60)
      .join('\n');
    try {
      const r = await gen<{ note: string }>([feedbackPrompt(summary)], feedbackSchema);
      await store.patchSheet(sheet.id, { feedbackNote: r.data.note.trim(), feedbackAt: Date.now() });
    } catch (e) {
      if (e instanceof NeedsConsentError) needsConsent = true;
    }
    onProgress(todo.length + 1, todo.length + 1);
  }
  return { needsConsent };
}
