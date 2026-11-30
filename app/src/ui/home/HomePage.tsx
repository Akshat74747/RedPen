import { useMemo, useState } from 'react';
import { store, type SheetRecord, type TestRecord } from '../../data/localStore';
import { loadDemo, DEMO_TEST_ID } from '../../data/seed';
import { go, useStore } from '../shared/hooks';
import { Icon, type IconName } from '../shared/Icon';

const STEPS: [IconName, string, string][] = [
  ['key', 'Set the answer key', 'Upload the question paper. The cloud drafts the key and marking points; you approve.'],
  ['camera', 'Photograph the sheets', 'Gemini Nano reads each answer on this laptop. The name area is blacked out first.'],
  ['eye', 'Review suggestions', 'Every suggestion quotes the student’s words. Unclear ones come first. You decide.'],
  ['target', 'See what to reteach', 'Which ideas the class missed and why, with a ready lesson plan.'],
];

const SUBJECT_TINT = ['#6366f1', '#2f9d9a', '#e08a2c', '#d64a8a', '#7550d8', '#1f8a5b'];

function TestCard({ t, sheets, color }: { t: TestRecord; sheets: SheetRecord[]; color: string }) {
  const total = sheets.length;
  const confirmed = sheets.filter((s) => s.status === 'confirmed').length;
  const ready = sheets.filter((s) => s.status === 'ready').length;
  const pct = total ? confirmed / total : 0;
  return (
    <a href={`#/test/${t.id}`} className="card test-card" style={{ color: 'inherit', textDecoration: 'none', display: 'block' }}>
      <div className="row between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <span className="icon-chip" style={{ color, background: `${color}14` }}>
          <Icon name="tests" size={20} />
        </span>
        <div className="row" style={{ gap: 6 }}>
          {ready > 0 && <span className="badge badge-warn plain">{ready} to review</span>}
          {t.demo && <span className="badge badge-lilac plain">Demo</span>}
        </div>
      </div>
      <h3 style={{ margin: '14px 0 4px' }}>{t.title}</h3>
      <p className="muted small">
        {t.subject} · {t.chapter}
      </p>
      <p className="tiny muted" style={{ marginTop: 2 }}>
        {t.classId} · {new Date(t.date).toLocaleDateString()} · {t.scheme.length} questions
      </p>
      <div className="row between" style={{ marginTop: 16, marginBottom: 6 }}>
        <span className="tiny muted">{t.schemeApproved ? `${confirmed} of ${total} sheets confirmed` : 'Answer key not approved yet'}</span>
        <span className="tiny" style={{ fontWeight: 700, color }}>{Math.round(pct * 100)}%</span>
      </div>
      <div className="bar">
        <span style={{ width: `${pct * 100}%`, background: color }} />
      </div>
    </a>
  );
}

export function HomePage() {
  const tests = useStore(() => store.listTests()) ?? [];
  const all = useStore(async () => (await Promise.all((await store.listTests()).map((t) => store.sheetsForTest(t.id)))).flat(), []) ?? [];
  const classes = useStore(() => store.listClasses(), []) ?? [];
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const colors = useMemo(() => {
    const subs = [...new Set(tests.map((t) => t.subject))].sort();
    return Object.fromEntries(subs.map((s, i) => [s, SUBJECT_TINT[i % SUBJECT_TINT.length]]));
  }, [tests]);

  async function demo() {
    setLoading(true);
    setErr(null);
    try {
      await loadDemo();
      go(`/test/${DEMO_TEST_ID}/sheets`);
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
    }
  }

  const stats: [IconName, string, number, string][] = [
    ['tests', 'Tests', tests.length, 'var(--blue)'],
    ['checkCircle', 'Sheets confirmed', all.filter((s) => s.status === 'confirmed').length, 'var(--green)'],
    ['eye', 'Ready to review', all.filter((s) => s.status === 'ready').length, 'var(--amber)'],
    ['students', 'Students', classes.reduce((a, c) => a + c.students.length, 0), 'var(--lilac)'],
  ];

  return (
    <div className="stack" style={{ gap: 26 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
            <span className="title-icon">
              <Icon name="tests" size={22} />
            </span>
            <h1>Tests</h1>
          </div>
          <p className="muted">Mark a class’s answer sheets on this laptop and see what they didn’t understand.</p>
        </div>
        <div className="row">
          <button className="ghost" onClick={demo} disabled={loading}>
            {loading ? <span className="spinner" /> : <Icon name="play" size={15} />} {tests.some((t) => t.id === DEMO_TEST_ID) ? 'Reset demo class' : 'Load demo class'}
          </button>
          <button className="primary" onClick={() => go('/tests/new')}>
            <Icon name="plus" size={16} /> New test
          </button>
        </div>
      </div>
      {err && <p className="error small">{err}</p>}

      <section className="grid-4">
        {stats.map(([icon, label, n, color]) => (
          <div key={label} className="stat">
            <div className="row" style={{ gap: 8 }}>
              <Icon name={icon} size={16} style={{ color }} />
              <span className="small muted">{label}</span>
            </div>
            <div className="num" style={{ color, marginTop: 8 }}>{n}</div>
          </div>
        ))}
      </section>

      {tests.length === 0 ? (
        <section className="card pad-lg">
          <p className="eyebrow">Quick start</p>
          <div className="grid-4" style={{ marginTop: 14 }}>
            {STEPS.map(([icon, h, p], i) => (
              <div key={h} className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap', gap: 12 }}>
                <span className="step-num">{i + 1}</span>
                <div>
                  <h4 className="row" style={{ gap: 6 }}>
                    <Icon name={icon} size={16} style={{ color: 'var(--blue)' }} /> {h}
                  </h4>
                  <p className="small muted" style={{ marginTop: 4 }}>{p}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="row" style={{ marginTop: 20 }}>
            <button className="primary" onClick={demo} disabled={loading}>
              {loading ? <span className="spinner" /> : <Icon name="play" size={15} />} Load the demo class
            </button>
            <span className="small muted">Fictional students and developer-written answer sheets.</span>
          </div>
        </section>
      ) : (
        <section className="grid-3">
          {tests.map((t) => (
            <TestCard key={t.id} t={t} sheets={all.filter((s) => s.testId === t.id)} color={colors[t.subject] ?? 'var(--blue)'} />
          ))}
        </section>
      )}
    </div>
  );
}
