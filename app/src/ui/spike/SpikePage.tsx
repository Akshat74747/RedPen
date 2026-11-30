// Phase 0 go / no-go spike (plan section 4).
// Upload developer-written handwriting photos, transcribe ONLY_ON_DEVICE, classify one answer,
// and copy measured results into docs/TESTING.md.
import { useState } from 'react';
import { transcribe } from '../../ai/transcribe';
import { classifyAnswer, type RawPointResult } from '../../ai/classify';
import { NeedsConsentError, type Where } from '../../ai/hybrid';
import { prepareImage, type PreparedImage } from '../shared/image';
import { HybridBadge } from '../shared/HybridBadge';
import { ConsentDialog } from '../shared/ConsentDialog';
import { digitAccuracy, wordAccuracy } from '../../core/accuracy';
import type { PromptPoint } from '../../ai/prompts';

interface Sample {
  id: number;
  name: string;
  img: PreparedImage;
  expected: string;
  lines?: string[];
  where?: Where;
  latencyMs?: number;
  error?: string;
  busy?: boolean;
}

const DEFAULT_POINTS: PromptPoint[] = [
  {
    id: 'p1',
    text: 'States the force with the correct SI unit, newton (N)',
    mixups: [
      { id: 'm1', description: 'uses kg (unit of mass) as the unit of force' },
      { id: 'm2', description: 'omits the unit' },
    ],
  },
];

