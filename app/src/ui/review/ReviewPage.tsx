import { useEffect, useMemo, useState } from 'react';
import { computeTotals, suggestedMarks } from '../../core/marks';
import type { FinalResult, PointResult, SchemeQuestion } from '../../core/types';
import { sheetId, store, type QuestionWork, type SheetRecord, type TestRecord } from '../../data/localStore';
import { go, useStore } from '../shared/hooks';
import { HybridBadge } from '../shared/HybridBadge';
import { declutter, estimatePins, type Pin } from '../../core/sheetMarks';
import { lostPoints, writeSheetFeedback } from '../../marking/feedback';
import { PrintPortal, printRegion } from '../shared/print';
import { SheetPage, type SheetMark } from './MarkedSheet';

const RESULTS: { v: FinalResult; label: string; cls: string }[] = [
  { v: 'got', label: 'Got it', cls: 'badge-device' },
  { v: 'partial', label: 'Partly', cls: 'badge-warn' },
  { v: 'missing', label: 'Missing', cls: 'badge-muted' },
  { v: 'mixup', label: 'Mix-up', cls: 'badge-red' },
  { v: 'calc_slip', label: 'Calc slip', cls: 'badge-red' },
  { v: 'unreadable', label: 'Unreadable', cls: 'badge-lilac' },
  { v: 'needs_review', label: 'Check this', cls: 'badge-red' },
];
const meta = (v: FinalResult) => RESULTS.find((r) => r.v === v) ?? RESULTS[2];
const isMcq = (q: SchemeQuestion) => q.maxMarks === 1 && q.points.length === 1 && /^[A-D]\b/.test(q.answerKey ?? '');
const COLORS = ['#fff2a8', '#d7ecff', '#e3f7dd', '#f3e6ff'];

function Highlighted({ text: raw, quotes }: { text: string; quotes: { q: string; color: string }[] }) {
  // Sheets break sentences across lines; show the answer as flowing text and match quotes across breaks.
  const text = raw.replace(/\s*\n\s*/g, ' ');
  const parts = useMemo(() => {
    const spans: { start: number; end: number; color: string }[] = [];
    for (const { q, color } of quotes) {
      const words = q.trim().split(/\s+/).filter(Boolean);
      if (!words.length || q.trim().length < 2) continue;
      const re = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'i');
      const m = re.exec(text);
      if (!m) continue;
      const i = m.index;
      const end = i + m[0].length;
      if (!spans.some((s) => i < s.end && end > s.start)) spans.push({ start: i, end, color });
    }
    spans.sort((a, b) => a.start - b.start);
    const out: { t: string; color?: string }[] = [];
    let pos = 0;
    for (const s of spans) {
      if (s.start > pos) out.push({ t: text.slice(pos, s.start) });
      out.push({ t: text.slice(s.start, s.end), color: s.color });
      pos = s.end;
    }
    out.push({ t: text.slice(pos) });
    return out;
  }, [text, quotes]);
  return (
    <p className="transcript" style={{ fontSize: '0.92rem', lineHeight: 1.6 }}>
      {parts.map((p, i) =>
        p.color ? (
          <mark key={i} className="ev" style={{ background: p.color }}>
            {p.t}
          </mark>
        ) : (
          <span key={i}>{p.t}</span>
        ),
      )}
    </p>
  );
}

