// Print-to-PDF for one region (lesson plan, marked answer sheet). The region is rendered into a
// body-level .print-root; while printing, the app root is hidden. Nothing leaves the device.
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function PrintPortal({ children }: { children: ReactNode }) {
  const [el] = useState(() => {
    const d = document.createElement('div');
    d.className = 'print-root';
    return d;
  });
  useEffect(() => {
    document.body.appendChild(el);
    return () => {
      el.remove();
    };
  }, [el]);
  return createPortal(children, el);
}

/** Print only the mounted PrintPortal content. Images inside must have loaded. */
export async function printRegion(title?: string) {
  const prevTitle = document.title;
  if (title) document.title = title;
  document.body.classList.add('printing');
  const imgs = [...document.querySelectorAll<HTMLImageElement>('.print-root img')];
  await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => ((i.onload = r), (i.onerror = r))))));
  window.print();
  document.body.classList.remove('printing');
  document.title = prevTitle;
}
