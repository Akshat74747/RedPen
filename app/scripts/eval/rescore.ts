// Score stored eval runs against the teacher's marks for the first N students (no AI calls).
// Usage: tsx scripts/eval/rescore.ts <datasetDir> <resultsDirName> [count] [teacher.csv]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseTeacherCsv, score, type StudentRun } from '../../src/eval/pipeline';

const [dataDir, dirName, countArg = '50'] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(join(dataDir, 'Student_Images_1024', 'manifest.json'), 'utf8')) as Record<string, unknown>;
const ids = Object.keys(manifest).slice(0, Number(countArg));
const teacher = parseTeacherCsv(readFileSync(join(dataDir, 'Teacher_manual_marks_Anonymized.csv'), 'utf8'));
const runs: StudentRun[] = ids
  .map((id) => join(dataDir, 'eval-results', dirName, `${id}.json`))
  .filter(existsSync)
  .map((f) => JSON.parse(readFileSync(f, 'utf8')));

// Direction of disagreement on short answers.
let teacherSum = 0;
let suggestedSum = 0;
let below = 0;
let above = 0;
for (const run of runs) {
  const t = teacher.find((x) => x.studentId === run.studentId);
  if (!t) continue;
  for (const q of run.questions) {
    const tm = t.marks[q.qNo];
    if (tm === null || tm === undefined || q.suggested === undefined) continue;
    teacherSum += tm;
    suggestedSum += q.suggested;
    if (q.suggested < tm) below++;
    else if (q.suggested > tm) above++;
  }
}
const s = score(runs, teacher);
console.log(
  JSON.stringify(
    { dir: dirName, students: runs.length, marks: s.marks, totals: s.totals, needsReview: s.needsReview, bias: { teacherSum, suggestedSum, below, above } },
    null,
    1,
  ),
);
