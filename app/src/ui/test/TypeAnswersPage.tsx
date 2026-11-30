import { useState } from 'react';
import { isMcqQuestion } from '../../core/detail';
import { markTyped } from '../../core/manualMarking';
import { sheetId, store, type SheetRecord, type TestRecord } from '../../data/localStore';
import { go, useObjectUrl, useStore } from '../shared/hooks';

function Page({ blob }: { blob: Blob }) {
  const url = useObjectUrl(blob);
  return url ? <img src={url} alt="Answer sheet page" style={{ width: '100%', borderRadius: 8, boxShadow: '0 0 0 1px var(--line)', marginBottom: 10 }} /> : null;
}

/** Teacher types a student's answers when AI is not used for this sheet. No AI, nothing leaves the device. */
export function TypeAnswersPage({ testId, studentId }: { testId: string; studentId: string }) {
  const test = useStore(() => store.getTest(testId), [testId]) as TestRecord | undefined;
  const sheet = useStore(() => store.getSheet(sheetId(testId, studentId)), [testId, studentId]) as SheetRecord | undefined;
  const cls = useStore(() => (test ? store.getClass(test.classId) : Promise.resolve(undefined)), [test?.classId]);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  if (!test || !sheet) return <p className="muted">Loading…</p>;
  const student = cls?.students.find((s) => s.id === studentId);
  const mcqs = test.scheme.filter(isMcqQuestion);
  const written = test.scheme.filter((q) => !isMcqQuestion(q));

  async function save() {
    setBusy(true);
    const questions = markTyped(test!.scheme, typed);
    await store.patchSheet(sheet!.id, {
      questions,
      transcript: undefined, // no positions on the photo: only the total is pinned; the teacher can place marks
      status: 'ready',
      readWhere: undefined,
      readSeconds: undefined,
      progress: 'Typed by teacher',
    });
    go(`/test/${testId}/review/${studentId}`);
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <a href={`#/test/${testId}/sheets`}>{test.title}</a> · Type answers
          </p>
          <h1 style={{ marginTop: 6 }}>{student?.name ?? 'Student'}</h1>
          <p className="small muted" style={{ marginTop: 6 }}>
            No AI is used for this sheet. Marks are suggested by matching the answer key’s look-for phrases, and you decide every one in review.
          </p>
        </div>
        <button className="primary" onClick={save} disabled={busy}>
          Suggest marks and review →
        </button>
      </div>
      <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 0.9fr) minmax(0, 1.1fr)', alignItems: 'start' }}>
        <div className="card" style={{ padding: 12, position: 'sticky', top: 16, maxHeight: 'calc(100vh - 32px)', overflow: 'auto' }}>
          {sheet.pages.map((b, i) => (
            <Page key={i} blob={b} />
          ))}
        </div>
        <div className="stack">
          {mcqs.length > 0 && (
            <div className="card">
              <h3>Multiple choice</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8, marginTop: 10 }}>
                {mcqs.map((q) => (
                  <label key={q.qNo} className="field" style={{ gap: 2 }}>
                    <span className="tiny muted">Q{q.qNo}</span>
                    <select value={typed[q.qNo] ?? ''} onChange={(e) => setTyped((t) => ({ ...t, [q.qNo]: e.target.value }))}>
                      <option value="">–</option>
                      {['A', 'B', 'C', 'D'].map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}
          {written.map((q) => (
            <div key={q.qNo} className="card stack-sm">
              <p style={{ fontWeight: 600 }}>
                <span className="pen" style={{ fontSize: '1.01rem', marginRight: 8 }}>Q{q.qNo}</span>
                {q.question}
              </p>
              <textarea rows={3} placeholder="Type the student’s answer as written" value={typed[q.qNo] ?? ''} onChange={(e) => setTyped((t) => ({ ...t, [q.qNo]: e.target.value }))} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