function PageViewer({
  pages,
  marks,
  selected,
  onSelect,
  onMove,
}: {
  pages: Blob[];
  marks: SheetMark[];
  selected?: string;
  onSelect: (key: string) => void;
  onMove: (key: string, pin: Pin) => void;
}) {
  const [i, setI] = useState(0);
  const [ink, setInk] = useState(true);
  useEffect(() => {
    const m = marks.find((x) => x.key === selected);
    if (m && m.pin.page !== i) setI(m.pin.page);
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="card" style={{ padding: 12, position: 'sticky', top: 16 }}>
      <div className="row between" style={{ marginBottom: 8 }}>
        <button className={`ink-toggle ${ink ? '' : 'off'}`} onClick={() => setInk(!ink)}>
          <span className="dot" /> {ink ? 'Red pen marks on' : 'Red pen marks off'}
        </button>
        <div className="row" style={{ gap: 4 }}>
          <span className="small muted" style={{ marginRight: 4 }}>
            Page {i + 1} of {pages.length}
          </span>
          {pages.map((_, k) => (
            <button key={k} className={`sm ${k === i ? '' : 'ghost'}`} style={{ padding: '3px 10px' }} onClick={() => setI(k)}>
              {k + 1}
            </button>
          ))}
        </div>
      </div>
      {pages[i] && <SheetPage blob={pages[i]} marks={marks.filter((m) => m.pin.page === i)} ink={ink} selected={selected} onSelect={onSelect} onMove={onMove} />}
      <p className="tiny muted" style={{ marginTop: 8 }}>
        Marks are placed beside each answer; drag one to move it. This photo stays on this laptop. The AI only saw a copy with the name area blacked out.
      </p>
    </div>
  );
}

const KIND: Record<string, string> = {
  mixup: 'Concept error',
  missing: 'Missing point',
  partial: 'Incomplete answer',
  calc_slip: 'Calculation slip',
  unreadable: 'Could not read',
  needs_review: 'Check this',
  got: 'Marks adjusted',
};

function FeedbackCards({ q, w }: { q: SchemeQuestion; w: QuestionWork }) {
  const lost = lostPoints(q, w);
  const fb = w.feedback;
  if (!lost.length) return null;
  return (
    <div className="stack-sm">
      <div className="row between">
        <span className="fb-label" style={{ margin: 0 }}>Feedback</span>
        {fb?.where && <HybridBadge where={fb.where} latencyMs={fb.latencyMs} cloudLabel="masked answer (your OK)" />}
      </div>
      {lost.map((l) => {
        const n = fb?.notes.find((x) => x.pointId === l.pointId);
        const major = l.lost >= 1 || l.result === 'mixup';
        return (
          <div key={l.pointId} className={`fb-card ${major ? '' : 'minor'}`}>
            <h5>
              <span style={{ color: major ? 'var(--red)' : 'var(--amber)' }}>●</span> {KIND[l.result] ?? 'Lost marks'}
              <span className="muted tiny" style={{ fontWeight: 500 }}>· {l.text}</span>
            </h5>
            {n ? (
              <>
                {n.studentWrote && (
                  <>
                    <p className="fb-label">Student wrote</p>
                    <p className="fb-quote">{n.studentWrote}</p>
                  </>
                )}
                <p className="fb-label">Correction</p>
                <p className="small">{n.correction}</p>
                {n.why && (
                  <>
                    <p className="fb-label">Why this matters</p>
                    <p className="small">{n.why}</p>
                  </>
                )}
              </>
            ) : (
              <>
                {l.mistake && <p className="small" style={{ color: 'var(--red)' }}>Mix-up: {l.mistake}</p>}
                <p className="fb-label">Expected</p>
                <p className="small">{l.text}</p>
              </>
            )}
            <div className="row" style={{ marginTop: 8, gap: 6 }}>
              <span className={`chip ${major ? 'red' : 'amber'}`}>{major ? 'Major' : 'Minor'}</span>
              <span className="chip">Impact: −{l.lost} mark{l.lost === 1 ? '' : 's'}</span>
            </div>
          </div>
        );
      })}
      {fb?.overall && (
        <p className="small" style={{ background: 'var(--blue-tint)', borderRadius: 8, padding: '8px 12px' }}>
          <b>Overall:</b> {fb.overall}
        </p>
      )}
    </div>
  );
}

function PointRow({
  q,
  pr,
  marks,
  color,
  locked,
  onResult,
  onMarks,
}: {
  q: SchemeQuestion;
  pr: PointResult;
  marks: number;
  color: string;
  locked: boolean;
  onResult: (v: FinalResult) => void;
  onMarks: (m: number) => void;
}) {
  const pt = q.points.find((p) => p.id === pr.pointId)!;
  const m = meta(pr.result);
  const mix = pr.mixupId ? pt.mixups.find((x) => x.id === pr.mixupId) : undefined;
  return (
    <div className="card flat" style={{ padding: '12px 14px', background: pr.result === 'needs_review' ? 'var(--red-tint)' : 'var(--surface)' }}>
      <div className="row between" style={{ alignItems: 'flex-start', flexWrap: 'nowrap', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <p className="small" style={{ fontWeight: 600 }}>
            <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: color, marginRight: 6, boxShadow: '0 0 0 1px var(--line)' }} />
            {pt.text}
          </p>
          {mix && <p className="tiny" style={{ color: 'var(--red)', marginTop: 4 }}>Mix-up: {mix.description}</p>}
          {pr.reason && <p className="tiny muted" style={{ marginTop: 4 }}>{pr.decidedBy === 'code' ? 'Checked by code: ' : ''}{pr.reason}</p>}
          {pr.result === 'needs_review' && pr.evidence && <p className="tiny muted" style={{ marginTop: 4 }}>AI quoted: “{pr.evidence}” (not found in the answer)</p>}
        </div>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <select
            value={pr.result}
            disabled={locked}
            onChange={(e) => onResult(e.target.value as FinalResult)}
            className={`badge ${m.cls}`}
            style={{ width: 'auto', padding: '4px 10px', border: 0, fontWeight: 650 }}
          >
            {RESULTS.map((r) => (
              <option key={r.v} value={r.v}>
                {r.label}
              </option>
            ))}
          </select>
          <div className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
            <button className="ghost sm" style={{ padding: '2px 9px' }} disabled={locked || marks <= 0} onClick={() => onMarks(Math.max(0, marks - 0.5))}>
              −
            </button>
            <span className="pen" style={{ fontSize: '1.05rem', minWidth: 56, textAlign: 'center' }}>
              {marks}/{pt.marks}
            </span>
            <button className="ghost sm" style={{ padding: '2px 9px' }} disabled={locked || marks >= pt.marks} onClick={() => onMarks(Math.min(pt.marks, marks + 0.5))}>
              +
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReviewPage({ testId, studentId }: { testId: string; studentId: string }) {
  const test = useStore(() => store.getTest(testId), [testId]) as TestRecord | undefined;
  const sheet = useStore(() => store.getSheet(sheetId(testId, studentId)), [testId, studentId]) as SheetRecord | undefined;
  const cls = useStore(() => (test ? store.getClass(test.classId) : Promise.resolve(undefined)), [test?.classId]);
  const allSheets = useStore(() => store.sheetsForTest(testId), [testId]) ?? [];
  const [questions, setQuestions] = useState<QuestionWork[] | null>(null);
  const [reviewFirst, setReviewFirst] = useState(true);
  const [selected, setSelected] = useState<string | undefined>();
  const [fbBusy, setFbBusy] = useState<{ done: number; total: number } | null>(null);
  const [fbMsg, setFbMsg] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (sheet?.questions) setQuestions(sheet.questions);
  }, [sheet?.id, sheet?.status, sheet?.feedbackAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const autoPins = useMemo(
    () => (test && sheet?.transcript ? declutter(estimatePins(sheet.transcript, test.scheme.map((q) => q.qNo))) : {}),
    [test, sheet?.transcript],
  );

  useEffect(() => {
    if (!printing) return;
    const t = setTimeout(() => void printRegion(`Marked sheet`).finally(() => setPrinting(false)), 300);
    return () => clearTimeout(t);
  }, [printing]);

  if (!test || !sheet || !questions) return <p className="muted">Loading…</p>;

  const marks: SheetMark[] = [];
  for (const q of test.scheme) {
    const w = questions.find((x) => x.qNo === q.qNo);
    const pin = sheet.pins?.[q.qNo] ?? autoPins[q.qNo];
    if (!w || !pin) continue;
    const got = Math.min(q.maxMarks, Object.values(w.marks).reduce((a, b) => a + b, 0));
    marks.push({ key: q.qNo, label: `Q${q.qNo}`, got, max: q.maxMarks, hasNote: !isMcq(q) && got < q.maxMarks, pin });
  }
  const sheetTotal = computeTotals(
    test.scheme,
    questions.flatMap((q) => Object.entries(q.marks).map(([pointId, m]) => ({ pointId, marks: m, result: 'got' as const }))),
  );
  marks.push({ key: 'total', label: 'Total', got: sheetTotal.total, max: sheetTotal.max, hasNote: false, pin: sheet.pins?.total ?? { page: 0, x: 0.9, y: 0.055 } });

  function movePin(key: string, pin: Pin) {
    void store.patchSheet(sheet!.id, { pins: { ...(sheet!.pins ?? {}), [key]: pin } });
  }
  function selectMark(key: string) {
    setSelected(key);
    document.getElementById(`q-card-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function feedback() {
    setFbMsg(null);
    setFbBusy({ done: 0, total: 1 });
    try {
      const r = await writeSheetFeedback(test!.scheme, { ...sheet!, questions: questions! }, (done, total) => setFbBusy({ done, total }));
      if (r.needsConsent) setFbMsg('Gemini Nano is not available on this laptop, and this sheet was not approved for the cloud. Feedback was not written.');
    } catch (e) {
      setFbMsg(String(e).slice(0, 200));
    } finally {
      setFbBusy(null);
    }
  }
  const student = cls?.students.find((s) => s.id === studentId);
  const locked = sheet.status === 'confirmed';

  const confirmedPoints = questions.flatMap((q) => Object.entries(q.marks).map(([pointId, marks]) => ({ pointId, marks, result: 'got' as const })));
  const totals = computeTotals(test.scheme, confirmedPoints);
  const flagged = questions.filter((q) => q.results.some((r) => r.result === 'needs_review' || r.result === 'unreadable'));

  function update(qNo: string, fn: (q: QuestionWork) => QuestionWork) {
    setQuestions((qs) => {
      const next = qs!.map((q) => (q.qNo === qNo ? fn(q) : q));
      void store.patchSheet(sheet!.id, { questions: next });
      return next;
    });
  }
  function setResult(qNo: string, pid: string, v: FinalResult) {
    const pt = test!.scheme.find((s) => s.qNo === qNo)!.points.find((p) => p.id === pid)!;
    update(qNo, (q) => ({
      ...q,
      results: q.results.map((r) => (r.pointId === pid ? { ...r, result: v, decidedBy: 'teacher', reason: undefined } : r)),
      marks: { ...q.marks, [pid]: suggestedMarks(v, pt.marks) },
    }));
  }
  function setMarks(qNo: string, pid: string, m: number) {
    update(qNo, (q) => ({ ...q, marks: { ...q.marks, [pid]: m } }));
  }

  const ordered = test.scheme.filter((s) => !isMcq(s));
  const mcqs = test.scheme.filter(isMcq);
  const list = reviewFirst
    ? [...ordered].sort((a, b) => Number(flagged.some((f) => f.qNo === b.qNo)) - Number(flagged.some((f) => f.qNo === a.qNo)))
    : ordered;

  const reviewable = allSheets.filter((s) => !s.seeded && ['ready', 'confirmed'].includes(s.status));
  const idx = reviewable.findIndex((s) => s.studentId === studentId);
  const next = reviewable.slice(idx + 1).find((s) => s.status === 'ready') ?? reviewable[idx + 1];

  async function confirm() {
    await store.patchSheet(sheet!.id, { questions: questions!, status: 'confirmed', confirmedAt: Date.now() });
    if (next) go(`/test/${testId}/review/${next.studentId}`);
    else go(`/test/${testId}/sheets`);
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <a href={`#/test/${testId}/sheets`}>{test.title}</a> · Review
          </p>
          <h1 style={{ marginTop: 6 }}>
            {student ? <a href={`#/student/${test.classId}/${student.id}`} style={{ color: 'inherit' }} title="Open student profile">{student.name}</a> : 'Student'} <span className="muted" style={{ fontSize: '1rem', fontWeight: 500 }}>· Roll {student?.rollNo}</span>
          </h1>
          <div className="row" style={{ marginTop: 10 }}>
            {sheet.readWhere && (
              <HybridBadge where={sheet.readWhere} latencyMs={sheet.readSeconds ? sheet.readSeconds * 1000 : undefined} cloudLabel="masked answer (your OK)" />
            )}
            {flagged.length > 0 && !locked && <span className="badge badge-red">{flagged.length} to check</span>}
            {locked && <span className="badge badge-device">Confirmed</span>}
            {sheet.feedbackAt && <span className="badge badge-lilac plain">Feedback written</span>}
          </div>
          {fbMsg && <p className="small error" style={{ marginTop: 8 }}>{fbMsg}</p>}
        </div>
        <div className="row">
          <button className="ghost" onClick={feedback} disabled={!!fbBusy} title="Written by Gemini Nano on this laptop">
            {fbBusy ? (
              <>
                <span className="spinner" /> Writing feedback {fbBusy.done}/{fbBusy.total}…
              </>
            ) : sheet.feedbackAt ? (
              'Rewrite feedback'
            ) : (
              '✎ Write feedback'
            )}
          </button>
          <button className="ghost" onClick={() => setPrinting(true)} disabled={printing}>
            ⤓ Marked copy
          </button>
          <div style={{ textAlign: 'right', marginRight: 8 }}>
            <p className="pen" style={{ fontSize: '2.03rem', lineHeight: 1 }}>
              {totals.total}<span style={{ fontSize: '1.25rem' }}>/{totals.max}</span>
            </p>
            <p className="tiny muted">Total from your marks</p>
          </div>
          {locked ? (
            <button className="ghost" onClick={() => store.patchSheet(sheet.id, { status: 'ready' })}>
              Unlock
            </button>
          ) : (
            <button className="primary" onClick={confirm}>
              Confirm sheet{next ? ' · next' : ''}
            </button>
          )}
        </div>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 0.9fr) minmax(0, 1.1fr)', alignItems: 'start' }}>
        <PageViewer pages={sheet.pages} marks={marks} selected={selected} onSelect={selectMark} onMove={movePin} />
        <div className="stack">
          {mcqs.length > 0 && (
            <div className="card">
              <div className="card-head">
                <h3>Multiple choice</h3>
                <span className="pen" style={{ fontSize: '1.01rem' }}>
                  {mcqs.reduce((a, q) => a + (questions.find((x) => x.qNo === q.qNo)?.marks[q.points[0].id] ?? 0), 0)}/{mcqs.length}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
                {mcqs.map((q) => {
                  const w = questions.find((x) => x.qNo === q.qNo);
                  const key = /^\s*([A-D])/.exec(q.answerKey ?? '')?.[1];
                  const ok = w?.letter === key;
                  return (
                    <div key={q.qNo} className={`card flat ${!w?.letter ? 'tint-red' : ok ? 'tint-green' : ''}`} style={{ padding: '6px 10px' }} title={q.question}>
                      <div className="row between">
                        <span className="tiny muted">Q{q.qNo}</span>
                        <select
                          value={w?.letter ?? ''}
                          disabled={locked}
                          style={{ width: 54, padding: '2px 4px', fontSize: '0.85rem' }}
                          onChange={(e) =>
                            update(q.qNo, (x) => ({
                              ...x,
                              letter: e.target.value || undefined,
                              results: [{ pointId: q.points[0].id, result: e.target.value === key ? 'got' : 'missing', decidedBy: 'teacher' }],
                              marks: { [q.points[0].id]: e.target.value === key ? q.points[0].marks : 0 },
                            }))
                          }
                        >
                          <option value="">?</option>
                          {['A', 'B', 'C', 'D'].map((l) => (
                            <option key={l}>{l}</option>
                          ))}
                        </select>
                      </div>
                      <p className="tiny" style={{ color: ok ? 'var(--green)' : 'var(--red)' }}>
                        {w?.letter ? (ok ? '✓ correct' : `✗ key ${key}`) : 'not found'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="row between">
            <h3>Written answers</h3>
            <label className="toggle">
              <input type="checkbox" checked={reviewFirst} onChange={(e) => setReviewFirst(e.target.checked)} />
              Items to check first
            </label>
          </div>
          {list.map((q) => {
            const w = questions.find((x) => x.qNo === q.qNo);
            if (!w) return null;
            const quotes = w.results.map((r, i) => ({ q: r.result !== 'needs_review' ? r.evidence ?? '' : '', color: COLORS[i % COLORS.length] }));
            const qTotal = Object.values(w.marks).reduce((a, b) => a + b, 0);
            return (
              <div key={q.qNo} id={`q-card-${q.qNo}`} className="card stack-sm" style={selected === q.qNo ? { boxShadow: '0 0 0 2px var(--red-line), var(--shadow-card)' } : undefined} onClick={() => setSelected(q.qNo)}>
                <div className="row between" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                  <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                    <span className="pen" style={{ fontSize: '1.09rem', minWidth: 44 }}>Q{q.qNo}</span>
                    <p style={{ fontWeight: 600, paddingTop: 3 }}>{q.question}</p>
                  </div>
                  <span className="pen" style={{ fontSize: '1.09rem', whiteSpace: 'nowrap' }}>
                    {Math.min(qTotal, q.maxMarks)}/{q.maxMarks}
                  </span>
                </div>
                {w.text ? <Highlighted text={w.text} quotes={quotes} /> : <p className="transcript muted">No answer found for this question.</p>}
                {w.error && <p className="tiny error">Could not check this answer: {w.error.slice(0, 160)}</p>}
                {w.results.map((pr, i) => (
                  <PointRow
                    key={pr.pointId}
                    q={q}
                    pr={pr}
                    marks={w.marks[pr.pointId] ?? 0}
                    color={COLORS[i % COLORS.length]}
                    locked={locked}
                    onResult={(v) => setResult(q.qNo, pr.pointId, v)}
                    onMarks={(m) => setMarks(q.qNo, pr.pointId, m)}
                  />
                ))}
                <FeedbackCards q={q} w={w} />
              </div>
            );
          })}
          {sheet.unassigned && sheet.unassigned.length > 0 && (
            <div className="card">
              <h4>Lines not linked to a question</h4>
              <pre className="transcript" style={{ marginTop: 8 }}>{sheet.unassigned.join('\n')}</pre>
            </div>
          )}
        </div>
      </div>
      {printing && (
        <PrintPortal>
          {sheet.pages.map((b, i) => (
            <div key={i} className="print-page">
              <SheetPage blob={b} marks={marks.filter((m) => m.pin.page === i)} ink />
            </div>
          ))}
          <div className="print-page" style={{ fontFamily: 'var(--font)' }}>
            <h2>Feedback · {test.title}</h2>
            <p className="pen" style={{ fontSize: '1.56rem' }}>
              {sheetTotal.total}/{sheetTotal.max}
            </p>
            {sheet.feedbackNote && <p>{sheet.feedbackNote}</p>}
            {test.scheme
              .filter((q) => !isMcq(q))
              .map((q) => {
                const w = questions.find((x) => x.qNo === q.qNo);
                if (!w || !lostPoints(q, w).length) return null;
                return (
                  <div key={q.qNo} style={{ marginTop: 12, breakInside: 'avoid' }}>
                    <h4>
                      Q{q.qNo}. {q.question}
                    </h4>
                    <FeedbackCards q={q} w={w} />
                  </div>
                );
              })}
          </div>
        </PrintPortal>
      )}
    </div>
  );
}
