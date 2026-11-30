import { useRef, useState } from 'react';
import type { RelRect } from '../shared/image';
import { useObjectUrl } from '../shared/hooks';

/** Drag on the first page to mark the name / roll area. It is blacked out before any model sees the page. */
export function HeaderBoxEditor({ page, box, onChange }: { page: Blob; box?: RelRect; onChange: (b: RelRect) => void }) {
  const url = useObjectUrl(page);
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const rel = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const shown: RelRect | undefined = drag
    ? { x: Math.min(drag.x0, drag.x1), y: Math.min(drag.y0, drag.y1), w: Math.abs(drag.x1 - drag.x0), h: Math.abs(drag.y1 - drag.y0) }
    : box;

  return (
    <div
      ref={ref}
      style={{ position: 'relative', userSelect: 'none', cursor: 'crosshair', borderRadius: 10, overflow: 'hidden', boxShadow: '0 0 0 1px var(--line)' }}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        const p = rel(e);
        setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      }}
      onPointerMove={(e) => drag && setDrag({ ...drag, x1: rel(e).x, y1: rel(e).y })}
      onPointerUp={() => {
        if (drag && shown && shown.w > 0.02 && shown.h > 0.01) onChange(shown);
        setDrag(null);
      }}
    >
      {url && <img src={url} alt="First page of an answer sheet" style={{ width: '100%', display: 'block', pointerEvents: 'none' }} />}
      {shown && (
        <div
          style={{
            position: 'absolute',
            left: `${shown.x * 100}%`,
            top: `${shown.y * 100}%`,
            width: `${shown.w * 100}%`,
            height: `${shown.h * 100}%`,
            background: 'rgba(10, 10, 10, 0.82)',
            outline: '2px solid var(--red)',
            display: 'grid',
            placeItems: 'center',
            color: '#fff',
            fontSize: '0.8rem',
            fontWeight: 600,
          }}
        >
          Hidden from AI
        </div>
      )}
    </div>
  );
}
