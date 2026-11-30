import { useMemo, useState } from 'react';
import { buildProfile, profileReady } from '../../core/studentProfile';
import { store } from '../../data/localStore';
import { go, useStore } from '../shared/hooks';
import { Meter } from './charts';
import { initials, useClassData } from './useClassData';

export function StudentsPage({ classId: routeClass }: { classId?: string }) {
  const classes = useStore(() => store.listClasses(), []) ?? [];
  const [q, setQ] = useState('');
  const classId = routeClass ?? classes[0]?.id;
  const data = useClassData(classId);

  const rows = useMemo(() => {
    if (!data?.cls) return [];
    return data.cls.students.map((s) => {
      const p = buildProfile(data.profileTests, data.confirmed, s.id);
      const best = [...p.subjects].sort((a, b) => b.pct - a.pct)[0];
      return { s, p, best };
    });
  }, [data]);

  if (!classes.length)
    return (
      <div className="card empty">
        <p>No classes yet. Load the demo class from the Tests page, or create a test with a roster.</p>
      </div>
    );

  const shown = rows.filter((r) => !q || r.s.name.toLowerCase().includes(q.toLowerCase()) || r.s.rollNo.toLowerCase().includes(q.toLowerCase()));
  const subjects = data ? Object.keys(data.colors) : [];

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow">Students</p>
          <h1 style={{ marginTop: 6 }}>{data?.cls?.name ?? 'Class'}</h1>
          <p className="small muted" style={{ marginTop: 6 }}>
            Averages across {data?.tests.length ?? 0} tests · {subjects.join(', ')}. Computed on this laptop from your confirmed marks.
          </p>
        </div>
        <div className="row">
          {classes.length > 1 && (
            <select value={classId} onChange={(e) => go(`/students/${e.target.value}`)} style={{ width: 'auto' }}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <input type="text" placeholder="Search name or roll no" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220 }} />
        </div>
      </div>
      <div className="card" style={{ padding: 8 }}>
        <table className="roster">
          <thead>
            <tr>
              <th>Student</th>
              <th style={{ width: '34%' }}>Overall average · ▏class</th>
              <th>Strongest subject</th>
              <th>Needs work</th>
              <th style={{ textAlign: 'right' }}>Tests</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ s, p, best }) => (
              <tr key={s.id} onClick={() => go(`/student/${classId}/${s.id}`)}>
                <td>
                  <div className="row" style={{ flexWrap: 'nowrap', gap: 10 }}>
                    <span className="avatar sm">{initials(s.name)}</span>
                    <div>
                      <div style={{ fontWeight: 600 }}>{s.name}</div>
                      <div className="tiny muted">Roll {s.rollNo}</div>
                    </div>
                  </div>
                </td>
                <td>
                  {p.overall.max > 0 ? (
                    <Meter label="" value={p.overall.pct} compare={p.classOverall} />
                  ) : (
                    <span className="tiny muted">No confirmed sheets yet</span>
                  )}
                </td>
                <td>
                  {best ? (
                    <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <span className="swatch" style={{ background: data!.colors[best.subject] }} />
                      {best.subject}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="small">{!profileReady(p) ? <span className="tiny muted">after 3 tests</span> : p.improve[0] ? p.improve[0].concept : <span className="muted">—</span>}</td>
                <td style={{ textAlign: 'right' }}>{p.tests.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
