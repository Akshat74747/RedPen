import { useEffect, useState } from 'react';
import type { LessonPlan, SavedLessonPlan } from '../../core/lessonPlan';
import { store } from '../../data/localStore';
import { go, useStore } from '../shared/hooks';
import { HybridBadge } from '../shared/HybridBadge';
import { PrintPortal, printRegion } from '../shared/print';

const PHASES: [keyof LessonPlan['periods'][number]['process'], string][] = [
  ['engage', 'Engage'],
  ['explore', 'Explore'],
  ['explain', 'Explain'],
  ['elaborate', 'Elaborate'],
  ['evaluate', 'Evaluate'],
];

export function LessonPlanDoc({ saved, className }: { saved: SavedLessonPlan; className: string }) {
  const p = saved.plan;
  return (
    <div className="stack">
      <div>
        <h2 style={{ margin: 0 }}>{p.title}</h2>
        <p className="eyebrow" style={{ marginTop: 4 }}>Lesson plan</p>
      </div>
      <div className="lp-meta">
        <div>
          <div className="k">Subject</div>
          <div className="v">{saved.subject}</div>
        </div>
        <div>
          <div className="k">Class</div>
          <div className="v">{className}</div>
        </div>
        <div>
          <div className="k">Topic</div>
          <div className="v">{p.topic}</div>
        </div>
        <div>
          <div className="k">No. of periods</div>
          <div className="v">
            {p.periods.length} × {saved.minutesPerPeriod} min
          </div>
        </div>
        <div>
          <div className="k">Book</div>
          <div className="v">{p.book}</div>
        </div>
      </div>
      <div>
        <div className="k fb-label">Chapters</div>
        <div className="row" style={{ gap: 6 }}>
          {p.chapters.map((c) => (
            <span key={c} className="chip blue" style={{ textTransform: 'uppercase' }}>
              {c}
            </span>
          ))}
        </div>
      </div>
      <div className="lp-table-wrap">
        <table className="lp">
          <thead>
            <tr>
              <th style={{ width: 52 }}>Period No</th>
              <th>Concept</th>
              <th>Learning Objective</th>
              <th>Learning Outcomes</th>
              <th style={{ width: '22%' }}>Teacher-Learning Process</th>
              <th>Assessment</th>
              <th>Resources</th>
              <th>21st Century Skills</th>
            </tr>
          </thead>
          <tbody>
            {p.periods.map((r) => (
              <tr key={r.period}>
                <td style={{ textAlign: 'center', fontWeight: 700 }}>{r.period}</td>
                <td>{r.concept}</td>
                <td>
                  <ul>
                    {r.objectives.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </td>
                <td>
                  <ul>
                    {r.outcomes.map((o, i) => (
                      <li key={i}>
                        {o.text}
                        <span className="bloom">{o.bloom}</span>
                      </li>
                    ))}
                  </ul>
                </td>
                <td>
                  {PHASES.map(([k, label]) => (
                    <p key={k} style={{ margin: '0 0 6px' }}>
                      <span className="phase">{label}:</span> {r.process[k]}
                    </p>
                  ))}
                </td>
                <td>
                  <ul>
                    {r.assessment.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </td>
                <td>
                  <ul>
                    {r.resources.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </td>
                <td>
                  <ul>
                    {r.skills.map((o, i) => (
                      <li key={i}>
                        <b>{o.skill}:</b> {o.text}
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card flat" style={{ breakInside: 'avoid' }}>
        <h4>Practice questions</h4>
        <ol style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          {p.practice.map((x, i) => (
            <li key={i} className="small" style={{ marginBottom: 6 }}>
              {x.question}
              <div className="muted tiny">Answer: {x.answer}</div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function planText(saved: SavedLessonPlan): string {
  const p = saved.plan;
  const lines = [p.title, `Subject: ${saved.subject} · Topic: ${p.topic} · Periods: ${p.periods.length} x ${saved.minutesPerPeriod} min · Book: ${p.book}`, ''];
  for (const r of p.periods) {
    lines.push(`PERIOD ${r.period}: ${r.concept}`);
    lines.push('Objectives:', ...r.objectives.map((o) => `- ${o}`));
    lines.push('Outcomes:', ...r.outcomes.map((o) => `- ${o.text} (${o.bloom})`));
    lines.push('Process:', ...PHASES.map(([k, l]) => `- ${l}: ${r.process[k]}`));
    lines.push('Assessment:', ...r.assessment.map((o) => `- ${o}`));
    lines.push('Resources:', ...r.resources.map((o) => `- ${o}`));
    lines.push('21st century skills:', ...r.skills.map((o) => `- ${o.skill}: ${o.text}`), '');
  }
  lines.push('Practice questions:', ...p.practice.map((x, i) => `${i + 1}. ${x.question}\n   Answer: ${x.answer}`));
  return lines.join('\n');
}

export function LessonPlanPage({ testId, planId }: { testId: string; planId: string }) {
  const test = useStore(() => store.getTest(testId), [testId]);
  const plans = useStore(() => store.listPlans(testId), [testId]);
  const cls = useStore(() => (test ? store.getClass(test.classId) : Promise.resolve(undefined)), [test?.classId]);
  const [printing, setPrinting] = useState(false);
  const [copied, setCopied] = useState(false);
  const saved = plans?.find((p) => p.id === planId);

  useEffect(() => {
    if (!printing) return;
    const t = setTimeout(() => void printRegion(saved?.plan.title).finally(() => setPrinting(false)), 200);
    return () => clearTimeout(t);
  }, [printing, saved?.plan.title]);

  if (!test || plans === undefined) return <p className="muted">Loading…</p>;
  if (!saved) return <p className="muted">Lesson plan not found.</p>;
  const className = cls?.name ?? `${test.grade} ${test.section}`;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <a href={`#/test/${testId}/insights`}>{test.title}</a> · Lesson planner
          </p>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="primary sm" onClick={() => go(`/test/${testId}/insights`)}>
              ← Back to insights
            </button>
            <HybridBadge where="cloud" latencyMs={saved.latencyMs} cloudLabel="concept names + class-level % only" />
          </div>
        </div>
        <div className="row">
          <button
            className="ghost"
            onClick={async () => {
              await navigator.clipboard.writeText(planText(saved));
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'Copied' : 'Copy text'}
          </button>
          <button className="ghost" onClick={() => setPrinting(true)}>
            ⤓ Download PDF
          </button>
          <button
            className="ghost"
            onClick={async () => {
              await store.deletePlan(testId, planId);
              go(`/test/${testId}/insights`);
            }}
          >
            Delete
          </button>
        </div>
      </div>
      <div className="card pad-lg">
        <LessonPlanDoc saved={saved} className={className} />
      </div>
      <details className="card">
        <summary className="small muted" style={{ cursor: 'pointer' }}>
          Exactly what was sent to the cloud
        </summary>
        <pre className="transcript tiny" style={{ marginTop: 8 }}>{JSON.stringify(saved.payload, null, 2)}</pre>
        <p className="tiny muted" style={{ marginTop: 6 }}>
          No names, roll numbers, answers or photos. Only concepts from groups of 5 or more students, with the share rounded to 10%.
        </p>
      </details>
      {printing && (
        <PrintPortal>
          <div style={{ fontFamily: 'var(--font)' }}>
            <LessonPlanDoc saved={saved} className={className} />
          </div>
        </PrintPortal>
      )}
    </div>
  );
}
