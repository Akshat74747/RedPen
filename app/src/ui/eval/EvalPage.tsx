// Dev-only on-device evaluation: runs the product marking pipeline with Gemini Nano (ONLY_ON_DEVICE)
// over local evaluation sheets and compares with ground-truth marks (and exact text, for synthetic
// sheets). Results are saved by the dev server into the dataset's eval-results/device-nano folder.
import { useEffect, useState } from 'react';
import { runAI } from '../../ai/hybrid';
import {
  parseTeacherCsv,
  runStudent,
  score,
  textAccuracy,
  type Gen,
  type Score,
  type StudentRun,
  type TeacherRow,
} from '../../eval/pipeline';
import type { SchemeQuestion } from '../../core/types';

type Manifest = Record<string, { file: string; ink: number }[]>;
type Truth = Record<string, { pages: string[] }>;

function usablePages(pages: { file: string; ink: number }[]) {
  const maxInk = Math.max(...pages.map((p) => p.ink));
  return maxInk < 0.002 ? pages : pages.filter((p) => p.ink >= 0.0008);
}

async function toBase64(url: string): Promise<string> {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

const gen: Gen = async (purpose, parts, schema) => {
  const r = await runAI<never>({ purpose, studentData: true, parts, schema });
  if (r.where !== 'device') throw new Error('not on device');
  return { data: r.data, latencyMs: r.latencyMs };
};

export function EvalPage() {
  const [datasets, setDatasets] = useState<string[]>([]);
  const [ds, setDs] = useState('synthetic');
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [truth, setTruth] = useState<Truth>({});
  const [scheme, setScheme] = useState<SchemeQuestion[] | null>(null);
  const [teacher, setTeacher] = useState<TeacherRow[] | null>(null);
  const [count, setCount] = useState(4);
  const [start, setStart] = useState(1);
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(Score & { text?: ReturnType<typeof textAccuracy> }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [marking, setMarking] = useState<'perPoint' | 'answer'>('perPoint');

  useEffect(() => {
    fetch('/__eval/datasets')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Evaluation data is only available on the dev server.'))))
      .then((list: string[]) => {
        setDatasets(list);
        if (!list.includes('synthetic') && list.length) setDs(list[0]);
      })
      .catch((e) => setError(String(e)));
    fetch('/__eval/scheme')
      .then((r) => r.json())
      .then((s) => setScheme((s as { scheme: SchemeQuestion[] }).scheme))
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    if (!datasets.includes(ds)) return;
    setManifest(null);
    Promise.all([
      fetch(`/__eval/${ds}/manifest`).then((r) => r.json()),
      fetch(`/__eval/${ds}/teacher`).then((r) => r.text()),
      fetch(`/__eval/${ds}/truth`).then((r) => r.json()),
    ])
      .then(([m, t, tr]) => {
        setManifest(m);
        setTeacher(parseTeacherCsv(t));
        setTruth(tr);
        setCount(ds === 'synthetic' ? Object.keys(m).length : 3);
        setStart(1);
      })
      .catch((e) => setError(String(e)));
  }, [ds, datasets]);

  const add = (line: string) => setLog((l) => [...l, `${new Date().toLocaleTimeString()}  ${line}`]);

  async function run() {
    if (!manifest || !scheme || !teacher) return;
    setBusy(true);
    setResult(null);
    setLog([]);
    const ids = Object.keys(manifest).slice(start - 1, start - 1 + count);
    const runs: StudentRun[] = [];
    const t0 = performance.now();
    for (const sid of ids) {
      const pages = usablePages(manifest[sid]);
      add(`${sid}: reading ${pages.length} pages on this laptop…`);
      const b64 = await Promise.all(pages.map((p) => toBase64(`/__eval/${ds}/img/${p.file}`)));
      const r = await runStudent(sid, b64, scheme, gen, { parallel: false, marking });
      runs.push(r);
      const pageErr = r.pages.filter((p) => p.error);
      add(
        `${sid}: pages ${r.pages.map((p) => (p.error ? 'ERR' : `${(p.latencyMs / 1000).toFixed(0)}s`)).join(', ')} · ` +
          `${r.questions.filter((q) => q.text).length} answers found · ${r.questions.filter((q) => q.error).length} classify errors`,
      );
      if (pageErr.length) add(`  first page error: ${pageErr[0].error?.slice(0, 200)}`);
      await fetch(`/__eval/${ds}/result/${sid}`, { method: 'POST', body: JSON.stringify(r) });
    }
    const s = { ...score(runs, teacher), text: textAccuracy(runs, truth) };
    const summary = { dataset: ds, marking, backend: 'gemini-nano (ONLY_ON_DEVICE)', userAgent: navigator.userAgent, wallSeconds: Math.round((performance.now() - t0) / 1000), ...s };
    await fetch(`/__eval/${ds}/result/summary`, { method: 'POST', body: JSON.stringify(summary, null, 2) });
    setResult(s);
    add(`Done. Results saved to ${ds}/eval-results/device-nano.`);
    setBusy(false);
  }

  return (
    <div className="page">
      <h2>On-device evaluation (dev only)</h2>
      <p className="muted">
        Runs transcription and point classification with Gemini Nano only (no cloud) and compares suggested marks with the
        ground truth. Click <b>Prepare on-device model</b> on the right first.
      </p>
      {error && <p className="error">{error}</p>}
      {datasets.length > 0 && (
        <div className="row">
          <label>
            Sheets
            <select value={ds} onChange={(e) => setDs(e.target.value)} disabled={busy}>
              {datasets.map((d) => (
                <option key={d} value={d}>
                  {d === 'synthetic' ? 'Synthetic neat handwriting (fictional)' : 'Research dataset (real scans)'}
                </option>
              ))}
            </select>
          </label>
          <label>
            Marking
            <select value={marking} onChange={(e) => setMarking(e.target.value as 'perPoint' | 'answer')} disabled={busy}>
              <option value="perPoint">Per point, cloud-drafted look-for phrases (new)</option>
              <option value="answer">Whole answer at once (old)</option>
            </select>
          </label>
          <label>
            First student
            <input type="text" value={start} onChange={(e) => setStart(Math.max(1, Number(e.target.value) || 1))} style={{ width: 80 }} />
          </label>
          <label>
            How many
            <input type="text" value={count} onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))} style={{ width: 80 }} />
          </label>
          <button onClick={run} disabled={busy || !scheme || !manifest}>
            {busy ? 'Running on this laptop…' : `Run on device (${count} students)`}
          </button>
        </div>
      )}
      {log.length > 0 && <pre className="transcript">{log.join('\n')}</pre>}
      {result && <pre className="transcript">{JSON.stringify(result, null, 2)}</pre>}
    </div>
  );
}
