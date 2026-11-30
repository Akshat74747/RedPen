// Arithmetic checker (hard rule 6): find "a op b [op c ...] = r" in an answer and check it with a
// small safe parser (no eval). Code, not the model, decides whether arithmetic is wrong.
import type { PointResult, SchemePoint } from './types';

export interface Equation {
  raw: string;
  lhs: string;
  value: number; // computed value of lhs
  stated: number; // what the student wrote after "="
  correct: boolean;
}

const NUM = String.raw`\d+(?:\.\d+)?`;
const OP = String.raw`[+\-−×xX*/÷]`;
// Left boundary: not preceded by a letter/digit/dot (so "2x = 6" never parses: "x" must sit between numbers).
const EQ_RE = new RegExp(
  String.raw`(?<![\p{L}\d.])(-?${NUM}(?:\s*${OP}\s*${NUM})+)\s*=\s*(-?${NUM})(?![\p{L}\d.]|\s*${OP}\s*\d)`,
  'gu',
);

type Tok = { t: 'num'; v: number } | { t: 'op'; v: '+' | '-' | '*' | '/' };

function tokenize(expr: string): Tok[] | null {
  const toks: Tok[] = [];
  const re = new RegExp(String.raw`\s*(?:(${NUM})|(${OP}))`, 'gu');
  let m: RegExpExecArray | null;
  let pos = 0;
  while ((m = re.exec(expr)) && m.index === pos) {
    pos = re.lastIndex;
    if (m[1] !== undefined) toks.push({ t: 'num', v: Number(m[1]) });
    else {
      const o = m[2];
      const v = o === '+' ? '+' : o === '-' || o === '−' ? '-' : o === '/' || o === '÷' ? '/' : '*';
      toks.push({ t: 'op', v });
    }
  }
  if (expr.slice(pos).trim() !== '') return null;
  return toks;
}

/** Evaluate +,-,*,/ with precedence and an optional leading minus. Returns null if malformed or /0. */
export function evaluate(expr: string): number | null {
  const toks = tokenize(expr);
  if (!toks || toks.length === 0) return null;
  let i = 0;
  const readNum = (): number | null => {
    let sign = 1;
    if (toks[i]?.t === 'op' && toks[i].v === '-') {
      sign = -1;
      i++;
    }
    const tk = toks[i];
    if (!tk || tk.t !== 'num') return null;
    i++;
    return sign * tk.v;
  };
  const term = (): number | null => {
    let v = readNum();
    if (v === null) return null;
    while (toks[i]?.t === 'op' && (toks[i].v === '*' || toks[i].v === '/')) {
      const op = toks[i].v;
      i++;
      const r = readNum();
      if (r === null) return null;
      if (op === '/') {
        if (r === 0) return null;
        v /= r;
      } else v *= r;
    }
    return v;
  };
  let v = term();
  if (v === null) return null;
  while (toks[i]?.t === 'op' && (toks[i].v === '+' || toks[i].v === '-')) {
    const op = toks[i].v;
    i++;
    const r = term();
    if (r === null) return null;
    v = op === '+' ? v + r : v - r;
  }
  return i === toks.length ? v : null;
}

function decimals(s: string): number {
  const d = s.split('.')[1];
  return d ? d.length : 0;
}

/** Integer answers must be exact; decimal answers may be rounded to the digits written. */
export function matches(value: number, statedRaw: string): boolean {
  const stated = Number(statedRaw);
  const d = decimals(statedRaw.replace(/^-/, ''));
  if (d === 0) return Math.abs(value - stated) < 1e-9 * Math.max(1, Math.abs(stated));
  return Math.abs(value - stated) <= 0.5 * 10 ** -d + 1e-12;
}

export function findEquations(text: string): Equation[] {
  const out: Equation[] = [];
  for (const m of text.matchAll(EQ_RE)) {
    const value = evaluate(m[1]);
    if (value === null) continue;
    out.push({ raw: m[0].trim(), lhs: m[1], value, stated: Number(m[2]), correct: matches(value, m[2]) });
  }
  return out;
}

/**
 * Apply code arithmetic to verified results for one answer.
 * - A wrong equation in the answer forces calc_slip on the question's `calculate` point
 *   (with the equation as evidence), whatever the model said.
 *   With several calculate points, the one whose evidence contains the equation; if none does,
 *   every non-calc_slip calculate point that was marked got/partial becomes needs_review.
 * - A model calc_slip whose evidence contains only correct equations becomes needs_review.
 */
export function applyArithmetic(results: PointResult[], points: SchemePoint[], answerText: string): PointResult[] {
  const eqs = findEquations(answerText);
  const wrong = eqs.filter((e) => !e.correct);
  const skillOf = new Map(points.map((p) => [p.id, p.skill]));
  const calcIds = points.filter((p) => p.skill === 'calculate').map((p) => p.id);
  const out = results.map((r) => ({ ...r }));

  if (wrong.length && calcIds.length) {
    const eq = wrong[0];
    let targets = calcIds.filter((id) => {
      const r = out.find((x) => x.pointId === id);
      return r?.evidence && wrong.some((w) => r.evidence!.replace(/\s+/g, '').includes(w.raw.replace(/\s+/g, '')));
    });
    if (targets.length === 0 && calcIds.length === 1) targets = calcIds;
    if (targets.length) {
      for (const r of out) {
        if (targets.includes(r.pointId)) {
          r.result = 'calc_slip';
          r.evidence = eq.raw;
          r.mixupId = undefined;
          r.decidedBy = 'code';
          r.reason = `${eq.lhs.trim()} = ${+eq.value.toFixed(6)}, not ${eq.stated}`;
        }
      }
    } else {
      for (const r of out) {
        if (calcIds.includes(r.pointId) && (r.result === 'got' || r.result === 'partial')) {
          r.result = 'needs_review';
          r.decidedBy = 'code';
          r.reason = `Wrong calculation found (${eq.raw}); check which step it belongs to`;
        }
      }
    }
  }

  for (const r of out) {
    if (r.result === 'calc_slip' && r.decidedBy === 'model') {
      const inEvidence = findEquations(r.evidence ?? '');
      if (inEvidence.length > 0 && inEvidence.every((e) => e.correct)) {
        r.result = 'needs_review';
        r.decidedBy = 'code';
        r.reason = 'Model reported a calculation slip, but the quoted calculation is correct';
      } else if (inEvidence.length === 0 && wrong.length === 0 && skillOf.get(r.pointId) === 'calculate' && eqs.length > 0) {
        r.result = 'needs_review';
        r.decidedBy = 'code';
        r.reason = 'Model reported a calculation slip, but every calculation in the answer is correct';
      }
    }
  }
  return out;
}
