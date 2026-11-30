import { describe, expect, it } from 'vitest';
import { mcqLetter } from '../src/eval/pipeline';

describe('mcqLetter', () => {
  it('reads the chosen option in common styles', () => {
    expect(mcqLetter('B')).toBe('B');
    expect(mcqLetter('D, All of the mentioned')).toBe('D');
    expect(mcqLetter('B. a real number')).toBe('B');
    expect(mcqLetter('D B')).toBe('B'); // corrected answer: last letter wins
    expect(mcqLetter('Θ D')).toBe('D');
    expect(mcqLetter(', C.')).toBe('C');
    expect(mcqLetter('c')).toBe('C');
    expect(mcqLetter('A, Decision tree.')).toBe('A');
    expect(mcqLetter('')).toBeUndefined();
  });
});
