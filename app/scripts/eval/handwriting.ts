// Cloud handwriting test run over the dataset (local evaluation only; outputs stay in the gitignored
// dataset folder). Usage:
//   npx tsx scripts/eval/handwriting.ts <datasetDir> <scheme.json> [count=50] [studentConcurrency=4]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { generate, pool, CLOUD_MODEL } from './aiLogic';
import { THINKING } from '../../src/ai/thinking';
import { parseTeacherCsv, runStudent, score, textAccuracy, type Gen, type StudentRun } from '../../src/eval/pipeline';
import type { SchemeQuestion } from '../../src/core/types';

const [dataDir, schemePath, countArg = '50', concArg = '4'] = process.argv.slice(2);
const imgDir = join(dataDir, 'Student_Images_1024');
const outDir = join(dataDir, 'eval-results', `cloud-${CLOUD_MODEL}-${basename(schemePath, '.json')}-${process.env.MARKING === 'answer' ? 'answer' : 'perPoint'}${process.env.STYLE === 'lenient' ? '-lenient' : ''}${process.env.OUT_SUFFIX ?? ''}`);
mkdirSync(outDir, { recursive: true });

const scheme = (JSON.parse(readFileSync(schemePath, 'utf8')) as { scheme: SchemeQuestion[] }).scheme;
const teacher = parseTeacherCsv(readFileSync(join(dataDir, 'Teacher_manual_marks_Anonymized.csv'), 'utf8'));
const manifest = JSON.parse(readFileSync(join(imgDir, 'manifest.json'), 'utf8')) as Record<string, { file: string; ink: number }[]>;

/** Skip blank back pages: blue-pen sheets with ~no ink on a page. Black-pen sheets keep every page. */
function usablePages(pages: { file: string; ink: number }[]) {
  const maxInk = Math.max(...pages.map((p) => p.ink));
  return maxInk < 0.002 ? pages : pages.filter((p) => p.ink >= 0.0008);
}

const gen: Gen = async (purpose, parts, schema) => generate(parts, schema, THINKING[purpose]);

const ids = Object.keys(manifest).slice(0, Number(countArg));
const t0 = Date.now();
const runs: StudentRun[] = await pool(ids, Number(concArg), async (sid) => {
  const pages = usablePages(manifest[sid]).map((p) => readFileSync(join(imgDir, p.file)).toString('base64'));
  const reuseFrom = process.env.REUSE_TRANSCRIPTS ? join(dataDir, 'eval-results', process.env.REUSE_TRANSCRIPTS, `${sid}.json`) : '';
  const reusePages = reuseFrom && existsSync(reuseFrom) ? (JSON.parse(readFileSync(reuseFrom, 'utf8')) as StudentRun).pages : undefined;
  const run = await runStudent(sid, pages, scheme, gen, { parallel: true, reusePages, marking: process.env.MARKING === 'answer' ? 'answer' : 'perPoint', style: process.env.STYLE === 'lenient' ? 'lenient' : 'strict' });
  writeFileSync(join(outDir, `${sid}.json`), JSON.stringify(run, null, 1));
  const errs = run.pages.filter((p) => p.error).length + run.questions.filter((q) => q.error).length;
  console.log(`${sid}: ${pages.length} pages, ${run.questions.filter((q) => q.text).length} answers found${errs ? `, ${errs} errors` : ''}`);
  return run;
});

const truthPath = join(dataDir, 'truth.json');
const truth = existsSync(truthPath) ? JSON.parse(readFileSync(truthPath, 'utf8')) : {};
const s = { ...score(runs, teacher), text: textAccuracy(runs, truth) };
const summary = { model: CLOUD_MODEL, scheme: basename(schemePath), thinking: THINKING, wallSeconds: Math.round((Date.now() - t0) / 1000), ...s };
writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
