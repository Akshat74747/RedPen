// Convert a model-drafted scheme into SchemeQuestion[] with code-assigned ids (plan 7.1).
// Pure and deterministic. The teacher edits and approves the result before it is used.
import { SKILLS } from './skills';
import { conceptKey, type SchemeQuestion, type Skill } from './types';

export interface DraftPoint {
  text: string;
  marks: number;
  conceptName: string;
  skill: string;
  lookFor?: string[];
  mixups: string[];
}

export interface DraftQuestion {
  qNo: string;
  question?: string;
  maxMarks: number;
  answerKey?: string;
  points: DraftPoint[];
}

const r2 = (x: number) => Math.round(x * 2) / 2; // half-mark granularity

export interface DraftIssue {
  qNo: string;
  message: string;
}

export function normalizeDraft(
  draft: { questions: DraftQuestion[] },
  subject: string,
  chapter: string,
): { scheme: SchemeQuestion[]; issues: DraftIssue[] } {
  const issues: DraftIssue[] = [];
  const seen = new Set<string>();
  const scheme: SchemeQuestion[] = [];
  for (const q of draft.questions) {
    const qNo = String(q.qNo).trim().replace(/^q(uestion)?\.?\s*/i, '').replace(/[.)]$/, '');
    if (!qNo || seen.has(qNo)) {
      issues.push({ qNo, message: 'duplicate or empty question number dropped' });
      continue;
    }
    seen.add(qNo);
    const points = q.points.map((p, i) => {
      const skill: Skill = (SKILLS as readonly string[]).includes(p.skill) ? (p.skill as Skill) : 'explain';
      return {
        id: `q${qNo}p${i + 1}`,
        text: p.text.trim(),
        marks: Math.max(0, r2(p.marks)),
        conceptName: p.conceptName.trim(),
        conceptKey: conceptKey(subject, chapter, p.conceptName),
        skill,
        mixups: p.mixups.slice(0, 3).map((d, j) => ({ id: `q${qNo}p${i + 1}m${j + 1}`, description: d.trim() })),
        ...(p.lookFor?.length ? { lookFor: p.lookFor.map((l) => l.trim()).filter(Boolean).slice(0, 4) } : {}),
      };
    });
    const maxMarks = Math.max(0, r2(q.maxMarks));
    const sum = points.reduce((a, p) => a + p.marks, 0);
    if (Math.abs(sum - maxMarks) > 1e-9) issues.push({ qNo, message: `points add up to ${sum}, question is worth ${maxMarks}` });
    scheme.push({ qNo, maxMarks, question: q.question?.trim(), answerKey: q.answerKey?.trim(), points });
  }
  return { scheme, issues };
}
