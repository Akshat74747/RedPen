// Test run: answer key / marking scheme generation (parallel chunks) from a question paper + syllabus.
// Usage: npx tsx scripts/eval/scheme.ts <questionPaper.txt> <syllabus.txt> <out.json> [teacherKey.txt] [officialMcqKey "1B,2C,..."]
import { readFileSync, writeFileSync } from 'node:fs';
import { generate, CLOUD_MODEL } from './aiLogic';
import { THINKING } from '../../src/ai/thinking';
import { draftSchemeParallel } from '../../src/ai/schemeParallel';
import type { DraftQuestion } from '../../src/core/schemeDraft';

const [qpPath, sylPath, outPath, keyPath, mcqArg] = process.argv.slice(2);
const t0 = performance.now();
const draft = await draftSchemeParallel(
  (prompt, schema) => generate<{ questions: DraftQuestion[] }>([prompt], schema, THINKING.scheme),
  {
    questionPaper: readFileSync(qpPath, 'utf8'),
    syllabus: readFileSync(sylPath, 'utf8'),
    teacherKey: keyPath && keyPath !== '-' ? readFileSync(keyPath, 'utf8') : undefined,
    subject: 'Data Science',
    chapter: 'Unit 1',
  },
);
const seconds = Math.round((performance.now() - t0) / 100) / 10;
const official = new Map((mcqArg ?? '').split(',').filter(Boolean).map((x) => [x.replace(/\D/g, ''), x.replace(/\d/g, '')]));
const mcqWrong = draft.scheme
  .filter((q) => official.has(q.qNo))
  .filter((q) => /^\s*\(?([A-D])\b/.exec(q.answerKey ?? '')?.[1] !== official.get(q.qNo))
  .map((q) => `Q${q.qNo}: ${q.answerKey}`);
const summary = {
  model: CLOUD_MODEL,
  seconds,
  chunks: draft.chunks,
  questions: draft.scheme.length,
  points: draft.scheme.reduce((a, q) => a + q.points.length, 0),
  totalMarks: draft.scheme.reduce((a, q) => a + q.maxMarks, 0),
  withLookFor: draft.scheme.flatMap((q) => q.points).filter((p) => p.lookFor?.length).length,
  mcqKeyAgreement: official.size ? `${official.size - mcqWrong.length}/${official.size}` : 'n/a',
  mcqWrong,
  issues: draft.issues,
};
writeFileSync(outPath, JSON.stringify({ summary, scheme: draft.scheme }, null, 2));
console.log(JSON.stringify(summary, null, 2));
