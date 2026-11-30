// Split a question paper into chunks of questions for parallel scheme drafting.
// Each chunk keeps the title and the section header (e.g. "Part II: Short answers (2 marks each)")
// that applies to its questions, so the model still sees mark values and instructions.

export interface PaperQuestion {
  qNo: string;
  text: string; // question line plus its options / continuation lines
  section: string; // nearest section header text above it
}

const Q_LINE = /^\s*(?:Q\.?\s*)?(\d{1,2})\s*[.)]\s+\S/;
const OPTION = /^\s*\(?[A-Da-d]\s*[.)]\s+\S/;

export function splitPaper(text: string): { title: string; questions: PaperQuestion[] } {
  const lines = text.split(/\r?\n/);
  const questions: PaperQuestion[] = [];
  const titleLines: string[] = [];
  let section = '';
  let cur: PaperQuestion | null = null;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const q = Q_LINE.exec(line);
    if (q) {
      cur = { qNo: q[1], text: line.trim(), section };
      questions.push(cur);
      continue;
    }
    if (cur && (OPTION.test(line) || /^\s{2,}/.test(raw))) {
      cur.text += `\n${line.trim()}`;
      continue;
    }
    // A non-question, non-option line: a title or a section header.
    if (questions.length === 0 && !section) titleLines.push(line.trim());
    section = line.trim();
    cur = null;
  }
  return { title: titleLines.join(' '), questions };
}

/** Chunks of at most `size` questions, each rendered back to text with its title and section headers. */
export function chunkPaper(text: string, size = 9): { qNos: string[]; text: string }[] {
  const { title, questions } = splitPaper(text);
  if (questions.length === 0) return [{ qNos: [], text }];
  const chunks: { qNos: string[]; text: string }[] = [];
  for (let i = 0; i < questions.length; i += size) {
    const group = questions.slice(i, i + size);
    const parts: string[] = title ? [title] : [];
    let lastSection = '';
    for (const q of group) {
      if (q.section && q.section !== lastSection && q.section !== title) {
        parts.push('', q.section);
        lastSection = q.section;
      }
      parts.push(q.text);
    }
    chunks.push({ qNos: group.map((q) => q.qNo), text: parts.join('\n') });
  }
  return chunks;
}
