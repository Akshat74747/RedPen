import { useEffect, useRef, useState } from 'react';
import { draftScheme } from '../../ai/scheme';
import { newId, store, type TestRecord } from '../../data/localStore';
import { go, useStore } from '../shared/hooks';
import { pdfText } from '../shared/pdf';
import { HybridBadge } from '../shared/HybridBadge';

function TextSource({
  label,
  hint,
  value,
  onChange,
  rows = 8,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function onFile(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    setErr(null);
    try {
      onChange(f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf') ? await pdfText(f) : await f.text());
    } catch (e) {
      setErr(`Could not read that file: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <label className="field">
      <span className="row between">
        <span>
          {label} <span className="hint">· {hint}</span>
        </span>
        <span className="btn ghost sm" style={{ cursor: 'pointer' }}>
          {busy ? <span className="spinner" /> : '⇪'} PDF or text file
          <input type="file" accept=".pdf,.txt,application/pdf,text/plain" style={{ display: 'none' }} onChange={(e) => onFile(e.target.files?.[0])} />
        </span>
      </span>
      <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Paste text here, or upload a PDF (its text is extracted on this laptop)." />
      {err && <span className="error small">{err}</span>}
    </label>
  );
}

export function NewTestPage() {
  const classes = useStore(() => store.listClasses()) ?? [];
  const [title, setTitle] = useState('');
  const [classId, setClassId] = useState('');
  const [newClass, setNewClass] = useState('');
  const [subject, setSubject] = useState('');
  const [chapter, setChapter] = useState('');
  const [grade, setGrade] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [paper, setPaper] = useState('');
  const [syllabus, setSyllabus] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!classId && classes.length) setClassId(classes[0].id);
  }, [classes, classId]);
  useEffect(() => () => clearInterval(timer.current), []);

  async function fillDemo() {
    const base = import.meta.env.BASE_URL;
    const [p, s, k] = await Promise.all(['question-paper.txt', 'syllabus.txt', 'teacher-key.txt'].map((f) => fetch(`${base}demo/${f}`).then((r) => r.text())));
    setTitle('Data Science · Unit Test 1');
    setSubject('Data Science');
    setChapter('Unit 1');
    setGrade('UG Year 1');
    setPaper(p);
    setSyllabus(s);
    setKey(k);
    if (!classes.length) setNewClass('Data Science · Section A');
  }

  const effectiveClass = classId === '__new' || !classes.length ? newClass.trim() : classId;
  const canDraft = title.trim() && subject.trim() && chapter.trim() && paper.trim() && effectiveClass && !busy;

  async function draft() {
    setBusy(true);
    setErr(null);
    setElapsed(0);
    const t0 = Date.now();
    timer.current = window.setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 250);
    try {
      let cid = effectiveClass;
      if (classId === '__new' || !classes.length) {
        cid = newClass.trim().replace(/[^A-Za-z0-9-]+/g, '-').slice(0, 30) || newId('class');
        if (!(await store.getClass(cid))) await store.putClass({ id: cid, name: newClass.trim(), students: [] });
      }
      const r = await draftScheme({ questionPaper: paper, syllabus, teacherKey: key || undefined, subject, chapter });
      const test: TestRecord = {
        id: newId('test'),
        title: title.trim(),
        classId: cid,
        section: '',
        subject: subject.trim(),
        chapter: chapter.trim(),
        grade: grade.trim(),
        date,
        questionPaper: paper,
        syllabus,
        teacherKey: key || undefined,
        scheme: r.scheme,
        schemeApproved: false,
        schemeDraftSeconds: r.seconds,
        createdAt: Date.now(),
      };
      await store.putTest(test);
      go(`/test/${test.id}/key`);
    } catch (e) {
      setErr(String(e));
    } finally {
      clearInterval(timer.current);
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Step 1 of 4</p>
          <h1>New test</h1>
          <p className="muted">The question paper, syllabus and your key are public material, so they are drafted in the cloud.</p>
        </div>
        <button className="ghost sm" onClick={fillDemo}>
          Fill with demo paper
        </button>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card pad-lg stack">
          <h3>Test details</h3>
          <label className="field">
            Title
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Physics · Force and Laws of Motion" />
          </label>
          <div className="grid-2">
            <label className="field">
              Class
              {classes.length ? (
                <select value={classId} onChange={(e) => setClassId(e.target.value)}>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value="__new">＋ New class…</option>
                </select>
              ) : null}
              {(classId === '__new' || !classes.length) && (
                <input type="text" value={newClass} onChange={(e) => setNewClass(e.target.value)} placeholder="e.g. 9 A" />
              )}
            </label>
            <label className="field">
              Date
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          <div className="grid-3">
            <label className="field">
              Subject
              <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} />
            </label>
            <label className="field">
              Chapter
              <input type="text" value={chapter} onChange={(e) => setChapter(e.target.value)} />
            </label>
            <label className="field">
              Grade
              <input type="text" value={grade} onChange={(e) => setGrade(e.target.value)} />
            </label>
          </div>
          <TextSource label="Your answer key" hint="optional; the draft follows it" value={key} onChange={setKey} rows={5} />
        </div>

        <div className="card pad-lg stack">
          <TextSource label="Question paper" hint="required" value={paper} onChange={setPaper} rows={12} />
          <TextSource label="Syllabus chapter" hint="recommended" value={syllabus} onChange={setSyllabus} rows={6} />
        </div>
      </div>

      <div className="card row between" style={{ marginTop: 16, position: 'sticky', bottom: 12 }}>
        <div className="row">
          <HybridBadge where="cloud" cloudLabel="question paper only" />
          <span className="small muted">No student information is used to draft the key.</span>
        </div>
        <div className="row">
          {busy && (
            <span className="small muted">
              <span className="spinner" /> Drafting answer key and marking points… {elapsed}s
            </span>
          )}
          <button className="primary" onClick={draft} disabled={!canDraft}>
            Draft answer key
          </button>
        </div>
      </div>
      {err && <p className="error small" style={{ marginTop: 10 }}>{err}</p>}
    </div>
  );
}
