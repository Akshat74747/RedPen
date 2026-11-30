// Outbound guard (hard rules 1 and 3): the allowlist of what may leave the device.
// Every Firestore write and every cloud prompt built from app data passes through here.
//
// Two layers:
//  1. Structural allowlist per payload kind: exact keys, exact value types, safe map keys.
//  2. Content scan against the device's sensitive strings (roster names, roll numbers,
//     transcript lines, evidence quotes). Layer 2 is a backstop; layer 1 is the real control.
import { normalizeText } from './normalize';
import { SKILLS } from './skills';
import { BLOOM } from './types';

export type OutboundKind = 'conceptStats' | 'reteach' | 'test' | 'concept' | 'member' | 'studentSkills' | 'scheme' | 'lessonPlan' | 'detail';

export interface SensitiveContext {
  names: string[];
  rollNos: string[];
  transcriptLines: string[];
  evidence: string[];
}

export class OutboundRejected extends Error {
  readonly reasons: string[];
  constructor(reasons: string[]) {
    super(`Blocked from leaving the device: ${reasons.slice(0, 3).join('; ')}`);
    this.name = 'OutboundRejected';
    this.reasons = reasons;
  }
}

type Check = (v: unknown, path: string, errs: string[]) => void;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const SAFE_KEY = /^[a-z0-9_\-:]{1,120}$/;

const str =
  (max = 2000): Check =>
  (v, p, e) => {
    if (typeof v !== 'string') e.push(`${p}: must be a string`);
    else if (v.length > max) e.push(`${p}: too long`);
  };
const count: Check = (v, p, e) => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) e.push(`${p}: must be a non-negative integer`);
};
const num: Check = (v, p, e) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) e.push(`${p}: must be a non-negative number`);
};
const bool: Check = (v, p, e) => {
  if (typeof v !== 'boolean') e.push(`${p}: must be a boolean`);
};
const oneOf =
  (vals: readonly string[]): Check =>
  (v, p, e) => {
    if (typeof v !== 'string' || !vals.includes(v)) e.push(`${p}: not allowed`);
  };
const arr =
  (item: Check, max = 200): Check =>
  (v, p, e) => {
    if (!Array.isArray(v)) return void e.push(`${p}: must be an array`);
    if (v.length > max) e.push(`${p}: too many items`);
    v.forEach((x, i) => item(x, `${p}[${i}]`, e));
  };
const mapOf =
  (val: Check): Check =>
  (v, p, e) => {
    if (!isObj(v)) return void e.push(`${p}: must be a map`);
    for (const [k, x] of Object.entries(v)) {
      if (!SAFE_KEY.test(k)) e.push(`${p}: unsafe key`);
      val(x, `${p}.${k}`, e);
    }
  };
const shape =
  (fields: Record<string, Check>, optional: string[] = []): Check =>
  (v, p, e) => {
    if (!isObj(v)) return void e.push(`${p}: must be an object`);
    for (const k of Object.keys(v)) if (!(k in fields)) e.push(`${p}.${k}: field not allowed`);
    for (const [k, c] of Object.entries(fields)) {
      if (!(k in v)) {
        if (!optional.includes(k)) e.push(`${p}.${k}: missing`);
      } else c(v[k], `${p}.${k}`, e);
    }
  };

const schemePoint = shape(
  {
    id: str(60),
    text: str(500),
    marks: num,
    conceptKey: str(200),
    conceptName: str(200),
    skill: oneOf(SKILLS),
    mixups: arr(shape({ id: str(60), description: str(300) }), 5),
    lookFor: arr(str(120), 6),
  },
  ['lookFor'],
);
const questionDetail = shape(
  {
    solution: arr(str(1500), 12),
    markingNotes: str(1500),
    topic: str(200),
    bloom: oneOf(BLOOM),
    figure: shape({ title: str(200), svg: str(20_000) }),
  },
  ['figure'],
);
const schemeQuestion = shape(
  { qNo: str(20), maxMarks: num, question: str(1000), answerKey: str(1000), points: arr(schemePoint, 30), detail: questionDetail },
  ['question', 'answerKey', 'detail'],
);

