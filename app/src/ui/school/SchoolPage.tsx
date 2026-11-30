import { useEffect, useMemo, useState } from 'react';
import { schoolMatrix, WEAK, type PublishedTest } from '../../core/school';
import { getConceptStats, listConcepts, listTests } from '../../data/firestore';
import { getMembership, join, leave } from '../../data/school';
import { useStore } from '../shared/hooks';

const pct = (x: number) => `${Math.round(x * 100)}%`;
// Sequential, one hue (blue), light -> dark by share of students who lost marks.
const RAMP = ['#eef5fd', '#cfe3fa', '#a6cbf5', '#6fa9ec', '#3b84de', '#1f5fb0'];
const cellColor = (v: number) => RAMP[Math.min(RAMP.length - 1, Math.floor(v * RAMP.length))];

function JoinCard() {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="card pad-lg stack" style={{ maxWidth: 560 }}>
      <div>
        <h3>Join your school</h3>
        <p className="small muted" style={{ marginTop: 4 }}>
          Your school shares a join code. Teachers publish class-level results; the head of department compares sections. No student data is ever shared.
        </p>
      </div>
      <label className="field">
        Join code
        <input type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. REDPEN-HOD" />
      </label>
      <label className="field">
        Your name (shown to colleagues)
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ms. Rao" />
      </label>
      {err && <p className="small error">{err}</p>}
      <div className="row between">
        <span className="tiny muted">
          Demo school codes: <span className="kbd">REDPEN-HOD</span> (head of department) · <span className="kbd">REDPEN-TEACH</span> (teacher)
        </span>
        <button
          className="primary"
          disabled={busy || !code.trim() || !name.trim()}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              await join(code, name);
            } catch (e) {
              setErr(String(e instanceof Error ? e.message : e).slice(0, 200));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? <span className="spinner" /> : 'Join'}
        </button>
      </div>
    </div>
  );
}

export function SchoolPage() {
  const m = useStore(() => getMembership(), []);
  const [tests, setTests] = useState<PublishedTest[] | null>(null);
  const [names, setNames] = useState<Record<string, { name: string }>>({});
  const [err, setErr] = useState<string | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!m) return;
    let alive = true;
    setErr(null);
    (async () => {
      const [list, concepts] = await Promise.all([listTests(m.schoolId), listConcepts(m.schoolId)]);
      const withStats = await Promise.all(list.map(async (t) => ({ ...t, stats: await getConceptStats(m.schoolId, t.id) })));
      if (!alive) return;
      setNames(concepts);
      setTests(withStats.filter((t) => Object.keys(t.stats).length > 0));
    })().catch((e) => alive && setErr(String(e instanceof Error ? e.message : e).slice(0, 240)));
    return () => {
      alive = false;
    };
  }, [m, reload]);

  const groups = useMemo(() => [...new Set((tests ?? []).map((t) => `${t.subject} · ${t.chapter}`))].sort(), [tests]);
  const active = group ?? groups[0];
  const matrix = useMemo(() => {
    if (!tests || !active) return null;
    const [subject, chapter] = active.split(' · ');
    return schoolMatrix(tests, subject, chapter);
  }, [tests, active]);

  if (m === undefined)
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <p className="eyebrow">School</p>
            <h1 style={{ marginTop: 6 }}>School view</h1>
          </div>
        </div>
        <JoinCard />
      </div>
    );

  const multi = matrix?.rows.filter((r) => r.weakIn.length >= 2) ?? [];

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow">School · {m.role === 'hod' ? 'Head of department' : 'Teacher'}</p>
          <h1 style={{ marginTop: 6 }}>{m.schoolName}</h1>
          <p className="small muted" style={{ marginTop: 6 }}>
            The same concept across sections, from results teachers chose to publish: class-level counts only, groups under 5 students hidden.
          </p>
        </div>
        <div className="row">
          <span className="badge badge-cloud plain">Firestore · aggregates only</span>
          <button className="ghost sm" onClick={() => setReload((x) => x + 1)}>
            Refresh
          </button>
          <button className="ghost sm" onClick={() => void leave()}>
            Leave
          </button>
        </div>
      </div>
      {err && <p className="error small">{err}</p>}
      {!tests && !err && (
        <p className="muted">
          <span className="spinner" /> Loading published results…
        </p>
      )}
      {tests && !tests.length && <div className="card empty">Nothing published yet. Publish a test from its Insights tab.</div>}
      {matrix && (
        <>
          <div className="row" style={{ gap: 6 }}>
            {groups.map((g) => (
              <button key={g} className={`sm ${g === active ? '' : 'ghost'}`} onClick={() => setGroup(g)}>
                {g}
              </button>
            ))}
          </div>
          <div className="grid-4" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            <div className="stat tint-blue">
              <div className="num">{matrix.sections.length}</div>
              <div className="lbl">sections published</div>
            </div>
            <div className="stat tint-red">
              <div className="num">{multi.length}</div>
              <div className="lbl">concepts weak in 2+ sections (40%+ lost marks)</div>
            </div>
            <div className="stat tint-lilac">
              <div className="num">{matrix.rows.length}</div>
              <div className="lbl">concepts compared</div>
            </div>
          </div>
          {multi.length > 0 && (
            <div className="card tint-amber">
              <h3>Weak across sections</h3>
              <p className="tiny muted" style={{ marginBottom: 6 }}>Worth a department-wide reteach, not just one class.</p>
              {multi.map((r) => (
                <div key={r.conceptKey} className="insight-item">
                  <b>{names[r.conceptKey]?.name ?? r.conceptKey}</b>
                  <span className="small">
                    {r.weakIn.map((c) => `${c} ${pct(r.bySection[c]!)}`).join(' · ')}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="card" style={{ padding: 8, overflowX: 'auto' }}>
            <table className="roster" style={{ minWidth: 520 }}>
              <thead>
                <tr>
                  <th>Concept</th>
                  {matrix.sections.map((c) => (
                    <th key={c} style={{ textAlign: 'center' }}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((r) => (
                  <tr key={r.conceptKey} style={{ cursor: 'default' }}>
                    <td style={{ fontWeight: 600 }}>
                      {names[r.conceptKey]?.name ?? r.conceptKey}
                      {r.weakIn.length >= 2 && <span className="chip amber" style={{ marginLeft: 8 }}>weak in {r.weakIn.length}</span>}
                    </td>
                    {matrix.sections.map((c) => {
                      const v = r.bySection[c];
                      return (
                        <td
                          key={c}
                          title={v === null ? 'Hidden: fewer than 5 students' : `${pct(v)} of students lost marks`}
                          style={{
                            textAlign: 'center',
                            background: v === null ? 'transparent' : cellColor(v),
                            color: v !== null && v >= 0.5 ? '#fff' : 'var(--ink)',
                            fontWeight: v !== null && v >= WEAK ? 700 : 500,
                            borderRadius: 6,
                          }}
                        >
                          {v === null ? <span className="tiny muted">hidden</span> : `${pct(v)}${v >= WEAK ? ' ⚠' : ''}`}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="tiny muted" style={{ padding: '8px 10px' }}>
              Cells: share of students who lost marks on the concept (darker = more). ⚠ = 40% or more. “hidden” = fewer than 5 students.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