export function SpikePage() {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [consentFor, setConsentFor] = useState<number | null>(null);
  const [transcript, setTranscript] = useState('');
  const [pointsJson, setPointsJson] = useState(JSON.stringify(DEFAULT_POINTS, null, 2));
  const [cls, setCls] = useState<{ results: RawPointResult[]; where: Where; latencyMs: number } | null>(null);
  const [clsError, setClsError] = useState<string | null>(null);
  const [clsBusy, setClsBusy] = useState(false);

  const update = (id: number, patch: Partial<Sample>) =>
    setSamples((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  async function addFiles(files: FileList | null) {
    if (!files) return;
    const next: Sample[] = [];
    for (const f of Array.from(files)) {
      const img = await prepareImage(f);
      next.push({ id: Date.now() + Math.random(), name: f.name, img, expected: '' });
    }
    setSamples((s) => [...s, ...next]);
  }

  async function run(id: number, cloudConsent = false) {
    const s = samples.find((x) => x.id === id);
    if (!s) return;
    update(id, { busy: true, error: undefined });
    try {
      const r = await transcribe(s.img.base64, cloudConsent);
      update(id, { busy: false, lines: r.data.lines, where: r.where, latencyMs: r.latencyMs });
    } catch (e) {
      if (e instanceof NeedsConsentError) {
        update(id, { busy: false, error: `On-device failed: ${String(e.cause ?? e.message)}` });
        setConsentFor(id);
      } else {
        update(id, { busy: false, error: String(e) });
      }
    }
  }

  async function runClassify(cloudConsent = false) {
    setClsBusy(true);
    setClsError(null);
    setCls(null);
    try {
      const pts = JSON.parse(pointsJson) as PromptPoint[];
      const r = await classifyAnswer(transcript, pts, cloudConsent);
      setCls({ results: r.data.results, where: r.where, latencyMs: r.latencyMs });
    } catch (e) {
      setClsError(String(e instanceof NeedsConsentError ? `${e.message} (${String(e.cause)})` : e));
    } finally {
      setClsBusy(false);
    }
  }

  function markdown(): string {
    const rows = samples
      .filter((s) => s.lines)
      .map((s) => {
        const actual = s.lines!.join('\n');
        const wa = s.expected ? `${Math.round(wordAccuracy(s.expected, actual) * 100)}%` : 'n/a';
        const da = s.expected ? `${Math.round(digitAccuracy(s.expected, actual) * 100)}%` : 'n/a';
        return `| ${s.name} | ${s.where} | ${((s.latencyMs ?? 0) / 1000).toFixed(1)} | ${wa} | ${da} | ${actual.replace(/\n/g, ' / ').replace(/\|/g, '\\|')} |`;
      });
    return [
      `Measured ${new Date().toISOString()} · ${navigator.userAgent}`,
      '',
      '| Sample | Backend | Seconds | Word acc. | Digit acc. | Transcript |',
      '|---|---|---|---|---|---|',
      ...rows,
    ].join('\n');
  }

  const consentSample = samples.find((s) => s.id === consentFor);

  return (
    <div className="page">
      <h2>Phase 0 · Handwriting spike</h2>
      <p className="muted">
        Use only developer-written synthetic answers. Images are downscaled to 1024 px and processed with{' '}
        <code>ONLY_ON_DEVICE</code>.
      </p>

      <label className="file">
        <input type="file" accept="image/jpeg,image/png" multiple onChange={(e) => addFiles(e.target.files)} />
        Add answer photos
      </label>

      {samples.map((s) => (
        <section key={s.id} className="card spike-sample">
          <img src={s.img.dataUrl} alt={s.name} />
          <div>
            <h4>
              {s.name} <span className="muted small">{s.img.width}×{s.img.height}</span>
            </h4>
            <textarea
              placeholder="Expected transcript (what you actually wrote), for accuracy"
              value={s.expected}
              onChange={(e) => update(s.id, { expected: e.target.value })}
              rows={3}
            />
            <div className="row">
              <button onClick={() => run(s.id)} disabled={s.busy}>
                {s.busy ? 'Reading…' : 'Transcribe on device'}
              </button>
              {s.lines && (
                <button className="secondary" onClick={() => setTranscript(s.lines!.join('\n'))}>
                  Use for classification
                </button>
              )}
              {s.where && <HybridBadge where={s.where} latencyMs={s.latencyMs} cloudLabel="masked answer (consented)" />}
            </div>
            {s.error && <p className="error small">{s.error}</p>}
            {s.lines && (
              <>
                <pre className="transcript">{s.lines.join('\n')}</pre>
                {s.expected && (
                  <p className="small">
                    Word accuracy {Math.round(wordAccuracy(s.expected, s.lines.join('\n')) * 100)}% · digit accuracy{' '}
                    {Math.round(digitAccuracy(s.expected, s.lines.join('\n')) * 100)}%
                  </p>
                )}
              </>
            )}
          </div>
        </section>
      ))}

      <section className="card">
        <h3>Classification (one answer)</h3>
        <label>
          Transcript
          <textarea value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={4} />
        </label>
        <label>
          Marking points (JSON)
          <textarea value={pointsJson} onChange={(e) => setPointsJson(e.target.value)} rows={8} className="mono" />
        </label>
        <div className="row">
          <button onClick={() => runClassify()} disabled={clsBusy || !transcript.trim()}>
            {clsBusy ? 'Classifying…' : 'Classify on device'}
          </button>
          <button className="secondary" onClick={() => runClassify(true)} disabled={clsBusy || !transcript.trim()}>
            Compare: cloud (synthetic data only)
          </button>
          {cls && <HybridBadge where={cls.where} latencyMs={cls.latencyMs} cloudLabel="synthetic test" />}
        </div>
        {clsError && <p className="error small">{clsError}</p>}
        {cls && <pre className="transcript">{JSON.stringify(cls.results, null, 2)}</pre>}
      </section>

      {samples.some((s) => s.lines) && (
        <section className="card">
          <h3>Results for docs/TESTING.md</h3>
          <button className="secondary" onClick={() => navigator.clipboard.writeText(markdown())}>
            Copy as Markdown
          </button>
          <pre className="transcript">{markdown()}</pre>
        </section>
      )}

      <ConsentDialog
        open={consentFor !== null}
        previewDataUrl={consentSample?.img.dataUrl}
        onNo={() => setConsentFor(null)}
        onYes={() => {
          const id = consentFor!;
          setConsentFor(null);
          run(id, true);
        }}
      />
    </div>
  );
}
