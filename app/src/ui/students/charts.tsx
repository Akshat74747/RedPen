// Small, dependency-free charts for the student profile.
// Colour follows the subject (fixed order by the class's sorted subject list), never its rank.
import { useState } from 'react';

// Validated categorical order (blue, orange, aqua, yellow, magenta, green, violet, red).
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const TRACK = '#efefef';

export function subjectColors(subjects: string[]): Record<string, string> {
  const sorted = [...new Set(subjects)].sort((a, b) => a.localeCompare(b));
  return Object.fromEntries(sorted.map((s, i) => [s, SERIES[i] ?? '#8a8a8a']));
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/**
 * Concentric rings: one per subject, each filled to that subject's average (against 100%).
 * The overall average sits in the centre. Every ring is also listed, labelled, in a MeterList.
 */
export function SubjectRings({
  rings,
  overall,
  size = 260,
  caption = 'average',
}: {
  rings: { label: string; pct: number; color: string }[];
  overall: number;
  size?: number;
  caption?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const stroke = Math.max(8, Math.min(14, Math.floor(48 / Math.max(rings.length, 1))));
  const gap = 4;
  const c = size / 2;
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Average ${pct(overall)}; ${rings.map((r) => `${r.label} ${pct(r.pct)}`).join(', ')}`}>
        {rings.map((r, i) => {
          const rad = c - stroke / 2 - i * (stroke + gap) - 2;
          const len = 2 * Math.PI * rad;
          const v = Math.max(0, Math.min(1, r.pct));
          const dim = hover !== null && hover !== i;
          return (
            <g key={r.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: 'default' }}>
              <circle cx={c} cy={c} r={rad} fill="none" stroke={TRACK} strokeWidth={stroke} />
              <circle
                cx={c}
                cy={c}
                r={rad}
                fill="none"
                stroke={r.color}
                strokeOpacity={dim ? 0.35 : 1}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={`${Math.max(0.001, v * len - 0.01)} ${len}`}
                transform={`rotate(-90 ${c} ${c})`}
                style={{ transition: 'stroke-dasharray 600ms ease, stroke-opacity 150ms' }}
              />
              {/* wide invisible hit target */}
              <circle cx={c} cy={c} r={rad} fill="none" stroke="transparent" strokeWidth={stroke + gap} />
            </g>
          );
        })}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}>
        <div>
          {hover !== null ? (
            <>
              <div style={{ fontSize: size * 0.15, fontWeight: 700, lineHeight: 1 }}>{pct(rings[hover].pct)}</div>
              <div className="tiny muted" style={{ marginTop: 4, maxWidth: size * 0.45 }}>
                {rings[hover].label}
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: size * 0.15, fontWeight: 700, lineHeight: 1, color: 'var(--ink)' }}>
                {pct(overall)}
              </div>
              <div className="tiny muted" style={{ marginTop: 4 }}>{caption}</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** One labelled meter: name, bar against 100%, optional class-average tick, value. */
export function Meter({
  label,
  value,
  color = 'var(--blue)',
  compare,
  sub,
  swatch,
}: {
  label: React.ReactNode;
  value: number;
  color?: string;
  compare?: number | null;
  sub?: React.ReactNode;
  swatch?: string;
}) {
  const diff = compare !== null && compare !== undefined ? Math.round((value - compare) * 100) : null;
  return (
    <div className={`meter-row ${label === '' ? 'compact' : ''}`} title={compare !== null && compare !== undefined ? `Class average ${pct(compare)}` : undefined}>
      {label !== '' && (
      <div className="meter-name">
        {swatch && <span className="swatch" style={{ background: swatch }} />}
        <span>{label}</span>
        {sub && <span className="tiny muted"> {sub}</span>}
      </div>
      )}
      <div className="meter-track">
        <span className="meter-fill" style={{ width: pct(Math.max(0.01, Math.min(1, value))), background: color }} />
        {compare !== null && compare !== undefined && <span className="meter-tick" style={{ left: pct(Math.min(1, compare)) }} />}
      </div>
      <div className="meter-val">
        <b>{pct(value)}</b>
        {diff !== null && (
          <span className={`tiny ${diff >= 0 ? 'up' : 'down'}`}>
            {' '}
            {diff >= 0 ? '▲' : '▼'} {Math.abs(diff)}
          </span>
        )}
      </div>
    </div>
  );
}
