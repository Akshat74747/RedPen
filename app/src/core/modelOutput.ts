// Robustness for small-model output (Gemini Nano), measured on real sheets:
//  - transcription sometimes returns a whole page as ONE line containing literal "\n" sequences;
//  - classification often fails to echo long point ids like "q21p1" back exactly.

/** Page footers seen on real and synthetic sheets: "Page 1", "1/ total 3", "2 / total 3", "(1)/3". */
const FOOTER = /^(?:page\s*\(?\d+\)?(?:\s*(?:of|\/)\s*\d+)?|\(?\d+\)?\s*\/\s*total\s*\d*|\(\d+\)\s*\/\s*\d+|\d+\s*\/\s*\d+)\.?$/i;

/** Split lines on real and literal "\n", trim, drop empties and page footers. */
export function normalizeLines(lines: string[]): string[] {
  return lines
    .flatMap((l) => l.split(/\\n|\r?\n/))
    .map((l) => l.trim())
    .filter((l) => l && !FOOTER.test(l));
}

/** Short ids for the prompt: p1, p2, ... (and m1, m2, ... for mistakes within a point). */
export function localIds<P extends { id: string; mixups: { id: string }[] }>(points: P[]) {
  const toGlobal = new Map<string, string>();
  const mixToGlobal = new Map<string, Map<string, string>>();
  const local = points.map((p, i) => {
    const pid = `p${i + 1}`;
    toGlobal.set(pid, p.id);
    const mm = new Map<string, string>();
    const mixups = p.mixups.map((m, j) => {
      mm.set(`m${j + 1}`, m.id);
      return { ...m, id: `m${j + 1}` };
    });
    mixToGlobal.set(p.id, mm);
    return { ...p, id: pid, mixups };
  });

  /** Map a model-returned id ("p1", "P1", "1", or the original global id) back to the global id. */
  const pointId = (raw: string): string | undefined => {
    const s = String(raw).trim();
    if (points.some((p) => p.id === s)) return s;
    const m = /^p?\s*(\d+)$/i.exec(s);
    return m ? toGlobal.get(`p${m[1]}`) : undefined;
  };
  const mixupId = (globalPointId: string, raw?: string): string | undefined => {
    if (!raw) return undefined;
    const s = String(raw).trim();
    const mm = mixToGlobal.get(globalPointId);
    if (!mm) return undefined;
    if ([...mm.values()].includes(s)) return s;
    const m = /^m?\s*(\d+)$/i.exec(s);
    return m ? mm.get(`m${m[1]}`) : undefined;
  };
  return { local, pointId, mixupId };
}

/** Map raw results that used local ids back to global point / mixup ids. Unknown ids are dropped. */
export function remapResults<R extends { pointId: string; mixupId?: string }>(
  raw: R[],
  ids: ReturnType<typeof localIds>,
): R[] {
  const out: R[] = [];
  for (const r of raw) {
    const pid = ids.pointId(r.pointId);
    if (!pid) continue;
    out.push({ ...r, pointId: pid, mixupId: ids.mixupId(pid, r.mixupId) ?? r.mixupId });
  }
  return out;
}
