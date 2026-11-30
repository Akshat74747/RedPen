// Deterministic cue matching: find where an answer expresses one of a point's lookFor phrases.
// Returns the student's own words (a substring of the answer by construction), or undefined.
// Pure and deterministic; used as a hint for the on-device model, never as a mark on its own.

const STOP = new Set(
  'a an the of to in on for and or is are was were be been it its this that these those with by as at from into than then so such can could will would should may might do does did has have had not no but if their there they them we you he she his her our your which who what when where how why also very more most some any each all both one two'.split(' '),
);

/** Crude stem: lowercase, unify British/American -ise/-ize, strip common endings. */
export function stem(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  w = w.replace(/is(e|ed|es|ing|ation)$/, 'iz$1');
  for (const suf of ['ations', 'ation', 'ings', 'ing', 'ies', 'ied', 'ers', 'er', 'es', 'ed', 'ly', 's']) {
    if (w.length > suf.length + 3 && w.endsWith(suf)) {
      w = w.slice(0, -suf.length);
      break;
    }
  }
  return w.replace(/e$/, '');
}

function contentStems(text: string): string[] {
  return text
    .split(/[^A-Za-z0-9]+/)
    .filter((t) => t && !STOP.has(t.toLowerCase()) && (t.length >= 3 || /\d/.test(t)))
    .map(stem);
}

export interface CueHit {
  cue: string;
  snippet: string;
  coverage: number; // share of the cue's content words found
}

/**
 * Best cue match in the answer. A cue matches when at least 70% of its content words (all of them for
 * cues with one or two content words) appear within a short window of the answer.
 */
export function findCue(answer: string, cues: string[] | undefined): CueHit | undefined {
  if (!cues?.length || !answer.trim()) return undefined;
  const raw = answer.split(/\s+/).filter(Boolean);
  const stems = raw.map((t) => stem(t));
  let best: CueHit | undefined;
  for (const cue of cues) {
    const need = [...new Set(contentStems(cue))];
    if (!need.length) continue;
    const required = need.length <= 2 ? need.length : Math.ceil(need.length * 0.7);
    const maxWin = need.length * 3 + 2;
    for (let i = 0; i < stems.length; i++) {
      if (!need.includes(stems[i])) continue;
      const found = new Set<string>();
      for (let j = i; j < Math.min(stems.length, i + maxWin); j++) {
        if (need.includes(stems[j])) found.add(stems[j]);
        if (found.size >= required) {
          const coverage = found.size / need.length;
          const snippet = raw.slice(i, j + 1).join(' ').replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
          if (!best || coverage > best.coverage || (coverage === best.coverage && snippet.length < best.snippet.length)) {
            best = { cue, snippet, coverage };
          }
          break;
        }
      }
    }
  }
  return best;
}
