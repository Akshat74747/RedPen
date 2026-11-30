import { useEffect, useState } from 'react';
import { getNanoStatus, type NanoStatus } from '../../ai/availability';
import { useAIState } from '../shared/useAI';
import { BrandMark, Icon } from '../shared/Icon';

const STATUS: Record<NanoStatus, { label: string; cls: string }> = {
  available: { label: 'On-device AI ready', cls: 'badge-device' },
  downloadable: { label: 'On-device AI: not prepared', cls: 'badge-warn' },
  downloading: { label: 'On-device AI downloading', cls: 'badge-warn' },
  unavailable: { label: 'No on-device AI here', cls: 'badge-red' },
  unsupported: { label: 'No on-device AI here', cls: 'badge-red' },
};

export function Sidebar({ route }: { route: string[] }) {
  const [nano, setNano] = useState<NanoStatus | null>(null);
  const { last, forceCloud } = useAIState();
  useEffect(() => {
    getNanoStatus().then(setNano);
    const t = setInterval(() => getNanoStatus().then(setNano), 15000);
    return () => clearInterval(t);
  }, []);
  const is = (p: string) => (route[0] ?? '') === p;
  return (
    <aside className="sidebar">
      <a href="#/" className="brand" title="RedPen home">
        <BrandMark />
        <span>
          RedPen
          <small>Hybrid AI marking</small>
        </span>
      </a>
      <a href="#/tests" className={`nav-item ${(is('tests') && route[1] !== 'new') || is('test') ? 'active' : ''}`}>
        <Icon name="tests" /> Tests
      </a>
      <a href="#/tests/new" className={`nav-item ${is('tests') && route[1] === 'new' ? 'active' : ''}`}>
        <Icon name="plus" /> New test
      </a>
      <a href="#/students" className={`nav-item ${is('students') || is('student') ? 'active' : ''}`}>
        <Icon name="students" /> Students
      </a>
      <a href="#/school" className={`nav-item ${is('school') ? 'active' : ''}`}>
        <Icon name="school" /> School
      </a>
      <a href="#/ai" className={`nav-item ${is('ai') ? 'active' : ''}`}>
        <Icon name="chip" /> Where AI runs
      </a>
      {import.meta.env.DEV && (
        <>
          <p className="eyebrow nav-section">Developer</p>
          <a href="#/eval" className={`nav-item ${is('eval') ? 'active' : ''}`}>
            <Icon name="flask" /> Evaluation
          </a>
          <a href="#/spike" className={`nav-item ${is('spike') ? 'active' : ''}`}>
            <Icon name="pen" /> Spike
          </a>
        </>
      )}
      <div className="sidebar-foot stack-sm">
        <div className="card flat" style={{ padding: '12px 14px' }}>
          <div className="stack-sm">
            {nano && <span className={`badge ${STATUS[nano].cls}`}>{STATUS[nano].label}</span>}
            {forceCloud && <span className="badge badge-cloud">Force cloud is on</span>}
            <p className="tiny muted">
              {last
                ? `Last AI call: ${last.purpose}, ${last.where === 'device' ? 'on this laptop' : last.where === 'cloud' ? 'cloud' : 'failed'}, ${(last.latencyMs / 1000).toFixed(1)} s`
                : 'Children’s answers are read on this laptop.'}
            </p>
            <a className="tiny" href="#/ai">Details →</a>
          </div>
        </div>
      </div>
    </aside>
  );
}