const SHAPES: Record<OutboundKind, Check> = {
  conceptStats: shape({
    n: count,
    got: count,
    missing: count,
    partial: count,
    mixup: count,
    calcSlip: count,
    mixups: mapOf(count),
    suppressed: bool,
  }),
  reteach: shape({
    grade: str(20),
    subject: str(100),
    chapter: str(200),
    conceptName: str(200),
    mixupDescriptions: arr(str(300), 5),
  }),
  // Lesson plan prompt: public curriculum names + class-level aggregates (groups of 5+) only.
  lessonPlan: shape({
    grade: str(20),
    subject: str(100),
    chapter: str(200),
    periods: count,
    minutesPerPeriod: count,
    concepts: arr(shape({ name: str(200), lostPct: count, mixups: arr(str(300), 3) }), 6),
  }),
  // Detailed answer key prompt: public question-paper material only.
  detail: shape({
    subject: str(100),
    chapter: str(200),
    qNo: str(20),
    question: str(1000),
    maxMarks: num,
    answerKey: str(1000),
    points: arr(shape({ text: str(500), marks: num }), 30),
    mcq: bool,
  }),
  test: shape({
    classId: str(40),
    section: str(20),
    subject: str(100),
    chapter: str(200),
    date: str(10),
    scheme: arr(schemeQuestion, 60),
  }),
  scheme: arr(schemeQuestion, 60),
  concept: shape({ subject: str(100), chapter: str(200), name: str(200) }),
  member: shape({ role: oneOf(['teacher', 'hod']), displayName: str(80), joinCode: str(40) }),
  studentSkills: shape({ bySkill: mapOf(shape({ lost: count, total: count })), tests: count }),
};

/** Extra invariants beyond shape. */
function invariants(kind: OutboundKind, v: Record<string, unknown>, errs: string[]) {
  if (kind === 'conceptStats') {
    const s = v as { n: number; got: number; missing: number; partial: number; mixup: number; calcSlip: number; suppressed: boolean; mixups: Record<string, number> };
    if (s.suppressed) {
      if (s.n || s.got || s.missing || s.partial || s.mixup || s.calcSlip || Object.keys(s.mixups ?? {}).length) {
        errs.push('suppressed stats must not carry counts');
      }
    } else {
      if (s.n < 5) errs.push('groups under 5 students must be suppressed');
      if (s.got + s.missing + s.partial + s.mixup + s.calcSlip !== s.n) errs.push('counts must sum to n');
    }
  }
  if (kind === 'lessonPlan') {
    const r = v as { periods: number; minutesPerPeriod: number; concepts: { lostPct: number }[] };
    if (r.periods < 1 || r.periods > 6) errs.push('periods must be 1 to 6');
    if (r.minutesPerPeriod > 120) errs.push('minutesPerPeriod too large');
    if (!r.concepts.length) errs.push('at least one concept');
    if (r.concepts.some((c) => c.lostPct > 100 || c.lostPct % 10 !== 0)) errs.push('lostPct must be a rounded class-level percentage');
  }
  if (kind === 'test' && typeof v.date === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(v.date)) errs.push('date must be yyyy-mm-dd');
}

function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) {
    out.push(k);
    strings(x, out);
  }
  return out;
}

const LONG = 12; // normalized length at which a transcript/evidence string is matched as a substring

function wordRe(term: string): RegExp {
  const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}($|[^\\p{L}\\p{N}])`, 'u');
}

/** Content scan. Exported for tests. */
export function findSensitive(payload: unknown, ctx: SensitiveContext): string[] {
  const values = strings(payload).map(normalizeText);
  const hits: string[] = [];
  const has = (pred: (s: string) => boolean) => values.some(pred);

  for (const raw of ctx.names) {
    const name = normalizeText(raw);
    if (!name) continue;
    const terms = [name, ...name.split(' ').filter((t) => t.length >= 4)];
    if (terms.some((t) => has((s) => wordRe(t).test(s)))) hits.push('a student name');
  }
  for (const raw of ctx.rollNos) {
    const roll = normalizeText(raw);
    if (!roll) continue;
    const distinctive = roll.length >= 4 || /\p{L}/u.test(roll);
    if (has((s) => s === roll || (distinctive && wordRe(roll).test(s)))) hits.push('a roll number');
  }
  for (const [label, list] of [['answer text', ctx.transcriptLines], ['an evidence quote', ctx.evidence]] as const) {
    for (const raw of list) {
      const t = normalizeText(raw);
      if (!t) continue;
      if (has((s) => s === t || (t.length >= LONG && s.includes(t)))) {
        hits.push(label);
        break;
      }
    }
  }
  return [...new Set(hits)];
}

export function checkOutbound(kind: OutboundKind, payload: unknown, ctx?: SensitiveContext): string[] {
  const errs: string[] = [];
  SHAPES[kind](payload, kind, errs);
  if (errs.length === 0 && isObj(payload)) invariants(kind, payload, errs);
  if (ctx) errs.push(...findSensitive(payload, ctx).map((h) => `contains ${h}`));
  return errs;
}

/** Throws OutboundRejected unless the payload may leave the device. Returns it unchanged. */
export function guardOutbound<T>(kind: OutboundKind, payload: T, ctx?: SensitiveContext): T {
  const errs = checkOutbound(kind, payload, ctx);
  if (errs.length) throw new OutboundRejected(errs);
  return payload;
}
