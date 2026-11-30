// Evaluation pipeline: the product's marking path run over one student's pages, with the AI caller
// injected so the same code runs in Node (cloud, via scripts/eval) and in Chrome (on-device, /#/eval).
import { TRANSCRIBE_PROMPT, checkPointPrompt, classifyPrompt } from '../ai/prompts';
import { checkPointSchema, classifySchemaFor, transcribeSchema } from '../ai/schemas';
import { findCue } from '../core/cues';
import { verifyResults, type RawResult } from '../core/verifier';
import { applyArithmetic } from '../core/arithmetic';
import { splitAnswers } from '../core/splitter';
import { suggestedMarks } from '../core/marks';
import { applyLeniency, type MarkingStyle } from '../core/leniency';
import { digitAccuracy, wordAccuracy } from '../core/accuracy';
import { localIds, normalizeLines, remapResults } from '../core/modelOutput';
import type { JsonSchema } from '../core/validate';
import type { PointResult, SchemeQuestion } from '../core/types';

export type ImagePart = { inlineData: { mimeType: string; data: string } };
export type Gen = <T>(purpose: 'transcribe' | 'classify', parts: Array<string | ImagePart>, schema: JsonSchema) => Promise<{ data: T; latencyMs: number }>;

export interface PageResult {
  page: number;
  lines: string[];
  latencyMs: number;
  error?: string;
}

export interface QuestionResult {
  qNo: string;
  text: string;
  /** MCQ: letter read from the sheet. */
  letter?: string;
  results?: PointResult[];
  /** The model's raw classification output, kept for diagnosis. */
  raw?: RawResult[];
  /** perPoint marking: cue snippet code found per point id. */
  hints?: Record<string, string>;
  /** perPoint marking: marks from code cue matching alone (reference only). */
  codeSuggested?: number;
  suggested?: number;
  latencyMs?: number;
  error?: string;
}

export interface StudentRun {
  studentId: string;
  pages: PageResult[];
  unassigned: string[];
  questions: QuestionResult[];
}

/**
 * The option a student chose. Standalone capital A-D letters; the LAST one wins, because students correct
 * themselves ("D B" with D crossed out). Falls back to a lone lowercase letter at the start ("c").
 * "B. a real number" -> B (the lowercase article is not an option); "D, All of the mentioned" -> D.
 */
export function mcqLetter(text: string): string | undefined {
  const firstLine = text.split('\n')[0];
  const caps = [...firstLine.matchAll(/(?<![A-Za-z])([A-D])(?![A-Za-z])/g)].map((m) => m[1]);
  // Option text after the letter ("D, All of the mentioned") can contain capitals; only look before it.
  const head = /^[^A-Za-z]*([A-D])(?![A-Za-z])[\s.,)]*[A-Za-z]{2,}/.exec(firstLine);
  if (head) return head[1];
  if (caps.length) return caps[caps.length - 1];
  return /^\s*[^A-Za-z]*([a-d])(?![A-Za-z])/.exec(firstLine)?.[1]?.toUpperCase();
}

const isMcq = (q: SchemeQuestion) => q.maxMarks === 1 && q.points.length === 1 && /^[A-D]\b/.test(q.answerKey ?? '');

/**
 * @param pages  base64 JPEG pages in order (header already masked)
 * @param limit  concurrency for classification calls
 */
