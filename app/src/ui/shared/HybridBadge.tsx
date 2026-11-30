import type { Where } from '../../ai/hybrid';

/** "On this laptop · 4.2 s" or "Cloud · question paper only". */
export function HybridBadge({ where, latencyMs, cloudLabel }: { where: Where; latencyMs?: number; cloudLabel?: string }) {
  const secs = latencyMs !== undefined ? ` · ${(latencyMs / 1000).toFixed(1)} s` : '';
  return where === 'device' ? (
    <span className="badge badge-device" title="Ran on Gemini Nano in this browser. Nothing left the laptop.">
      On this laptop{secs}
    </span>
  ) : (
    <span className="badge badge-cloud" title="Ran on Gemini in the cloud via Firebase AI Logic.">
      Cloud · {cloudLabel ?? 'public material only'}{secs}
    </span>
  );
}
