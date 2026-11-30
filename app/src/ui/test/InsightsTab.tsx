import { useMemo, useState } from 'react';
import { aggregateConcepts, lostShare, rankConcepts } from '../../core/aggregate';
import type { ConfirmedSheet, ModelResult, SchemeQuestion } from '../../core/types';
import type { SheetRecord, TestRecord } from '../../data/localStore';
import { draftLessonPlan } from '../../ai/lessonPlan';
import { lessonConcepts } from '../../core/lessonPlan';
import { sensitiveContextFor } from '../../marking/sensitive';
import { newId, store } from '../../data/localStore';
import { go, useStore } from '../shared/hooks';
import { followups } from '../../core/followup';
import { useClassData } from '../students/useClassData';
import { getMembership, publishTest, publishedPayload } from '../../data/school';

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function toConfirmed(sheets: SheetRecord[]): ConfirmedSheet[] {
  return sheets
    .filter((s) => s.status === 'confirmed' && s.questions)
    .map((s) => ({
      studentId: s.studentId,
      testId: s.testId,
      points: s.questions!.flatMap((q) =>
        q.results.map((r) => ({
          pointId: r.pointId,
          result: (r.result === 'needs_review' ? 'unreadable' : r.result) as ModelResult,
          mixupId: r.mixupId,
          marks: q.marks[r.pointId] ?? 0,
        })),
      ),
    }));
}

