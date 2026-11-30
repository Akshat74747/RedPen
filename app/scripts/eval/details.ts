// Draft the detailed answer key (worked solutions, marking notes, Bloom level, figures) for a scheme
// file, in the cloud, with the same prompt/schema/guard the app uses. Public material only.
// Usage: tsx scripts/eval/details.ts <scheme.json> <syllabus.txt> <subject> <chapter> [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { detailInput, toDetail, type RawDetail } from '../../src/core/detail';
import { guardOutbound } from '../../src/core/outboundGuard';
import type { SchemeQuestion } from '../../src/core/types';
import { detailPrompt } from '../../src/ai/prompts';
import { detailSchema } from '../../src/ai/schemas';
import { generate, pool } from './aiLogic';

const [schemePath, syllabusPath, subject, chapter, outPath] = process.argv.slice(2);
if (!schemePath || !syllabusPath || !subject || !chapter) {
  console.error('usage: details.ts <scheme.json> <syllabus.txt> <subject> <chapter> [out.json]');
  process.exit(1);
}
const raw = JSON.parse(readFileSync(schemePath, 'utf8'));
const scheme: SchemeQuestion[] = Array.isArray(raw) ? raw : raw.scheme;
const syllabus = readFileSync(syllabusPath, 'utf8');

const t0 = Date.now();
let figures = 0;
const out = await pool(scheme, 8, async (q) => {
  const payload = guardOutbound('detail', detailInput(q, subject, chapter));
  const r = await generate<RawDetail>([detailPrompt(payload, syllabus)], detailSchema);
  const d = toDetail(r.data);
  if (d.figure) figures++;
  process.stdout.write(`Q${q.qNo}${d.figure ? '*' : ''} `);
  return { ...q, detail: d };
});
const result = Array.isArray(raw) ? out : { ...raw, scheme: out };
writeFileSync(outPath ?? schemePath, JSON.stringify(result, null, 2));
console.log(`\n${out.length} questions, ${figures} figures, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