export async function runStudent(
  studentId: string,
  pages: string[],
  scheme: SchemeQuestion[],
  gen: Gen,
  opts: {
    parallel?: boolean;
    reusePages?: PageResult[];
    marking?: 'answer' | 'perPoint';
    style?: MarkingStyle;
    onProgress?: (msg: string, done: number, total: number) => void;
  } = {},
): Promise<StudentRun> {
  const doPage = async (b64: string, i: number): Promise<PageResult> => {
    try {
      const r = await gen<{ lines: string[] }>('transcribe', [TRANSCRIBE_PROMPT, { inlineData: { mimeType: 'image/jpeg', data: b64 } }], transcribeSchema);
      return { page: i + 1, lines: normalizeLines(r.data.lines), latencyMs: r.latencyMs };
    } catch (e) {
      return { page: i + 1, lines: [], latencyMs: 0, error: String(e) };
    }
  };
  const pageResults: PageResult[] = [];
  if (opts.reusePages) pageResults.push(...opts.reusePages);
  else if (opts.parallel) pageResults.push(...(await Promise.all(pages.map(doPage))));
  else
    for (let i = 0; i < pages.length; i++) {
      opts.onProgress?.(`Reading page ${i + 1} of ${pages.length}`, i, pages.length);
      pageResults.push(await doPage(pages[i], i));
    }

  const allLines = normalizeLines(pageResults.flatMap((p) => p.lines));
  const split = splitAnswers(allLines, scheme.map((q) => q.qNo));

  const doQuestion = async (q: SchemeQuestion): Promise<QuestionResult> => {
    const text = (split.byQuestion[q.qNo] ?? []).join('\n').trim();
    if (isMcq(q)) return { qNo: q.qNo, text, letter: text ? mcqLetter(text) : undefined };
    if (!text) return { qNo: q.qNo, text, suggested: 0 };
    if (opts.marking === 'perPoint') return checkEachPoint(q, text, gen, opts.style ?? 'strict');
    try {
      const ids = localIds(q.points);
      const prompt = classifyPrompt(text, ids.local.map((p) => ({ id: p.id, text: p.text, mixups: p.mixups })));
      const r = await gen<{ results: RawResult[] }>('classify', [prompt], classifySchemaFor(q.points.length));
      const verified = applyArithmetic(verifyResults(remapResults(r.data.results, ids), q.points, text), q.points, text);
      const suggested = verified.reduce((a, pr) => {
        const pt = q.points.find((p) => p.id === pr.pointId)!;
        return a + suggestedMarks(pr.result, pt.marks);
      }, 0);
      return { qNo: q.qNo, text, results: verified, raw: r.data.results, suggested: Math.min(suggested, q.maxMarks), latencyMs: r.latencyMs };
    } catch (e) {
      return { qNo: q.qNo, text, error: String(e) };
    }
  };
  const questions = opts.parallel ? await Promise.all(scheme.map(doQuestion)) : [];
  if (!opts.parallel)
    for (let i = 0; i < scheme.length; i++) {
      opts.onProgress?.(`Checking Q${scheme[i].qNo}`, i, scheme.length);
      questions.push(await doQuestion(scheme[i]));
    }

  return { studentId, pages: pageResults, unassigned: split.unassigned, questions };
}

/**
 * "Cloud plans, device applies": one narrow call per marking point, using the cloud-drafted lookFor
 * phrases and a code-found cue as a hint. Results still pass the verifier and arithmetic checker.
 */
async function checkEachPoint(q: SchemeQuestion, text: string, gen: Gen, style: MarkingStyle = 'strict'): Promise<QuestionResult> {
  const raw: RawResult[] = [];
  const hints: Record<string, string> = {};
  let latencyMs = 0;
  try {
    for (const p of q.points) {
      const hit = findCue(text, p.lookFor);
      if (hit) hints[p.id] = hit.snippet;
      const local = { text: p.text, lookFor: p.lookFor, mixups: p.mixups.map((m, j) => ({ id: `m${j + 1}`, description: m.description })) };
      const r = await gen<{ evidence: string; result: string; mixupId?: string }>(
        'classify',
        [checkPointPrompt(text, local, hit?.snippet, style)],
        checkPointSchema(p.mixups.length),
      );
      latencyMs += r.latencyMs;
      const mi = r.data.mixupId && /^m(\d+)$/.exec(r.data.mixupId);
      raw.push({
        pointId: p.id,
        result: r.data.result,
        evidence: r.data.evidence,
        mixupId: mi ? p.mixups[Number(mi[1]) - 1]?.id ?? r.data.mixupId : undefined,
      });
    }
    const verified = applyLeniency(applyArithmetic(verifyResults(raw, q.points, text), q.points, text), q.points, text, style);
    const suggested = verified.reduce((a, pr) => a + suggestedMarks(pr.result, q.points.find((p) => p.id === pr.pointId)!.marks), 0);
    // Code-only reference: a point counts as got when a lookFor cue is fully present.
    const codeSuggested = q.points.reduce((a, p) => a + ((findCue(text, p.lookFor)?.coverage ?? 0) >= 1 ? p.marks : 0), 0);
    return { qNo: q.qNo, text, results: verified, raw, hints, suggested: Math.min(suggested, q.maxMarks), codeSuggested: Math.min(codeSuggested, q.maxMarks), latencyMs: latencyMs / q.points.length };
  } catch (e) {
    return { qNo: q.qNo, text, raw, error: String(e) };
  }
}

// ---------------- scoring against the teacher ----------------

export interface TeacherRow {
  studentId: string;
  mcq: Record<string, string>; // qNo -> letter chosen (as recorded by the teacher)
  marks: Record<string, number | null>; // qNo -> mark, null = not answered / not corrected
}

export function parseTeacherCsv(csv: string): TeacherRow[] {
  const lines = csv.trim().split(/\r?\n/);
  const head = lines[0].split(',');
  return lines.slice(1).map((ln) => {
    const cells = ln.split(',');
    const row: TeacherRow = { studentId: cells[0], mcq: {}, marks: {} };
    head.forEach((h, i) => {
      const n = Number(h);
      if (!Number.isInteger(n) || n < 1) return;
      const v = (cells[i] ?? '').trim();
      if (n <= 20) row.mcq[h] = v.toUpperCase();
      else row.marks[h] = v === '' || !Number.isFinite(Number(v)) ? null : Number(v); // NC / NM = not marked
    });
    return row;
  });
}

