import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { findCue, stem } from '../src/core/cues';
import { evidenceInTranscript } from '../src/core/verifier';

describe('stem', () => {
  it('unifies spelling variants and endings', () => {
    expect(stem('memorised')).toBe(stem('memorized'));
    expect(stem('generalise')).toBe(stem('generalizes'));
    expect(stem('clusters')).toBe(stem('cluster'));
  });
});

describe('findCue', () => {
  const answer = 'The model is overfitting. It has memorised the training data, so it cannot generalise to new test data.';
  it('finds a paraphrased cue and returns the student words', () => {
    const hit = findCue(answer, ['memorized the training data', 'fails to generalize']);
    expect(hit?.snippet).toBe('memorised the training data');
    expect(answer.includes(hit!.snippet)).toBe(true);
  });
  it('does not match unrelated text', () => {
    expect(findCue('K is the number of neighbours.', ['number of clusters'])).toBeUndefined();
    expect(findCue('', ['anything'])).toBeUndefined();
  });

  it('property: any snippet returned passes the evidence verifier', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom('data', 'model', 'training', 'clusters', 'number', 'the', 'of', 'labelled', 'output', 'test'), { minLength: 3, maxLength: 30 }),
        fc.array(fc.constantFrom('number of clusters', 'labelled data', 'training data', 'known output'), { minLength: 1, maxLength: 3 }),
        (words, cues) => {
          const text = words.join(' ');
          const hit = findCue(text, cues);
          return !hit || evidenceInTranscript(hit.snippet, text);
        },
      ),
    );
  });
});
