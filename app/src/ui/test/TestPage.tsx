import { store } from '../../data/localStore';
import { go, useStore } from '../shared/hooks';
import { KeyTab } from './KeyTab';
import { SheetsTab } from './SheetsTab';
import { InsightsTab } from './InsightsTab';

export function TestPage({ testId, tab }: { testId: string; tab?: string }) {
  const test = useStore(() => store.getTest(testId), [testId]);
  const sheets = useStore(() => store.sheetsForTest(testId), [testId]) ?? [];
  if (test === undefined) return <p className="muted">Loading…</p>;
  if (!test) return <p className="muted">Test not found.</p>;

  const active = tab ?? (test.schemeApproved ? 'sheets' : 'key');
  const confirmed = sheets.filter((s) => s.status === 'confirmed').length;
  const steps = [
    { n: 1, label: 'Answer key', done: test.schemeApproved, tab: 'key' },
    { n: 2, label: 'Answer sheets', done: sheets.length > 0 && sheets.every((s) => s.status !== 'new'), tab: 'sheets' },
    { n: 3, label: 'Review', done: sheets.length > 0 && confirmed === sheets.length, tab: 'sheets' },
    { n: 4, label: 'Insights', done: false, tab: 'insights' },
  ];

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <a href="#/tests">Tests</a> · {test.subject} · {test.chapter}
          </p>
          <h1 style={{ marginTop: 6 }}>{test.title}</h1>
          <div className="steps" style={{ marginTop: 12 }}>
            {steps.map((s) => (
              <span key={s.n} className={`step ${s.done ? 'done' : s.tab === active ? 'now' : ''}`}>
                <span className="n">{s.done ? '✓' : s.n}</span>
                {s.label}
              </span>
            ))}
          </div>
        </div>
        <div className="row">
          <span className="badge badge-muted plain">{test.classId}</span>
          <span className="badge badge-muted plain">{test.scheme.length} questions · {test.scheme.reduce((a, q) => a + q.maxMarks, 0)} marks</span>
        </div>
      </div>
      <div className="tabs">
        {[
          ['key', 'Answer key'],
          ['sheets', `Answer sheets${sheets.length ? ` · ${confirmed}/${sheets.length}` : ''}`],
          ['insights', 'Insights'],
        ].map(([k, l]) => (
          <button key={k} className={`tab ${active === k ? 'active' : ''}`} onClick={() => go(`/test/${testId}/${k}`)}>
            {l}
          </button>
        ))}
      </div>
      {active === 'key' && <KeyTab test={test} />}
      {active === 'sheets' && <SheetsTab test={test} sheets={sheets} />}
      {active === 'insights' && <InsightsTab test={test} sheets={sheets} />}
    </div>
  );
}
