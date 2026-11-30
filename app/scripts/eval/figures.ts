// Add teaching illustrations to chosen questions of a detailed scheme (cloud, public material only).
// Usage: tsx scripts/eval/figures.ts <scheme.json> <subject> <chapter> <qNos comma-separated> [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { detailInput, toFigure } from '../../src/core/detail';
import { guardOutbound } from '../../src/core/outboundGuard';
import type { SchemeQuestion } from '../../src/core/types';
import { figurePrompt } from '../../src/ai/prompts';
import { figureSchema } from '../../src/ai/schemas';
import { generate, pool } from './aiLogic';

const [schemePath, subject, chapter, list, outPath] = process.argv.slice(2);
const raw = JSON.parse(readFileSync(schemePath, 'utf8'));
const scheme: SchemeQuestion[] = Array.isArray(raw) ? raw : raw.scheme;
const want = new Set(list.split(',').map((s) => s.trim()));
const t0 = Date.now();
await pool(scheme.filter((q) => want.has(q.qNo)), 6, async (q) => {
  const payload = guardOutbound('detail', detailInput(q, subject, chapter));
  const r = await generate<{ figureTitle: string; figureSvg: string }>([figurePrompt(payload)], figureSchema);
  const f = toFigure(r.data);
  if (f && q.detail) q.detail.figure = f;
  console.log(`Q${q.qNo}: ${f ? `${f.title} (${f.svg.length} chars)` : 'rejected'}`);
});
writeFileSync(outPath ?? schemePath, JSON.stringify(Array.isArray(raw) ? scheme : { ...raw, scheme }, null, 2));
console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
