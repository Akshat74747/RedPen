import { useCallback, useEffect, useState } from 'react';
import { getNanoStatus, NANO_STATUS_LABEL, type NanoStatus } from '../../ai/availability';
import { prepareDeviceModel, setForceCloud } from '../../ai/hybrid';
import { firebaseConfigured } from '../../data/firebase';
import { useAIState } from './useAI';

export function AvailabilityPanel() {
  const [status, setStatus] = useState<NanoStatus | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [prepError, setPrepError] = useState<string | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const { last, forceCloud } = useAIState();

  const refresh = useCallback(() => {
    getNanoStatus().then(setStatus);
  }, []);

  useEffect(() => {
    refresh();
    const on = () => setOnline(navigator.onLine);
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', on);
    };
  }, [refresh]);

  async function prepare() {
    setPrepError(null);
    setProgress(0);
    try {
      await prepareDeviceModel((p) => setProgress(p));
      setProgress(1);
    } catch (e) {
      setPrepError(String(e));
      setProgress(null);
    }
    refresh();
  }

  return (
    <aside className="card pad-lg stack-sm">
      <h3>This laptop</h3>
      <dl className="stack-sm" style={{ margin: 0 }}>
        <dt className="tiny muted">On-device model (Gemini Nano)</dt>
        <dd style={{ margin: 0, fontWeight: 600, color: status === 'available' ? 'var(--green)' : 'var(--amber)' }}>{status ? NANO_STATUS_LABEL[status] : 'Checking…'}</dd>
        <dt className="tiny muted">Cloud model</dt>
        <dd style={{ margin: 0, fontWeight: 600, color: online && firebaseConfigured ? 'var(--green)' : 'var(--amber)' }}>
          {!firebaseConfigured ? 'Firebase not configured' : online ? 'Reachable' : 'Offline'}
        </dd>
        <dt className="tiny muted">Last AI call</dt>
        <dd style={{ margin: 0, fontWeight: 600 }}>
          {last
            ? `${last.purpose} · ${last.where === 'device' ? 'on this laptop' : last.where === 'cloud' ? 'cloud' : 'failed'} · ${(last.latencyMs / 1000).toFixed(1)} s${last.valid ? '' : ' · invalid'}`
            : 'None yet'}
        </dd>
      </dl>
      {status !== 'unsupported' && status !== 'unavailable' && firebaseConfigured && (
        <button className="primary" onClick={prepare} disabled={progress !== null && progress < 1}>
          {progress === null ? 'Prepare on-device model' : progress < 1 ? `Preparing… ${Math.round(progress * 100)}%` : 'Model ready'}
        </button>
      )}
      {prepError && <p className="error small">{prepError}</p>}
      <label className="toggle">
        <input type="checkbox" checked={forceCloud} onChange={(e) => setForceCloud(e.target.checked)} />
        Force cloud (dev). Student data still asks for consent.
      </label>
    </aside>
  );
}
