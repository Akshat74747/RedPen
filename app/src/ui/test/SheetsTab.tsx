import { useEffect, useMemo, useState } from 'react';
import { computeTotals } from '../../core/marks';
import { sheetId, store, type ClassRecord, type SheetRecord, type TestRecord } from '../../data/localStore';
import { buildModelPages, enqueue, onQueueChange, queuedIds } from '../../marking/processSheet';
import { go, useObjectUrl, useStore } from '../shared/hooks';
import { ConsentDialog } from '../shared/ConsentDialog';
import { HeaderBoxEditor } from './HeaderBoxEditor';

const STATUS: Record<string, [string, string]> = {
  none: ['No photos yet', 'badge-muted'],
  new: ['Not read yet', 'badge-muted'],
  reading: ['Reading on this laptop', 'badge-device'],
  marking: ['Checking answers', 'badge-device'],
  ready: ['Ready to review', 'badge-warn'],
  confirmed: ['Confirmed', 'badge-device'],
  error: ['Error', 'badge-red'],
  needs_consent: ['Needs your OK', 'badge-red'],
};

function RosterEditor({ cls }: { cls: ClassRecord }) {
  const [text, setText] = useState('');
  async function save() {
    const students = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l, i) => {
        const [roll, ...rest] = l.split(/[,\t]/);
        const name = rest.join(' ').trim() || roll.trim();
        return { id: `${cls.id}_${i + 1}_${Date.now().toString(36)}`, rollNo: rest.length ? roll.trim() : String(i + 1), name };
      });
    await store.putClass({ ...cls, students: [...cls.students, ...students] });
    setText('');
  }
  return (
    <div className="card pad-lg stack">
      <div>
        <h3>Add your class list</h3>
        <p className="small muted">One student per line: roll number, name. Names stay on this laptop and are never sent anywhere.</p>
      </div>
      <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'1, Student name\n2, Student name'} />
      <div>
        <button onClick={save} disabled={!text.trim()}>
          Save class list
        </button>
      </div>
    </div>
  );
}

function Thumb({ blob }: { blob?: Blob }) {
  const url = useObjectUrl(blob);
  return url ? <img src={url} alt="" style={{ width: 34, height: 46, objectFit: 'cover', borderRadius: 4, boxShadow: '0 0 0 1px var(--line)' }} /> : null;
}

