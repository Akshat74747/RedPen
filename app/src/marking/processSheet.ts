// Read and mark one student's sheet on this laptop.
//  1. Build model images: <=1024 px JPEG, header box (name/roll) blacked out on page 1.
//  2. Transcribe each page ONLY_ON_DEVICE (cloud only if the teacher consented for this sheet).
//  3. Split into answers, mark each point (cloud-drafted lookFor phrases, on-device judgement),
//     verify evidence + arithmetic in code, compute suggested marks.
//  4. Save everything locally. Nothing student-level is written to Firestore.
import { NeedsConsentError, runAI, type Where } from '../ai/hybrid';
import { runStudent, type Gen } from '../eval/pipeline';
import { suggestedMarks } from '../core/marks';
import { prepareImage } from '../ui/shared/image';
import { store, type QuestionWork, type SheetRecord, type TestRecord } from '../data/localStore';

const queue: string[] = [];
let running = false;
const listeners = new Set<() => void>();
export function onQueueChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function queuedIds() {
  return [...queue];
}

export function enqueue(ids: string[]) {
  for (const id of ids) if (!queue.includes(id)) queue.push(id);
  listeners.forEach((l) => l());
  void pump();
}

async function pump() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const id = queue[0];
      try {
        await processSheet(id);
      } catch (e) {
        await store.patchSheet(id, { status: 'error', error: String(e), progress: undefined });
      }
      queue.shift();
      listeners.forEach((l) => l());
    }
  } finally {
    running = false;
  }
}

async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function buildModelPages(sheet: SheetRecord): Promise<Blob[]> {
  const out: Blob[] = [];
  for (let i = 0; i < sheet.pages.length; i++) {
    const masks = i === 0 && sheet.headerBox ? [sheet.headerBox] : [];
    const p = await prepareImage(sheet.pages[i], { maxSide: 1024, masks });
    out.push(await (await fetch(p.dataUrl)).blob());
  }
  return out;
}

export async function processSheet(id: string): Promise<void> {
  const sheet = await store.getSheet(id);
  if (!sheet || sheet.seeded || !sheet.pages.length) return;
  const test = (await store.getTest(sheet.testId)) as TestRecord;
  await store.patchSheet(id, { status: 'reading', progress: 'Preparing images', error: undefined });

  const modelPages = await buildModelPages(sheet);
  await store.patchSheet(id, { modelPages });
  const b64 = await Promise.all(modelPages.map(blobToBase64));

  const wheres = new Set<Where>();
  let consentNeeded = false;
  const gen: Gen = async (purpose, parts, schema) => {
    try {
      const r = await runAI<never>({ purpose, studentData: true, cloudConsent: !!sheet.cloudConsent, parts, schema });
      wheres.add(r.where);
      return { data: r.data, latencyMs: r.latencyMs };
    } catch (e) {
      if (e instanceof NeedsConsentError) consentNeeded = true;
      throw e;
    }
  };

  const t0 = performance.now();
  const run = await runStudent(sheet.studentId, b64, test.scheme, gen, {
    parallel: false,
    marking: 'perPoint',
    style: test.markingStyle ?? 'strict',
    onProgress: (msg) => void store.patchSheet(id, { progress: msg, status: msg.startsWith('Reading') ? 'reading' : 'marking' }),
  });

  if (consentNeeded && run.pages.every((p) => p.error)) {
    await store.patchSheet(id, { status: 'needs_consent', progress: undefined });
    return;
  }

  const questions: QuestionWork[] = run.questions.map((q) => {
    const sq = test.scheme.find((s) => s.qNo === q.qNo)!;
    const marks: Record<string, number> = {};
    const isMcq = q.letter !== undefined || (sq.maxMarks === 1 && sq.points.length === 1 && /^[A-D]\b/.test(sq.answerKey ?? ''));
    if (isMcq) {
      const correct = /^\s*([A-D])/.exec(sq.answerKey ?? '')?.[1];
      const ok = !!q.letter && q.letter === correct;
      marks[sq.points[0].id] = ok ? sq.points[0].marks : 0;
      return {
        qNo: q.qNo,
        text: q.text,
        letter: q.letter,
        results: [{ pointId: sq.points[0].id, result: q.letter ? (ok ? 'got' : 'missing') : 'needs_review', decidedBy: 'code', reason: q.letter ? undefined : 'No option letter found' }],
        marks,
      };
    }
    for (const pr of q.results ?? []) {
      const pt = sq.points.find((p) => p.id === pr.pointId);
      if (pt) marks[pt.id] = suggestedMarks(pr.result, pt.marks);
    }
    return { qNo: q.qNo, text: q.text, results: q.results ?? [], marks, hints: q.hints, latencyMs: q.latencyMs, error: q.error };
  });

  await store.patchSheet(id, {
    status: 'ready',
    progress: undefined,
    transcript: run.pages.map((p) => p.lines),
    unassigned: run.unassigned,
    questions,
    readWhere: wheres.has('cloud') ? 'cloud' : 'device',
    readSeconds: Math.round((performance.now() - t0) / 100) / 10,
  });
}