export interface Score {
  students: number;
  pages: number;
  pageSecondsMedian: number;
  classifySecondsMedian: number;
  mcq: { compared: number; correct: number; notFound: number };
  answered: { teacherAnswered: number; found: number };
  marks: { compared: number; exact: number; within05: number; mae: number };
  /** perPoint runs only: marks from code cue matching alone, for reference. */
  codeOnly: { compared: number; exact: number; within05: number };
  totals: { pearson: number; mae: number };
  needsReview: { points: number; total: number };
  errors: number;
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

function pearson(a: number[], b: number[]): number {
  const n = a.length;
  if (n < 2) return NaN;
  const ma = a.reduce((x, y) => x + y, 0) / n;
  const mb = b.reduce((x, y) => x + y, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return num / Math.sqrt(da * db);
}

export function score(runs: StudentRun[], teacher: TeacherRow[]): Score {
  const byId = new Map(teacher.map((t) => [t.studentId, t]));
  const s: Score = {
    students: runs.length,
    pages: 0,
    pageSecondsMedian: 0,
    classifySecondsMedian: 0,
    mcq: { compared: 0, correct: 0, notFound: 0 },
    answered: { teacherAnswered: 0, found: 0 },
    marks: { compared: 0, exact: 0, within05: 0, mae: 0 },
    codeOnly: { compared: 0, exact: 0, within05: 0 },
    totals: { pearson: NaN, mae: 0 },
    needsReview: { points: 0, total: 0 },
    errors: 0,
  };
  const pageLat: number[] = [];
  const clsLat: number[] = [];
  const tTot: number[] = [];
  const mTot: number[] = [];
  let absSum = 0;
  for (const r of runs) {
    const t = byId.get(r.studentId);
    if (!t) continue;
    s.pages += r.pages.length;
    r.pages.forEach((p) => (p.error ? s.errors++ : pageLat.push(p.latencyMs / 1000)));
    let tt = 0, mt = 0;
    for (const q of r.questions) {
      if (q.error) s.errors++;
      if (q.latencyMs) clsLat.push(q.latencyMs / 1000);
      if (Number(q.qNo) <= 20) {
        const truth = t.mcq[q.qNo];
        if (!truth || !/^[A-D]$/.test(truth)) continue;
        s.mcq.compared++;
        if (!q.letter) s.mcq.notFound++;
        else if (q.letter === truth) s.mcq.correct++;
        continue;
      }
      const truth = t.marks[q.qNo];
      if (truth !== null && truth !== undefined) {
        s.answered.teacherAnswered++;
        if (q.text) s.answered.found++;
      }
      const tm = truth ?? 0;
      const mm = q.suggested ?? 0;
      if (q.error) continue;
      s.marks.compared++;
      if (Math.abs(tm - mm) < 1e-9) s.marks.exact++;
      if (Math.abs(tm - mm) <= 0.5 + 1e-9) s.marks.within05++;
      absSum += Math.abs(tm - mm);
      if (q.codeSuggested !== undefined || (q.text === '' && r.questions.some((x) => x.codeSuggested !== undefined))) {
        const cm = q.codeSuggested ?? 0;
        s.codeOnly.compared++;
        if (Math.abs(tm - cm) < 1e-9) s.codeOnly.exact++;
        if (Math.abs(tm - cm) <= 0.5 + 1e-9) s.codeOnly.within05++;
      }
      tt += tm;
      mt += mm;
      for (const pr of q.results ?? []) {
        s.needsReview.total++;
        if (pr.result === 'needs_review') s.needsReview.points++;
      }
    }
    tTot.push(tt);
    mTot.push(mt);
  }
  s.pageSecondsMedian = +median(pageLat).toFixed(1);
  s.classifySecondsMedian = +median(clsLat).toFixed(1);
  s.marks.mae = s.marks.compared ? +(absSum / s.marks.compared).toFixed(3) : 0;
  s.totals.pearson = +pearson(tTot, mTot).toFixed(3);
  s.totals.mae = tTot.length ? +(tTot.reduce((a, x, i) => a + Math.abs(x - mTot[i]), 0) / tTot.length).toFixed(2) : 0;
  return s;
}

/** Transcription accuracy against known text (synthetic sheets): mean word / digit accuracy per student. */
export function textAccuracy(runs: StudentRun[], truth: Record<string, { pages: string[] }>): { students: number; word: number; digit: number } | null {
  const scored = runs.filter((r) => truth[r.studentId]);
  if (!scored.length) return null;
  let w = 0, d = 0;
  for (const r of scored) {
    const expected = truth[r.studentId].pages.join('\n');
    const actual = r.pages.flatMap((p) => p.lines).join('\n');
    w += wordAccuracy(expected, actual);
    d += digitAccuracy(expected, actual);
  }
  return { students: scored.length, word: +(w / scored.length).toFixed(3), digit: +(d / scored.length).toFixed(3) };
}
