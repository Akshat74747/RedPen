import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chunkPaper, splitPaper } from '../src/core/paperSplit';

const paper = readFileSync(join(__dirname, '..', '..', 'demo', 'paper', 'question-paper.txt'), 'utf8');

describe('splitPaper', () => {
  it('finds all 35 questions with their options and sections', () => {
    const { questions } = splitPaper(paper);
    expect(questions.map((q) => q.qNo)).toEqual(Array.from({ length: 35 }, (_, i) => String(i + 1)));
    expect(questions[0].text.split('\n')).toHaveLength(5); // question + 4 options
    expect(questions[0].section).toMatch(/1 mark each/);
    expect(questions[34].section).toMatch(/2 marks each/);
  });
});

describe('chunkPaper', () => {
  it('covers every question exactly once and keeps section headers', () => {
    const chunks = chunkPaper(paper, 9);
    expect(chunks.flatMap((c) => c.qNos)).toEqual(Array.from({ length: 35 }, (_, i) => String(i + 1)));
    expect(chunks).toHaveLength(4);
    for (const c of chunks) expect(c.text).toMatch(/marks? each/);
  });
});
