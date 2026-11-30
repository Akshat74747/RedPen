// Split a page transcript into answers by question labels (plan 7.3).
// Labels count only at the start of a line and only if the number is in the scheme:
//   "Q4", "Q.4", "Question 4", "Ans 4", "Ans. 4", "Answer 4"  (terminator optional)
//   "4.", "4)", "4:", "4 )" , "(4)"                          (bare number needs a terminator)
// Sub-parts: "4a", "4(a)", "4 (a)" map to qNo "4a" if the scheme has it, else to "4".

export interface SplitResult {
  byQuestion: Record<string, string[]>;
  unassigned: string[];
}

export function normQNo(q: string): string {
  return q.toLowerCase().replace(/[^0-9a-z]/g, '').replace(/^q/, '');
}

// (?!\d) after the terminator: "3.5 N" is a decimal, not label 3.
const PREFIXED = /^\s*(?:q(?:uestion)?|ans(?:wer)?)\s*\.?\s*(?:no\.?\s*)?(\d{1,2})(?![\d.]\d)\s*(?:\(?\s*([a-h])\s*\))?\s*(?:[.):\-](?!\d))?\s*(.*)$/i;
// Terminators seen on real sheets: "4.", "4)", "4:", "4/", "4/.", "4)."
const BARE = /^\s*\(?\s*(\d{1,2})\s*(?:\(?\s*([a-h])\s*\))?\s*[.):/](?:\s*[.,])?(?!\d)\s*(.*)$/;
// Students often skip the dot: "25 List out ..." or "20 C". Accept a bare number with no terminator only
// when what follows is clearly an answer start: a capitalised word, or a lone option letter.
// "4 apples", "10 kg" and "3 x 4 = 12" (lowercase / symbols) never count as labels.
const LOOSE = /^\s*(\d{1,2})\s+((?:[A-D])\s*$|[A-Z][a-z].*$)/;

// "21, Supervised ..." and "1 - A" / "23- Regression": comma or hyphen labels. Not when a digit follows,
// so "3 - 2 = 1" stays arithmetic.
const COMMA_DASH = /^\s*(\d{1,2})\s*()[,\-–](?!\s*\d)\s*(.*)$/;

/** Some hands (and fonts) write the dot as a raised middle dot: "Q2· C". */
const midDot = (s: string) => s.replace(/[·∙⋅]/g, '.');

export function parseLabel(rawLine: string, known: ReadonlySet<string>): { qNo: string; rest: string } | null {
  const line = midDot(rawLine);
  const loose = LOOSE.exec(line);
  const m =
    PREFIXED.exec(line) ?? BARE.exec(line) ?? COMMA_DASH.exec(line) ?? (loose ? [loose[0], loose[1], undefined, loose[2]] : null);
  if (!m) return null;
  const num = m[1];
  const sub = m[2]?.toLowerCase();
  if (sub && known.has(num + sub)) return { qNo: num + sub, rest: m[3] ?? '' };
  if (known.has(num)) {
    const rest = sub ? `(${sub}) ${m[3] ?? ''}`.trim() : (m[3] ?? '');
    return { qNo: num, rest };
  }
  return null;
}

/** "1/ C 11/. B" or "Q2. C Q12. D": two multiple-choice answers written side by side on one line. */
export function splitColumns(line: string): string[] {
  return midDot(line)
    .split(/\s+(?=(?:Q\.?\s*)?\d{1,2}\s*[.)/]\.?\s*[A-D](?:[\s.,]|$))/i)
    .filter((x) => x.trim());
}

/**
 * @param lines   transcript lines of one page (or several pages concatenated in order)
 * @param qNos    question numbers in the scheme (any format; compared normalized)
 * @param carryIn question the previous page ended on, so a continuation page keeps going
 */
export function splitAnswers(lines: string[], qNos: string[], carryIn?: string): SplitResult {
  const canon = new Map(qNos.map((q) => [normQNo(q), q]));
  const known = new Set(canon.keys());
  const byQuestion: Record<string, string[]> = {};
  const unassigned: string[] = [];
  let current: string | undefined = carryIn && known.has(normQNo(carryIn)) ? canon.get(normQNo(carryIn)) : undefined;
  let sawLabel = false;

  for (const line of lines.flatMap(splitColumns)) {
    const label = parseLabel(line, known);
    if (label) {
      sawLabel = true;
      current = canon.get(label.qNo)!;
      byQuestion[current] ??= [];
      if (label.rest.trim()) byQuestion[current].push(label.rest.trim());
      continue;
    }
    if (current) (byQuestion[current] ??= []).push(line);
    else unassigned.push(line);
  }

  // One-question scheme with no labels at all: everything belongs to it.
  if (!sawLabel && !current && qNos.length === 1 && unassigned.length) {
    byQuestion[qNos[0]] = unassigned.splice(0);
  }
  return { byQuestion, unassigned };
}