export function SheetsTab({ test, sheets }: { test: TestRecord; sheets: SheetRecord[] }) {
  const cls = useStore(() => store.getClass(test.classId), [test.classId]);
  const [queued, setQueued] = useState<string[]>(queuedIds());
  const [consentFor, setConsentFor] = useState<SheetRecord | null>(null);
  const [consentPreview, setConsentPreview] = useState<string>();
  const [editBox, setEditBox] = useState(false);
  useEffect(() => onQueueChange(() => setQueued(queuedIds())), []);

  const byStudent = useMemo(() => new Map(sheets.map((s) => [s.studentId, s])), [sheets]);
  const firstWithPages = sheets.find((s) => s.pages.length && !s.seeded);
  const box = firstWithPages?.headerBox;

  if (!test.schemeApproved)
    return (
      <div className="card empty">
        <p>Approve the answer key first.</p>
        <button style={{ marginTop: 12 }} onClick={() => go(`/test/${test.id}/key`)}>
          Go to answer key
        </button>
      </div>
    );
  if (!cls) return <p className="muted">Loading class…</p>;
  if (!cls.students.length) return <RosterEditor cls={cls} />;

  async function upload(studentId: string, files: FileList | null) {
    if (!files?.length) return;
    const pages = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const id = sheetId(test.id, studentId);
    const cur = await store.getSheet(id);
    await store.putSheet({
      id,
      testId: test.id,
      studentId,
      pages: [...(cur?.pages ?? []), ...pages],
      headerBox: cur?.headerBox ?? box,
      status: 'new',
    });
  }

  async function applyBox(b: { x: number; y: number; w: number; h: number }) {
    for (const s of sheets) if (!s.seeded && s.pages.length) await store.patchSheet(s.id, { headerBox: b, modelPages: undefined });
  }

  const readable = sheets.filter((s) => !s.seeded && s.pages.length && ['new', 'error'].includes(s.status));
  const working = sheets.filter((s) => ['reading', 'marking'].includes(s.status) || queued.includes(s.id));

  async function openConsent(s: SheetRecord) {
    const pages = s.modelPages ?? (await buildModelPages(s));
    setConsentPreview(URL.createObjectURL(pages[0]));
    setConsentFor(s);
  }

  return (
    <div className="stack">
      <div className="grid-2" style={{ alignItems: 'start', gridTemplateColumns: 'minmax(0, 1fr) 320px' }}>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>{cls.name}</h3>
              <p className="small muted">
                {cls.students.length} students · {sheets.filter((s) => s.status === 'confirmed').length} confirmed
              </p>
            </div>
            <div className="row">
              {working.length > 0 && (
                <span className="small muted">
                  <span className="spinner" /> {working.length} in queue
                </span>
              )}
              <button className="primary" disabled={!readable.length || !box} onClick={() => enqueue(readable.map((s) => s.id))}>
                Read {readable.length || ''} on this laptop
              </button>
            </div>
          </div>
          <table className="t">
            <thead>
              <tr>
                <th>Roll</th>
                <th>Student</th>
                <th>Sheet</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Marks</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {cls.students.map((st) => {
                const s = byStudent.get(st.id);
                const status = s ? s.status : 'none';
                const [label, cls2] = STATUS[status];
                const totals = s?.questions && (s.status === 'confirmed' || s.status === 'ready')
                  ? computeTotals(test.scheme, s.questions.flatMap((q) => Object.entries(q.marks).map(([pointId, marks]) => ({ pointId, marks, result: 'got' as const }))))
                  : null;
                const canReview = s && ['ready', 'confirmed'].includes(s.status) && !s.seeded;
                return (
                  <tr key={st.id} className={canReview ? 'click' : ''} onClick={() => canReview && go(`/test/${test.id}/review/${st.id}`)}>
                    <td className="muted">{st.rollNo}</td>
                    <td style={{ fontWeight: 600 }}>{st.name}</td>
                    <td>
                      {s?.seeded ? (
                        <span className="tiny muted">pre-marked (demo)</span>
                      ) : s?.pages.length ? (
                        <span className="row" style={{ gap: 4 }}>
                          {s.pages.slice(0, 3).map((p, i) => (
                            <Thumb key={i} blob={p} />
                          ))}
                        </span>
                      ) : (
                        <label className="btn ghost sm" onClick={(e) => e.stopPropagation()}>
                          ⇪ Photos
                          <input type="file" accept="image/jpeg,image/png" multiple style={{ display: 'none' }} onChange={(e) => upload(st.id, e.target.files)} />
                        </label>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${cls2}`}>{label}</span>
                      {s?.progress && <div className="tiny muted" style={{ marginTop: 4 }}>{s.progress}</div>}
                      {s?.status === 'ready' && s.readWhere && (
                        <div className="tiny muted" style={{ marginTop: 4 }}>
                          {s.readWhere === 'device' ? 'Read on this laptop' : 'Read in the cloud (with your OK)'} · {s.readSeconds}s
                        </div>
                      )}
                      {s?.status === 'error' && <div className="tiny error">{s.error?.slice(0, 120)}</div>}
                    </td>
                    <td style={{ textAlign: 'right' }}>{totals ? <span className="pen" style={{ fontSize: '1.01rem' }}>{totals.total}/{totals.max}</span> : ''}</td>
                    <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                      {s?.status === 'needs_consent' && (
                        <button className="danger sm" onClick={() => openConsent(s)}>
                          Review options
                        </button>
                      )}
                      {s && s.pages.length > 0 && ['new', 'needs_consent', 'error'].includes(s.status) && (
                        <button className="ghost sm" style={{ marginLeft: 4 }} onClick={() => go(`/test/${test.id}/type/${st.id}`)}>
                          Type
                        </button>
                      )}
                      {canReview && (
                        <button className={`sm ${s!.status === 'ready' ? '' : 'ghost'}`} onClick={() => go(`/test/${test.id}/review/${st.id}`)}>
                          {s!.status === 'ready' ? 'Review' : 'Open'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="stack" style={{ position: 'sticky', top: 16 }}>
          <div className="card stack-sm">
            <h3>Name area</h3>
            {firstWithPages ? (
              <>
                <p className="small muted">
                  {box ? 'This area is blacked out on every first page before AI reads it.' : 'Drag over the name and roll number on this sheet.'}
                </p>
                {(editBox || !box) && firstWithPages.pages[0] ? (
                  <HeaderBoxEditor
                    page={firstWithPages.pages[0]}
                    box={box}
                    onChange={(b) => {
                      void applyBox(b);
                      setEditBox(false);
                    }}
                  />
                ) : (
                  <ModelPreview sheet={firstWithPages} />
                )}
                {box && !editBox && (
                  <button className="ghost sm" onClick={() => setEditBox(true)}>
                    Redraw name area
                  </button>
                )}
              </>
            ) : (
              <p className="small muted">Upload a sheet to mark where names are written.</p>
            )}
          </div>
          <div className="card tint-green stack-sm">
            <h4>Private by design</h4>
            <p className="small">
              Photos, transcripts and marks are stored only in this browser. Reading uses Gemini Nano on this laptop.
            </p>
            <button className="link sm" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => confirm('Delete all photos, transcripts and marks for this test from this laptop?') && store.deleteStudentData(test.id)}>
              Delete this test’s student data
            </button>
          </div>
        </div>
      </div>

      <ConsentDialog
        open={!!consentFor}
        previewDataUrl={consentPreview}
        onNo={() => {
          const s = consentFor;
          setConsentFor(null);
          if (s) go(`/test/${test.id}/type/${s.studentId}`);
        }}
        onYes={() => {
          const s = consentFor!;
          setConsentFor(null);
          void store.patchSheet(s.id, { cloudConsent: true, status: 'new' }).then(() => enqueue([s.id]));
        }}
      />
    </div>
  );
}

/** What the model will actually see for page 1 (header masked, <= 1024 px). */
function ModelPreview({ sheet }: { sheet: SheetRecord }) {
  const [blob, setBlob] = useState<Blob>();
  useEffect(() => {
    let alive = true;
    (sheet.modelPages ? Promise.resolve(sheet.modelPages) : buildModelPages({ ...sheet, pages: sheet.pages.slice(0, 1) })).then(
      (p) => alive && setBlob(p[0]),
    );
    return () => {
      alive = false;
    };
  }, [sheet]);
  const url = useObjectUrl(blob);
  return url ? (
    <figure style={{ margin: 0 }}>
      <img src={url} alt="What the AI sees: the name area is blacked out" style={{ width: '100%', borderRadius: 10, boxShadow: '0 0 0 1px var(--line)' }} />
      <figcaption className="tiny muted" style={{ marginTop: 6 }}>Exactly what the AI sees</figcaption>
    </figure>
  ) : null;
}
