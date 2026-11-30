import { useMemo, useState } from 'react';
import { NeedsConsentError, runAI, type Where } from '../../ai/hybrid';
import { studentSummaryPrompt } from '../../ai/prompts';
import { studentSummarySchema } from '../../ai/schemas';
import { buildProfile, MIN_PROFILE_TESTS, profileForPrompt, profileReady } from '../../core/studentProfile';
import { store } from '../../data/localStore';
import { go, useStore } from '../shared/hooks';
import { HybridBadge } from '../shared/HybridBadge';
import { Meter, SubjectRings } from './charts';
import { initials, useClassData } from './useClassData';

const pct = (x: number) => `${Math.round(x * 100)}%`;

interface SavedSummary {
  summary: string;
  nextSteps: string[];
  at: number;
  where: Where;
  latencyMs: number;
}

export function StudentProfilePage({ classId, studentId }: { classId: string; studentId: string }) {
  const data = useClassData(classId);
  const student = data?.cls?.students.find((s) => s.id === studentId);
  const profile = useMemo(() => (data ? buildProfile(data.profileTests, data.confirmed, studentId) : undefined), [data, studentId]);
  const [subject, setSubject] = useState<string | null>(null);
  const saved = useStore(() => store.getMeta<SavedSummary>(`summary:${classId}:${studentId}`), [classId, studentId]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!data || !profile) return <p className="muted">Loading…</p>;
  if (!student) return <p className="muted">Student not found.</p>;
  const colors = data.colors;

  if (!profile.overall.max)
    return (
      <div className="stack">
        <a href={`#/students/${classId}`} className="small">← All students</a>
        <div className="card empty">
          <h2>{student.name}</h2>
          <p>No confirmed sheets yet. The profile fills in as you confirm this student’s sheets.</p>
        </div>
      </div>
    );

  const pending = data.sheets.filter((s) => s.studentId === studentId && s.status !== 'confirmed').length;
  if (!profileReady(profile))
    return (
      <div className="stack">
        <a href={`#/students/${classId}`} className="small">← All students</a>
        <div className="card pad-lg">
          <h2>{student.name}</h2>
          <p className="muted" style={{ marginTop: 6 }}>
            A profile appears after {MIN_PROFILE_TESTS} confirmed tests, so it shows patterns rather than one bad day. {student.name.split(' ')[0]} has {profile.tests.length} so far
            {pending ? ` (${pending} more waiting for your review)` : ''}.
          </p>
          <ul className="sol-steps">
            {profile.tests.map((t) => (
              <li key={t.testId} className="small">
                {t.title}: {t.got}/{t.max}
              </li>
            ))}
          </ul>
        </div>
        <TeacherNote classId={classId} studentId={studentId} />
      </div>
    );

  const activeSubject = subject ?? profile.subjects[0]?.subject;
  const topics = profile.topics.filter((t) => t.subject === activeSubject).sort((a, b) => b.pct - a.pct);
  const bestSubj = [...profile.subjects].sort((a, b) => b.pct - a.pct)[0];
  const relSubj = [...profile.subjects].filter((s) => s.classPct !== null).sort((a, b) => b.pct - b.classPct! - (a.pct - a.classPct!));
  const sheetFor = (testId: string) => data.sheets.find((s) => s.testId === testId && s.studentId === studentId);

  async function summarise() {
    setBusy(true);
    setMsg(null);
    try {
      // Student data: on-device only (no cloud consent is offered for profiles).
      const r = await runAI<{ summary: string; nextSteps: string[] }>({
        purpose: 'summary',
        studentData: true,
        cloudConsent: false,
        parts: [studentSummaryPrompt(profileForPrompt(profile!))],
        schema: studentSummarySchema,
      });
      await store.setMeta(`summary:${classId}:${studentId}`, {
        summary: r.data.summary.trim(),
        nextSteps: r.data.nextSteps.map((s) => s.trim()).filter(Boolean).slice(0, 3),
        at: Date.now(),
        where: r.where,
        latencyMs: r.latencyMs,
      } satisfies SavedSummary);
    } catch (e) {
      setMsg(
        e instanceof NeedsConsentError
          ? 'The summary is written by Gemini Nano on this laptop, and it is not available here. The figures below are computed without AI.'
          : String(e).slice(0, 200),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div className="row" style={{ flexWrap: 'nowrap', gap: 14 }}>
          <span className="avatar">{initials(student.name)}</span>
          <div>
            <p className="eyebrow">
              <a href={`#/students/${classId}`}>Students</a> · {data.cls?.name}
            </p>
            <h1 style={{ marginTop: 4 }}>
              {student.name} <span className="muted" style={{ fontSize: '1rem', fontWeight: 500 }}>· Roll {student.rollNo}</span>
            </h1>
          </div>
        </div>
        <div className="row">
          {pending > 0 && <span className="badge badge-warn plain">{pending} sheet{pending === 1 ? '' : 's'} not confirmed yet</span>}
          <span className="badge badge-device plain">Stays on this laptop</span>
        </div>
      </div>

      <div className="card pad-lg">
        <div className="profile-hero">
          <SubjectRings rings={profile.subjects.map((s) => ({ label: s.subject, pct: s.pct, color: colors[s.subject] }))} overall={profile.overall.pct} caption="overall average" />
          <div className="stack-sm">
            <div className="row between">
              <h3>Average by subject</h3>
              <span className="tiny muted">▏ = class average · ▲▼ points vs class</span>
            </div>
            {profile.subjects.map((s) => (
              <Meter
                key={s.subject}
                label={s.subject}
                swatch={colors[s.subject]}
                value={s.pct}
                color={colors[s.subject]}
                compare={s.classPct}
                sub={`· ${s.got}/${s.max}`}
              />
            ))}
            <div className="row" style={{ gap: 8, marginTop: 6 }}>
              <span className="chip">
                Overall {pct(profile.overall.pct)} {profile.classOverall !== null && `· class ${pct(profile.classOverall)}`}
              </span>
              {bestSubj && <span className="chip green">Best: {bestSubj.subject}</span>}
              {relSubj.length > 1 && relSubj[relSubj.length - 1].pct < relSubj[relSubj.length - 1].classPct! && (
                <span className="chip amber">Furthest below class: {relSubj[relSubj.length - 1].subject}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card tint-green">
          <h3>Strengths</h3>
          <p className="tiny muted" style={{ margin: '2px 0 8px' }}>Topics at 75% or more, at or above the class average.</p>
          {profile.strengths.length ? (
            profile.strengths.map((t) => (
              <div key={t.subject + t.concept} className="insight-item">
                <span>
                  <b>{t.concept}</b>{' '}
                  <span className="tiny muted">
                    <span className="swatch" style={{ display: 'inline-block', background: colors[t.subject], marginRight: 4 }} />
                    {t.subject}
                  </span>
                </span>
                <span className="small" style={{ whiteSpace: 'nowrap' }}>
                  <b>{pct(t.pct)}</b> {t.classPct !== null && <span className="muted tiny">class {pct(t.classPct)}</span>}
                </span>
              </div>
            ))
          ) : (
            <p className="small muted">No topic is clearly ahead yet.</p>
          )}
        </div>
        <div className="card tint-amber">
          <h3>Areas to improve</h3>
          <p className="tiny muted" style={{ margin: '2px 0 8px' }}>Lowest-scoring topics (under 60%).</p>
          {profile.improve.length ? (
            profile.improve.map((t) => (
              <div key={t.subject + t.concept} className="insight-item">
                <span>
                  <b>{t.concept}</b>{' '}
                  <span className="tiny muted">
                    <span className="swatch" style={{ display: 'inline-block', background: colors[t.subject], marginRight: 4 }} />
                    {t.subject}
                  </span>
                </span>
                <span className="small" style={{ whiteSpace: 'nowrap' }}>
                  <b>{pct(t.pct)}</b> {t.classPct !== null && <span className="muted tiny">class {pct(t.classPct)}</span>}
                </span>
              </div>
            ))
          ) : (
            <p className="small muted">No topic below 60%.</p>
          )}
          {profile.mixups.length > 0 && (
            <>
              <p className="fb-label" style={{ marginTop: 12 }}>Repeated mix-ups</p>
              {profile.mixups.map((m) => (
                <p key={m.subject + m.description} className="small" style={{ margin: '4px 0' }}>
                  “{m.description}” <span className="tiny muted">· {m.concept}{m.count > 1 ? ` · ${m.count} times` : ''}</span>
                </p>
              ))}
            </>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h3>Summary for the teacher</h3>
            <p className="tiny muted">Written by Gemini Nano on this laptop from the figures on this page. No name is used.</p>
          </div>
          <div className="row">
            {saved && <HybridBadge where={saved.where} latencyMs={saved.latencyMs} />}
            <button className="ghost sm" onClick={summarise} disabled={busy}>
              {busy ? (
                <>
                  <span className="spinner" /> Writing…
                </>
              ) : saved ? (
                'Rewrite'
              ) : (
                '✎ Write summary'
              )}
            </button>
          </div>
        </div>
        {msg && <p className="small error">{msg}</p>}
        {saved ? (
          <>
            <p>{saved.summary}</p>
            {saved.nextSteps.length > 0 && (
              <>
                <p className="fb-label">Next steps</p>
                <ol className="sol-steps">
                  {saved.nextSteps.map((s, i) => (
                    <li key={i} className="small">
                      {s}
                    </li>
                  ))}
                </ol>
              </>
            )}
          </>
        ) : (
          !msg && <p className="small muted">Not written yet.</p>
        )}
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', alignItems: 'start' }}>
        <div className="card">
          <div className="card-head">
            <h3>Topics</h3>
            <div className="row" style={{ gap: 4 }}>
              {profile.subjects.map((s) => (
                <button key={s.subject} className={`sm ${s.subject === activeSubject ? '' : 'ghost'}`} onClick={() => setSubject(s.subject)}>
                  <span className="swatch" style={{ display: 'inline-block', background: colors[s.subject], marginRight: 6 }} />
                  {s.subject}
                </button>
              ))}
            </div>
          </div>
          {topics.map((t) => (
            <Meter key={t.concept} label={<span title={`${t.got}/${t.max} marks`}>{t.concept}</span>} value={t.pct} color={colors[t.subject]} compare={t.classPct} />
          ))}
        </div>
        <div className="card">
          <div className="card-head">
            <h3>Skills</h3>
            <span className="tiny muted">all subjects</span>
          </div>
          {profile.skills.map((s) => (
            <Meter key={s.skill} label={s.skill[0].toUpperCase() + s.skill.slice(1)} value={s.pct} sub={`· ${s.got}/${s.max}`} />
          ))}
        </div>
      </div>

      <div className="card" style={{ padding: 8 }}>
        <h3 style={{ padding: '8px 10px' }}>Tests</h3>
        <table className="roster">
          <thead>
            <tr>
              <th>Date</th>
              <th>Test</th>
              <th>Subject</th>
              <th style={{ textAlign: 'right' }}>Marks</th>
              <th style={{ textAlign: 'right' }}>Score</th>
              <th style={{ textAlign: 'right' }}>Class</th>
            </tr>
          </thead>
          <tbody>
            {profile.tests.map((t) => {
              const sh = sheetFor(t.testId);
              const reviewable = sh && !sh.seeded && sh.pages.length > 0;
              return (
                <tr key={t.testId} onClick={() => go(reviewable ? `/test/${t.testId}/review/${studentId}` : `/test/${t.testId}/insights`)}>
                  <td className="small muted">{t.date}</td>
                  <td style={{ fontWeight: 600 }}>{t.title}</td>
                  <td>
                    <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <span className="swatch" style={{ background: colors[t.subject] }} />
                      {t.subject}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }} className="pen">
                    <span style={{ fontSize: '1.2rem' }}>
                      {t.got}/{t.max}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <b>{pct(t.pct)}</b>
                  </td>
                  <td style={{ textAlign: 'right' }} className="muted small">
                    {t.classPct !== null ? pct(t.classPct) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <TeacherNote classId={classId} studentId={studentId} />
    </div>
  );
}

/** Private teacher note (plan 7.10): typed by the teacher, stored only on this laptop, never sent to AI. */
function TeacherNote({ classId, studentId }: { classId: string; studentId: string }) {
  const key = `note:${classId}:${studentId}`;
  const saved = useStore(() => store.getMeta<{ text: string; at: number }>(key), [key]);
  const [text, setText] = useState<string | null>(null);
  const value = text ?? saved?.text ?? '';
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>Teacher note</h3>
          <p className="tiny muted">Private. Stays on this laptop; never sent to any AI or to the school.</p>
        </div>
        {text !== null && text !== (saved?.text ?? '') && (
          <button
            className="ghost sm"
            onClick={async () => {
              await store.setMeta(key, { text: value, at: Date.now() });
              setText(null);
            }}
          >
            Save note
          </button>
        )}
      </div>
      <textarea rows={3} value={value} placeholder="e.g. Wants extra practice with matrix multiplication; ask about the Python lab." onChange={(e) => setText(e.target.value)} />
      {saved?.at && <p className="tiny muted" style={{ marginTop: 4 }}>Saved {new Date(saved.at).toLocaleString()}</p>}
    </div>
  );
}