export function InsightsTab({ test, sheets }: { test: TestRecord; sheets: SheetRecord[] }) {
  const confirmed = useMemo(() => toConfirmed(sheets), [sheets]);
  const stats = useMemo(() => aggregateConcepts(test.scheme, confirmed), [test.scheme, confirmed]);
  const ranked = useMemo(() => rankConcepts(stats), [stats]);
  const plans = useStore(() => store.listPlans(test.id), [test.id]) ?? [];
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [periods, setPeriods] = useState(2);
  const [minutes, setMinutes] = useState(40);
  const [busy, setBusy] = useState<{ label: string; t0: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const membership = useStore(() => getMembership(), []);
  const publishedAt = useStore(() => store.getMeta<number>(`published:${test.id}`), [test.id]);
  const [pub, setPub] = useState<{ busy: boolean; msg?: string; err?: string }>({ busy: false });
  const cls = useClassData(test.classId);

  // Follow-up: the same concept in other tests of this class (local, from confirmed marks).
  const follow = useMemo(() => {
    const m = new Map<string, { before: number; after: number; otherTitle: string; otherIsEarlier: boolean }>();
    if (!cls) return m;
    const per = cls.tests.map((t) => ({
      testId: t.id,
      date: t.date,
      stats: t.id === test.id ? stats : aggregateConcepts(t.scheme, toConfirmed(cls.sheets.filter((s) => s.testId === t.id))),
    }));
    for (const f of followups(per)) {
      if (f.afterTestId !== test.id && f.beforeTestId !== test.id) continue;
      const otherId = f.afterTestId === test.id ? f.beforeTestId : f.afterTestId;
      const other = cls.tests.find((t) => t.id === otherId);
      m.set(f.conceptKey, { before: f.before, after: f.after, otherTitle: other?.title ?? otherId, otherIsEarlier: f.afterTestId === test.id });
    }
    return m;
  }, [cls, stats, test.id]);

  const conceptInfo = useMemo(() => {
    const m = new Map<string, { name: string; qNos: Set<string>; mixups: Map<string, string>; mcq: boolean }>();
    for (const q of test.scheme as SchemeQuestion[]) {
      const mcq = q.maxMarks === 1 && q.points.length === 1 && /^[A-D]\b/.test(q.answerKey ?? '');
      for (const p of q.points) {
        const e = m.get(p.conceptKey) ?? { name: p.conceptName, qNos: new Set(), mixups: new Map(), mcq: true };
        e.qNos.add(q.qNo);
        e.mcq = e.mcq && mcq;
        p.mixups.forEach((x) => e.mixups.set(x.id, x.description));
        m.set(p.conceptKey, e);
      }
    }
    return m;
  }, [test.scheme]);

  if (!confirmed.length)
    return (
      <div className="card empty">
        <p>Insights appear once sheets are confirmed.</p>
      </div>
    );

  const max = test.scheme.reduce((a, q) => a + q.maxMarks, 0);
  const avg = confirmed.reduce((a, s) => a + s.points.reduce((b, p) => b + p.marks, 0), 0) / confirmed.length;
  const visible = ranked.filter((k) => !stats[k].suppressed);
  const weak = visible.filter((k) => (lostShare(stats[k]) ?? 0) >= 0.4);
  const hidden = ranked.length - visible.length;

  const chosen = picked ?? new Set(weak.slice(0, 4));

  async function createPlan(keys: string[], nPeriods: number, label: string) {
    setError(null);
    setBusy({ label, t0: Date.now() });
    try {
      const concepts = lessonConcepts(test.scheme, stats, keys);
      if (!concepts.length) throw new Error('Pick at least one concept.');
      const ctx = await sensitiveContextFor(test.id);
      const r = await draftLessonPlan(
        { grade: test.grade || 'school', subject: test.subject, chapter: test.chapter, periods: nPeriods, minutesPerPeriod: minutes, concepts },
        ctx,
      );
      const id = newId('plan');
      await store.savePlan({ id, testId: test.id, createdAt: Date.now(), plan: r.data, payload: r.payload, latencyMs: r.latencyMs, subject: test.subject, grade: test.grade, minutesPerPeriod: minutes });
      go(`/test/${test.id}/plan/${id}`);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e).slice(0, 240));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="stack">
      <div className="grid-4">
        <div className="stat tint-blue">
          <div className="num">{confirmed.length}</div>
          <div className="lbl">sheets confirmed</div>
        </div>
        <div className="stat tint-green">
          <div className="num">
            {avg.toFixed(1)}
            <span className="muted" style={{ fontSize: '1rem' }}>/{max}</span>
          </div>
          <div className="lbl">class average</div>
        </div>
        <div className="stat tint-red">
          <div className="num">{weak.length}</div>
          <div className="lbl">concepts where 40%+ lost marks</div>
        </div>
        <div className="stat tint-lilac">
          <div className="num">{hidden}</div>
          <div className="lbl">groups hidden (under 5 students)</div>
        </div>
      </div>

      <div className="card pad-lg tint-blue">
        <div className="card-head">
          <div>
            <h3>Create a reteaching lesson plan</h3>
            <p className="small muted">
              A period-wise plan with objectives, outcomes (Bloom levels), the 5E teaching process, assessment, resources and 21st century skills.
              Drafted in the cloud from concept names and class-level percentages only.
            </p>
          </div>
        </div>
        <div className="row" style={{ gap: 8, marginBottom: 12 }}>
          {visible
            .filter((k) => (lostShare(stats[k]) ?? 0) >= 0.25)
            .map((k) => {
              const on = chosen.has(k);
              return (
                <button
                  key={k}
                  className={`sm ${on ? '' : 'ghost'}`}
                  onClick={() => {
                    const n = new Set(chosen);
                    if (on) n.delete(k);
                    else n.add(k);
                    setPicked(n);
                  }}
                >
                  {on ? '✓ ' : ''}
                  {conceptInfo.get(k)!.name} · {pct(lostShare(stats[k]) ?? 0)}
                </button>
              );
            })}
        </div>
        <div className="row">
          <label className="field" style={{ flexDirection: 'row', alignItems: 'center' }}>
            Periods
            <select style={{ width: 70 }} value={periods} onChange={(e) => setPeriods(Number(e.target.value))}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label className="field" style={{ flexDirection: 'row', alignItems: 'center' }}>
            Minutes each
            <select style={{ width: 80 }} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {[30, 35, 40, 45, 60].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <button className="primary" disabled={!!busy || chosen.size === 0} onClick={() => createPlan([...chosen], periods, 'lesson plan')}>
            {busy ? (
              <>
                <span className="spinner" /> Drafting {busy.label} in the cloud…
              </>
            ) : (
              'Create lesson plan'
            )}
          </button>
        </div>
        {error && <p className="error small" style={{ marginTop: 8 }}>{error}</p>}
        {plans.length > 0 && (
          <div className="stack-sm" style={{ marginTop: 14 }}>
            <p className="fb-label">Saved lesson plans</p>
            {plans.map((p) => (
              <a key={p.id} href={`#/test/${test.id}/plan/${p.id}`} className="card flat row between" style={{ padding: '10px 14px', textDecoration: 'none', color: 'inherit' }}>
                <span>
                  <b>{p.plan.title}</b> <span className="muted small">· {p.plan.periods.length} period{p.plan.periods.length === 1 ? '' : 's'}</span>
                </span>
                <span className="tiny muted">{new Date(p.createdAt).toLocaleString()}</span>
              </a>
            ))}
          </div>
        )}
      </div>

      <div className="card pad-lg">
        <div className="card-head">
          <div>
            <h3>What the class didn’t understand</h3>
            <p className="small muted">Share of students who lost marks on each concept, with the most common mix-ups. Computed on this laptop.</p>
          </div>
        </div>
        <div className="stack-sm">
          {visible.map((k) => {
            const s = stats[k];
            const info = conceptInfo.get(k)!;
            const share = lostShare(s) ?? 0;
            const topMix = Object.entries(s.mixups)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 2);
            return (
              <div key={k} className="card flat" style={{ padding: '14px 16px' }}>
                <div className="row between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0 }} className="grow">
                    <div className="row">
                      <h4>{info.name}</h4>
                      <span className="tiny muted">Q{[...info.qNos].join(', Q')}</span>
                    </div>
                    <div className="row" style={{ marginTop: 8, flexWrap: 'nowrap' }}>
                      <div className={`bar ${share >= 0.4 ? 'red' : ''}`} style={{ flex: 1, maxWidth: 360 }}>
                        <span style={{ width: pct(share) }} />
                      </div>
                      <span className="small" style={{ fontWeight: 700, color: share >= 0.4 ? 'var(--red)' : 'var(--ink)' }}>
                        {pct(share)} lost marks
                      </span>
                      <span className="tiny muted">of {s.n}</span>
                    </div>
                    <div className="row" style={{ marginTop: 8, gap: 6 }}>
                      {s.missing > 0 && <span className="badge badge-muted plain">{s.missing} missed it</span>}
                      {s.partial > 0 && <span className="badge badge-warn plain">{s.partial} partly</span>}
                      {s.mixup > 0 && <span className="badge badge-red plain">{s.mixup} mixed up</span>}
                      {s.calcSlip > 0 && <span className="badge badge-red plain">{s.calcSlip} calculation slips</span>}
                    </div>
                    {follow.get(k) && (() => {
                      const f = follow.get(k)!;
                      const d = Math.round((f.after - f.before) * 100);
                      return (
                        <p className="small" style={{ marginTop: 8 }}>
                          Follow-up: <b>{pct(f.before)}</b> lost marks in {f.otherIsEarlier ? f.otherTitle : 'this test'} → <b>{pct(f.after)}</b> in {f.otherIsEarlier ? 'this test' : f.otherTitle}{' '}
                          <span className={`chip ${d <= 0 ? 'green' : 'red'}`}>{d <= 0 ? '▼' : '▲'} {Math.abs(d)} points</span>
                        </p>
                      );
                    })()}
                    {topMix.length > 0 && (
                      <p className="small" style={{ marginTop: 8 }}>
                        Most common mix-up: <b>{info.mixups.get(topMix[0][0])}</b> ({topMix[0][1]} students)
                      </p>
                    )}
                  </div>
                  {share >= 0.25 && (
                    <button className="ghost sm" disabled={!!busy} onClick={() => createPlan([k], 1, `a reteach period for ${info.name}`)}>
                      Draft reteach
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {hidden > 0 && <p className="tiny muted">{hidden} concept groups had fewer than 5 students with readable answers and are hidden.</p>}
        </div>
      </div>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>Share with your school</h3>
            <p className="small muted">
              Publishes only concept names and per-concept counts from groups of 5 or more students, so your head of department can compare sections. Never names, answers, photos or individual marks.
            </p>
          </div>
          {membership ? (
            <button
              className="primary"
              disabled={pub.busy}
              onClick={async () => {
                setPub({ busy: true });
                try {
                  await publishTest(membership, test, stats, await sensitiveContextFor(test.id));
                  setPub({ busy: false, msg: `Published to ${membership.schoolName}.` });
                } catch (e) {
                  setPub({ busy: false, err: String(e instanceof Error ? e.message : e).slice(0, 240) });
                }
              }}
            >
              {pub.busy ? <><span className="spinner" /> Publishing…</> : publishedAt ? 'Publish again' : 'Publish to school'}
            </button>
          ) : (
            <a className="btn ghost" href="#/school">Join your school first →</a>
          )}
        </div>
        {publishedAt && <p className="tiny muted">Last published {new Date(publishedAt).toLocaleString()}{membership ? ` to ${membership.schoolName}` : ''}.</p>}
        {pub.msg && <p className="small" style={{ color: 'var(--green)' }}>{pub.msg} <a href="#/school">Open school view →</a></p>}
        {pub.err && <p className="small error">{pub.err}</p>}
        <details>
          <summary className="small muted" style={{ cursor: 'pointer' }}>Exactly what is published</summary>
          <pre className="transcript tiny" style={{ marginTop: 8, maxHeight: 260, overflow: 'auto' }}>
            {JSON.stringify(Object.fromEntries(Object.entries(publishedPayload(test, stats).stats).slice(0, 4)), null, 2)}
            {`
…one record like this per concept, plus the public answer key and concept names.`}
          </pre>
        </details>
      </div>
    </div>
  );
}
