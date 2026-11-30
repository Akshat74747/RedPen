import { useEffect, useRef } from 'react';

/**
 * Shown when student data cannot be processed on this laptop (plan 7.3).
 * The cloud is used only after an explicit "Yes", and only with the masked image.
 */
export function ConsentDialog({
  open,
  previewDataUrl,
  onYes,
  onNo,
}: {
  open: boolean;
  previewDataUrl?: string;
  onYes: () => void;
  onNo: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onNo(); }}>
      <h2>Send this answer to the cloud?</h2>
      <p className="muted" style={{ margin: '10px 0 14px' }}>
        This laptop can't read answers privately right now. Send the cropped answer region (no name area) to Google's
        cloud model? It is not stored by RedPen.
      </p>
      {previewDataUrl && (
        <figure>
          <img src={previewDataUrl} alt="Exactly what would be sent: the answer with the name area blacked out" />
          <figcaption>This exact image is what would be sent. The name area is blacked out.</figcaption>
        </figure>
      )}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
        <button className="ghost" onClick={onNo}>No, I'll type it</button>
        <button onClick={onYes}>Yes, send this image</button>
      </div>
    </dialog>
  );
}
