import { AvailabilityPanel } from '../shared/AvailabilityPanel';
import { useAIState } from '../shared/useAI';

const ROWS: [string, string, string][] = [
  ['Draft answer key + marking scheme', 'Cloud', 'Question paper, syllabus and your key are public material.'],
  ['Read handwritten answers', 'This laptop', 'Photos of children’s work never leave the device. Name area is blacked out first.'],
  ['Check each marking point', 'This laptop', 'Uses the cloud-drafted "look for" phrases; every suggestion must quote the answer.'],
  ['Worked solutions + illustrations', 'Cloud', 'Each question, its key and marking points: public material. Figures are sanitised and shown as images only.'],
  ['Red-pen feedback on a sheet', 'This laptop', 'Uses the child’s answer, so it runs on-device. Quotes are checked against the answer; marks impact comes from your marks.'],
  ['Lesson plan / reteach', 'Cloud', 'Only concept names, common mistakes and class-level percentages (groups of 5+, rounded to 10%). Checked by code before sending.'],
];

export function AIPage() {
  const { log } = useAIState();
  const recent = [...log].reverse().slice(0, 12);
  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Hybrid AI</p>
          <h1>Where AI runs</h1>
          <p className="muted">Gemini Nano in Chrome for children’s work. Gemini in the cloud for public material. No silent fallback.</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="card pad-lg">
          <table className="t">
            <thead>
              <tr>
                <th>Task</th>
                <th>Runs on</th>
                <th>Why</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([t, w, why]) => (
                <tr key={t}>
                  <td style={{ fontWeight: 600 }}>{t}</td>
                  <td>
                    <span className={`badge ${w === 'Cloud' ? 'badge-cloud' : 'badge-device'}`}>{w}</span>
                  </td>
                  <td className="muted small">{why}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ marginTop: 14 }}>
            If this laptop cannot run Gemini Nano, RedPen asks before sending an answer image to the cloud, and shows exactly the
            image that would be sent (name area blacked out).
          </p>
        </div>
        <AvailabilityPanel />
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h3>Recent AI calls</h3>
          <span className="muted small">Purpose, where it ran and how long it took. No content is logged.</span>
        </div>
        {recent.length === 0 ? (
          <p className="muted small">No AI calls yet.</p>
        ) : (
          <table className="t">
            <tbody>
              {recent.map((e, i) => (
                <tr key={i}>
                  <td>{new Date(e.at).toLocaleTimeString()}</td>
                  <td>{e.purpose}</td>
                  <td>
                    <span className={`badge ${e.where === 'device' ? 'badge-device' : e.where === 'cloud' ? 'badge-cloud' : 'badge-red'}`}>
                      {e.where === 'device' ? 'On this laptop' : e.where === 'cloud' ? 'Cloud' : 'Failed'}
                    </span>
                  </td>
                  <td>{(e.latencyMs / 1000).toFixed(1)} s</td>
                  <td>{e.valid ? '' : <span className="badge badge-warn">invalid output</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
