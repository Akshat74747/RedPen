import { useMemo, useState } from 'react';
import { draftDetails, draftFigure } from '../../ai/detail';
import { isMcqQuestion as isMcq } from '../../core/detail';
import { SKILLS } from '../../core/skills';
import { MARKING_STYLES } from '../../core/leniency';
import { svgDataUrl } from '../../core/svg';
import { conceptKey, type SchemePoint, type SchemeQuestion, type Skill } from '../../core/types';
import { store, type TestRecord } from '../../data/localStore';
import { go } from '../shared/hooks';
import { HybridBadge } from '../shared/HybridBadge';

function splitList(s: string) {
  return s
    .split(/[;\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** The question paper with the open question highlighted (public material). */
function PaperPane({ paper, active }: { paper: string; active: string | null }) {
  const blocks = useMemo(() => {
    const out: { qNo?: string; text: string }[] = [];
    for (const line of paper.split(/\r?\n/)) {
      const m = /^\s*(?:Q\.?\s*)?(\d{1,2})[.)]\s+/.exec(line);
      if (m) out.push({ qNo: m[1], text: line });
      else if (out.length && line.trim()) out[out.length - 1].text += `\n${line}`;
      else out.push({ text: line });
    }
    return out;
  }, [paper]);
  return (
    <div className="card paper-pane">
      <p className="eyebrow" style={{ fontFamily: 'var(--font)', marginBottom: 8 }}>Question paper</p>
      {blocks.map((b, i) => (
        <div
          key={i}
          className={`pq ${b.qNo && b.qNo === active ? 'on' : ''}`}
          ref={(el) => {
            if (el && b.qNo && b.qNo === active) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }}
        >
          {b.text}
        </div>
      ))}
    </div>
  );
}

function MarksDistribution({ q }: { q: SchemeQuestion }) {
  return (
    <div>
      <div className="row between" style={{ marginBottom: 6 }}>
        <span className="fb-label" style={{ margin: 0 }}>Marks distribution</span>
        <span className="tiny muted">{q.maxMarks} marks total</span>
      </div>
      <div className="dist">
        {q.points.map((p) => (
          <div key={p.id} style={{ flex: p.marks || 0.5 }} title={p.text}>
            {p.marks}
          </div>
        ))}
      </div>
      <div className="dist-labels">
        {q.points.map((p) => (
          <div key={p.id} style={{ flex: p.marks || 0.5 }} title={p.text}>
            {p.conceptName}
          </div>
        ))}
      </div>
      <ol className="sol-steps" style={{ marginTop: 10 }}>
        {q.points.map((p) => (
          <li key={p.id} className="small">
            {p.text} <span className="chip blue">{p.marks} m</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function DetailView({
  q,
  test,
  busy,
  onIllustrate,
}: {
  q: SchemeQuestion;
  test: TestRecord;
  busy: boolean;
  onIllustrate: () => void;
}) {
  const d = q.detail;
  return (
    <div className="stack" style={{ marginTop: 14 }}>
      <div>
        <p className="fb-label">Answer key</p>
        <p style={{ fontWeight: 600 }}>{q.answerKey}</p>
      </div>
      {d ? (
        <div>
          <p className="fb-label">Solution</p>
          <ol className="sol-steps">
            {d.solution.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="small muted">No worked solution yet. Use “Write worked solutions” above.</p>
      )}
      {d?.figure ? (
        <figure className="figure" style={{ margin: 0 }}>
          <img src={svgDataUrl(d.figure.svg)} alt={d.figure.title} />
          <figcaption>
            {d.figure.title} ·{' '}
            <button className="ghost sm" style={{ padding: '1px 8px' }} disabled={busy} onClick={onIllustrate}>
              {busy ? 'Drawing…' : 'Redraw'}
            </button>
          </figcaption>
        </figure>
      ) : (
        d && (
          <div>
            <button className="ghost sm" disabled={busy} onClick={onIllustrate}>
              {busy ? (
                <>
                  <span className="spinner" /> Drawing in the cloud…
                </>
              ) : (
                '✎ Add illustration'
              )}
            </button>
          </div>
        )
      )}
      {!isMcq(q) && <MarksDistribution q={q} />}
      {d?.markingNotes && (
        <details open>
          <summary className="fb-label" style={{ cursor: 'pointer' }}>
            Marking notes
          </summary>
          <p className="small" style={{ marginTop: 4 }}>{d.markingNotes}</p>
        </details>
      )}
      {d && (
        <details open>
          <summary className="fb-label" style={{ cursor: 'pointer' }}>
            Curriculum &amp; Bloom level
          </summary>
          <div className="meta-grid" style={{ marginTop: 6 }}>
            <div>
              <div className="k">Subject</div>
              <div className="v">{test.subject}</div>
            </div>
            <div>
              <div className="k">Chapter</div>
              <div className="v">{test.chapter}</div>
            </div>
            <div>
              <div className="k">Topic</div>
              <div className="v">{d.topic}</div>
            </div>
            <div>
              <div className="k">Concepts</div>
              <div className="v">{[...new Set(q.points.map((p) => p.conceptName))].join(', ')}</div>
            </div>
            <div>
              <div className="k">Bloom level</div>
              <div className="v">
                <span className="chip green">{d.bloom}</span>
              </div>
            </div>
            <div>
              <div className="k">Skills</div>
              <div className="v">{[...new Set(q.points.map((p) => p.skill))].join(', ')}</div>
            </div>
          </div>
        </details>
      )}
      {q.points.some((p) => p.mixups.length) && (
        <div>
          <p className="fb-label">Common mistakes to watch for</p>
          <ul className="sol-steps">
            {q.points.flatMap((p) => p.mixups).map((m) => (
              <li key={m.id} className="small">
                {m.description}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function PointEditor({ test, q, locked, updQ, updP }: {
  test: TestRecord;
  q: SchemeQuestion;
  locked: boolean;
  updQ: (qNo: string, patch: Partial<SchemeQuestion>) => void;
  updP: (qNo: string, pid: string, patch: Partial<SchemePoint>) => void;
}) {
  return (
    <div className="stack" style={{ marginTop: 14 }}>
      <label className="field">
        Answer key
        <textarea rows={2} value={q.answerKey ?? ''} disabled={locked} onChange={(e) => updQ(q.qNo, { answerKey: e.target.value })} />
      </label>
      {q.detail && (
        <label className="field">
          <span>
            Worked solution <span className="hint">· one step per line</span>
          </span>
          <textarea
            rows={Math.min(8, q.detail.solution.length + 1)}
            value={q.detail.solution.join('\n')}
            disabled={locked}
            onChange={(e) => updQ(q.qNo, { detail: { ...q.detail!, solution: e.target.value.split('\n') } })}
          />
        </label>
      )}
      {q.points.map((p, i) => (
        <div key={p.id} className="card flat stack-sm" style={{ background: 'var(--surface-2)' }}>
          <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
            <span className="badge badge-muted plain" style={{ marginTop: 8 }}>Point {i + 1}</span>
            <textarea rows={2} style={{ minHeight: 0 }} value={p.text} disabled={locked} onChange={(e) => updP(q.qNo, p.id, { text: e.target.value })} />
            <input type="number" step={0.5} min={0} style={{ width: 80 }} value={p.marks} disabled={locked} onChange={(e) => updP(q.qNo, p.id, { marks: Number(e.target.value) })} />
          </div>
          <div className="grid-2">
            <label className="field">
              <span>
                Look for <span className="hint">· phrases a correct answer uses, separated by ;</span>
              </span>
              <input type="text" value={(p.lookFor ?? []).join('; ')} disabled={locked} onChange={(e) => updP(q.qNo, p.id, { lookFor: splitList(e.target.value) })} />
            </label>
            <label className="field">
              <span>
                Common mistakes <span className="hint">· separated by ;</span>
              </span>
              <input
                type="text"
                value={p.mixups.map((m) => m.description).join('; ')}
                disabled={locked}
                onChange={(e) =>
                  updP(q.qNo, p.id, {
                    mixups: splitList(e.target.value)
                      .slice(0, 3)
                      .map((d, j) => ({ id: `${p.id}m${j + 1}`, description: d })),
                  })
                }
              />
            </label>
          </div>
          <div className="row">
            <label className="field" style={{ flexDirection: 'row', alignItems: 'center' }}>
              Concept
              <input
                type="text"
                style={{ width: 240 }}
                value={p.conceptName}
                disabled={locked}
                onChange={(e) => updP(q.qNo, p.id, { conceptName: e.target.value, conceptKey: conceptKey(test.subject, test.chapter, e.target.value) })}
              />
            </label>
            <label className="field" style={{ flexDirection: 'row', alignItems: 'center' }}>
              Skill
              <select style={{ width: 140 }} value={p.skill} disabled={locked} onChange={(e) => updP(q.qNo, p.id, { skill: e.target.value as Skill })}>
                {SKILLS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
      ))}
    </div>
  );
}

export function KeyTab({ test }: { test: TestRecord }) {
  const [scheme, setScheme] = useState<SchemeQuestion[]>(test.scheme);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [active, setActive] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [edit, setEdit] = useState(false);
  const [detailBusy, setDetailBusy] = useState<{ done: number; total: number; t0: number; errors: number } | null>(null);
  const [drawing, setDrawing] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const locked = test.schemeApproved;
  const editing = edit && !locked;

  const total = scheme.reduce((a, q) => a + q.maxMarks, 0);
  const problems = scheme.filter((q) => Math.abs(q.points.reduce((a, p) => a + p.marks, 0) - q.maxMarks) > 1e-9);
  const missingDetail = scheme.filter((q) => !q.detail);

  function updQ(qNo: string, patch: Partial<SchemeQuestion>) {
    setScheme((s) => s.map((q) => (q.qNo === qNo ? { ...q, ...patch } : q)));
    setDirty(true);
  }
  function updP(qNo: string, pid: string, patch: Partial<SchemePoint>) {
    setScheme((s) => s.map((q) => (q.qNo === qNo ? { ...q, points: q.points.map((p) => (p.id === pid ? { ...p, ...patch } : p)) } : q)));
    setDirty(true);
  }
  async function persist(next: SchemeQuestion[], approve?: boolean) {
    const cur = (await store.getTest(test.id)) ?? test;
    await store.putTest({ ...cur, scheme: next, schemeApproved: approve ?? cur.schemeApproved });
  }
  async function save(approve?: boolean) {
    await persist(scheme, approve);
    setDirty(false);
    setEdit(false);
    if (approve) go(`/test/${test.id}/sheets`);
  }
  function toggle(qNo: string) {
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(qNo)) n.delete(qNo);
      else n.add(qNo);
      return n;
    });
    setActive(qNo);
  }

  async function writeSolutions() {
    const todo = scheme.filter((q) => !q.detail);
    setErr(null);
    setDetailBusy({ done: 0, total: todo.length, t0: Date.now(), errors: 0 });
    let latest = scheme;
    await draftDetails(todo, { subject: test.subject, chapter: test.chapter, syllabus: test.syllabus }, (qNo, d) => {
      if (d instanceof Error) {
        setDetailBusy((b) => b && { ...b, done: b.done + 1, errors: b.errors + 1 });
        setErr(d.message.slice(0, 200));
        return;
      }
      latest = latest.map((q) => (q.qNo === qNo ? { ...q, detail: d } : q));
      setScheme(latest);
      setDetailBusy((b) => b && { ...b, done: b.done + 1 });
    });
    await persist(latest);
    setDetailBusy((b) => b && { ...b, done: b.total });
    setTimeout(() => setDetailBusy(null), 4000);
  }

  async function illustrate(q: SchemeQuestion) {
    setDrawing((s) => new Set(s).add(q.qNo));
    setErr(null);
    try {
      const f = await draftFigure(q, { subject: test.subject, chapter: test.chapter });
      const next = scheme.map((x) => (x.qNo === q.qNo && x.detail ? { ...x, detail: { ...x.detail, figure: f } } : x));
      setScheme(next);
      await persist(next);
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e).slice(0, 200));
    } finally {
      setDrawing((s) => {
        const n = new Set(s);
        n.delete(q.qNo);
        return n;
      });
    }
  }

  const mcqs = scheme.filter(isMcq);
  const written = scheme.filter((q) => !isMcq(q));

  return (
    <div className="stack">
      <div className="card row between">
        <div className="row">
          <HybridBadge where="cloud" cloudLabel="question paper only" latencyMs={test.schemeDraftSeconds ? test.schemeDraftSeconds * 1000 : undefined} />
          <span className="small muted">
            Drafted from the question paper{test.teacherKey ? ' and your key' : ''}. {scheme.length} questions · {total} marks ·{' '}
            {scheme.reduce((a, q) => a + q.points.length, 0)} marking points · {scheme.length - missingDetail.length} worked solutions ·{' '}
            {scheme.filter((q) => q.detail?.figure).length} illustrations.
          </span>
        </div>
        <div className="row">
          {missingDetail.length > 0 && (
            <button className="ghost sm" onClick={writeSolutions} disabled={!!detailBusy}>
              {detailBusy ? (
                <>
                  <span className="spinner" /> Writing {detailBusy.done}/{detailBusy.total}…
                </>
              ) : (
                `Write worked solutions (${missingDetail.length})`
              )}
            </button>
          )}
          {locked ? (
            <button className="ghost sm" onClick={() => store.putTest({ ...test, scheme, schemeApproved: false })}>
              Edit key
            </button>
          ) : (
            <>
              <label className="toggle">
                <input type="checkbox" checked={edit} onChange={(e) => setEdit(e.target.checked)} />
                Edit
              </label>
              {dirty && (
                <button className="ghost sm" onClick={() => save()}>
                  Save changes
                </button>
              )}
              <button className="primary" onClick={() => save(true)} disabled={problems.length > 0}>
                Approve answer key
              </button>
            </>
          )}
        </div>
      </div>
      <div className="card row between">
        <div>
          <h4>Marking style</h4>
          <p className="tiny muted" style={{ marginTop: 2 }}>
            {MARKING_STYLES.find((m) => m.v === (test.markingStyle ?? 'strict'))!.hint} Applies to sheets read after you change it. Wrong ideas (mix-ups) are never credited, and you always decide the final marks.
          </p>
        </div>
        <div className="row" style={{ gap: 4 }}>
          {MARKING_STYLES.map((m) => (
            <button
              key={m.v}
              className={`sm ${(test.markingStyle ?? 'strict') === m.v ? '' : 'ghost'}`}
              onClick={async () => {
                const cur = (await store.getTest(test.id)) ?? test;
                await store.putTest({ ...cur, markingStyle: m.v });
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {locked && <div className="approved-bar">✓ This answer key is approved and will be used in marking.</div>}
      {detailBusy && detailBusy.done === detailBusy.total && (
        <div className="banner" style={{ background: 'var(--green-tint)' }}>
          Wrote {detailBusy.total - detailBusy.errors} worked solutions in {((Date.now() - detailBusy.t0) / 1000).toFixed(1)} s (cloud, question paper only).
        </div>
      )}
      {err && <p className="error small">{err}</p>}
      {problems.length > 0 && <div className="banner">Marks do not add up for Q{problems.map((q) => q.qNo).join(', Q')}. Fix the point marks before approving.</div>}

      <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 1.5fr) minmax(0, 0.8fr)', alignItems: 'start' }}>
        <div className="stack">
          {mcqs.length > 0 && (
            <div className="card">
              <div className="card-head">
                <h3>Multiple choice</h3>
                <span className="small muted">{mcqs.length} questions · {editing ? 'tap a letter to change the key' : 'tap a question for its solution'}</span>
              </div>
              <div className="grid-4" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10 }}>
                {mcqs.map((q) => {
                  const letter = /^\s*([A-D])/.exec(q.answerKey ?? '')?.[1];
                  return (
                    <div
                      key={q.qNo}
                      className={`card flat ${open.has(q.qNo) ? 'tint-blue' : ''}`}
                      style={{ padding: '10px 12px', cursor: 'pointer' }}
                      title={q.question}
                      onClick={() => toggle(q.qNo)}
                    >
                      <div className="row between">
                        <span className="small muted">Q{q.qNo}</span>
                        {editing ? (
                          <span className="row" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
                            {['A', 'B', 'C', 'D'].map((l) => (
                              <button key={l} className={`sm ${l === letter ? '' : 'ghost'}`} style={{ padding: '2px 8px', fontSize: '0.78rem' }} onClick={() => updQ(q.qNo, { answerKey: l })}>
                                {l}
                              </button>
                            ))}
                          </span>
                        ) : (
                          <span className="pen" style={{ fontSize: '1.01rem' }}>{letter}</span>
                        )}
                      </div>
                      <p className="tiny muted" style={{ marginTop: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {q.answerKey?.replace(/^[A-D][.)]?\s*/, '') || q.question}
                      </p>
                    </div>
                  );
                })}
              </div>
              {mcqs
                .filter((q) => open.has(q.qNo))
                .map((q) => (
                  <div key={q.qNo} className="card flat" style={{ marginTop: 12 }}>
                    <div className="row between">
                      <p style={{ fontWeight: 600 }}>
                        <span className="pen" style={{ fontSize: '0.94rem', marginRight: 8 }}>Q{q.qNo}</span>
                        {q.question}
                      </p>
                      <button className="ghost sm" onClick={() => toggle(q.qNo)}>
                        ✕
                      </button>
                    </div>
                    <DetailView q={q} test={test} busy={drawing.has(q.qNo)} onIllustrate={() => illustrate(q)} />
                  </div>
                ))}
            </div>
          )}

          <div className="row between">
            <h3>Written questions</h3>
            <div className="row" style={{ gap: 6 }}>
              <button className="ghost sm" onClick={() => setOpen(new Set(written.map((q) => q.qNo)))}>
                Expand all
              </button>
              <button className="ghost sm" onClick={() => setOpen(new Set())}>
                Collapse all
              </button>
            </div>
          </div>
          <div className="stack-sm">
            {written.map((q) => {
              const isOpen = open.has(q.qNo);
              const sum = q.points.reduce((a, p) => a + p.marks, 0);
              return (
                <div key={q.qNo} className="card" style={active === q.qNo ? { boxShadow: '0 0 0 2px var(--blue-line), var(--shadow-card)' } : undefined}>
                  <div className="row between" style={{ cursor: 'pointer', flexWrap: 'nowrap' }} onClick={() => toggle(q.qNo)}>
                    <div className="row grow" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                      <span className="pen" style={{ fontSize: '1.09rem', minWidth: 44 }}>Q{q.qNo}</span>
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontWeight: 600 }}>{q.question}</p>
                        <p className="small muted" style={{ marginTop: 2 }}>
                          {q.points.length} points · {[...new Set(q.points.map((p) => p.conceptName))].join(', ')}
                        </p>
                      </div>
                    </div>
                    <div className="row" style={{ flexWrap: 'nowrap' }}>
                      {q.detail?.figure && <span className="chip blue">figure</span>}
                      {q.detail && <span className="chip green">{q.detail.bloom}</span>}
                      <span className={`badge ${Math.abs(sum - q.maxMarks) > 1e-9 ? 'badge-red' : 'badge-muted'} plain`}>
                        {sum}/{q.maxMarks} marks
                      </span>
                      <span className="muted">{isOpen ? '▴' : '▾'}</span>
                    </div>
                  </div>
                  {isOpen &&
                    (editing ? (
                      <PointEditor test={test} q={q} locked={locked} updQ={updQ} updP={updP} />
                    ) : (
                      <DetailView q={q} test={test} busy={drawing.has(q.qNo)} onIllustrate={() => illustrate(q)} />
                    ))}
                </div>
              );
            })}
          </div>
        </div>
        <PaperPane paper={test.questionPaper} active={active} />
      </div>
    </div>
  );
}
