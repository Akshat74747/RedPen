// The answer-sheet photo with red-pen marks: a tick, cross or circled part-mark beside each answer,
// a feedback dot where marks were lost, and the circled total on page 1. Marks can be dragged.
import { useRef, useState } from 'react';
import { penNumber, markKind, type Pin } from '../../core/sheetMarks';
import { useObjectUrl } from '../shared/hooks';

export interface SheetMark {
  key: string; // qNo, or "total"
  label: string; // "Q21"
  got: number;
  max: number;
  hasNote: boolean;
  pin: Pin;
}

function MarkGlyph({ m }: { m: SheetMark }) {
  if (m.key === 'total')
    return (
      <span className="ring">
        {penNumber(m.got)}
        <small>{m.max}</small>
      </span>
    );
  const k = markKind(m.got, m.max);
  return (
    <>
      <span className="sym">{k === 'tick' ? '✓' : k === 'cross' ? '✗' : '✓'}</span>
      {(k !== 'tick' || m.max > 1) && <span className="ring">{penNumber(m.got)}</span>}
      {m.hasNote && <span className="note-dot">!</span>}
    </>
  );
}

export function SheetPage({
  blob,
  marks,
  ink,
  selected,
  onSelect,
  onMove,
}: {
  blob: Blob;
  marks: SheetMark[];
  ink: boolean;
  selected?: string;
  onSelect?: (key: string) => void;
  onMove?: (key: string, pin: Pin) => void;
}) {
  const url = useObjectUrl(blob);
  const wrap = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ key: string; x: number; y: number; moved: boolean } | null>(null);

  function rel(e: React.PointerEvent) {
    const r = wrap.current!.getBoundingClientRect();
    return { x: Math.min(0.98, Math.max(0.02, (e.clientX - r.left) / r.width)), y: Math.min(0.98, Math.max(0.02, (e.clientY - r.top) / r.height)) };
  }

  return (
    <div
      ref={wrap}
      className="sheet-wrap"
      onPointerMove={(e) => {
        if (!drag || !onMove) return;
        const p = rel(e);
        setDrag({ ...drag, ...p, moved: true });
      }}
      onPointerUp={() => {
        if (drag?.moved && onMove) {
          const m = marks.find((x) => x.key === drag.key)!;
          onMove(drag.key, { page: m.pin.page, x: drag.x, y: drag.y });
        } else if (drag) onSelect?.(drag.key);
        setDrag(null);
      }}
      onPointerLeave={() => setDrag(null)}
    >
      {url && <img src={url} alt="Answer sheet page" draggable={false} />}
      {ink &&
        marks.map((m) => {
          const pos = drag?.key === m.key && drag.moved ? drag : m.pin;
          return (
            <div
              key={m.key}
              className={`pin ${m.key === 'total' ? 'total' : ''} ${selected === m.key ? 'sel' : ''}`}
              style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }}
              title={m.key === 'total' ? 'Total' : `${m.label}: ${m.got}/${m.max} (drag to move)`}
              onPointerDown={(e) => {
                e.preventDefault();
                (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                setDrag({ key: m.key, x: m.pin.x, y: m.pin.y, moved: false });
              }}
            >
              <MarkGlyph m={m} />
            </div>
          );
        })}
    </div>
  );
}
