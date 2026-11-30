import { describe, expect, it } from 'vitest';
import { splitAnswers } from '../src/core/splitter';

describe('splitAnswers', () => {
  const qNos = ['1', '2', '3', '4', '4a'];

  it('splits by common label styles', () => {
    const r = splitAnswers(
      ['Name area', 'Q1 Force is a push or pull', 'its unit is newton', 'Ans 2) F = ma', '3. 4 x 7 = 21', 'Q.4 (a) first part'],
      qNos,
    );
    expect(r.unassigned).toEqual(['Name area']);
    expect(r.byQuestion['1']).toEqual(['Force is a push or pull', 'its unit is newton']);
    expect(r.byQuestion['2']).toEqual(['F = ma']);
    expect(r.byQuestion['3']).toEqual(['4 x 7 = 21']);
    expect(r.byQuestion['4a']).toEqual(['first part']);
  });

  it('does not split on decimals, numbers in text, or unknown questions', () => {
    const r = splitAnswers(['Q1', '3.5 N is the force', '4 apples', '9. not in scheme'], qNos);
    expect(r.byQuestion['1']).toEqual(['3.5 N is the force', '4 apples', '9. not in scheme']);
    expect(r.byQuestion['3']).toBeUndefined();
  });

  it('accepts labels without a dot when an answer clearly starts', () => {
    const r = splitAnswers(['1. B', '2 C', '3 List out two uses', 'banking', '4 apples were sold'], qNos);
    expect(r.byQuestion['1']).toEqual(['B']);
    expect(r.byQuestion['2']).toEqual(['C']);
    expect(r.byQuestion['3']).toEqual(['List out two uses', 'banking', '4 apples were sold']);
  });

  it('assigns everything to the only question when there are no labels', () => {
    expect(splitAnswers(['a', 'b'], ['7']).byQuestion['7']).toEqual(['a', 'b']);
  });

  it('continues a question across pages', () => {
    expect(splitAnswers(['more text'], qNos, '2').byQuestion['2']).toEqual(['more text']);
  });
});

describe('real-sheet label styles', () => {
  const q = Array.from({ length: 35 }, (_, i) => String(i + 1));
  it('handles slash labels, ")." labels and two-column MCQ lines', () => {
    const r = splitAnswers(['1/ C 11/. B', '2/. D 12/. C', '3). D', '21/. Supervised learning uses labels'], q);
    expect(r.byQuestion['1']).toEqual(['C']);
    expect(r.byQuestion['11']).toEqual(['B']);
    expect(r.byQuestion['12']).toEqual(['C']);
    expect(r.byQuestion['3']).toEqual(['D']);
    expect(r.byQuestion['21']).toEqual(['Supervised learning uses labels']);
  });
  it('handles Q-prefixed two-column lines and middle-dot labels', () => {
    const r = splitAnswers(['Q2· C Q12· D', 'Q21· Learning from labelled examples'], q);
    expect(r.byQuestion['2']).toEqual(['C']);
    expect(r.byQuestion['12']).toEqual(['D']);
    expect(r.byQuestion['21']).toEqual(['Learning from labelled examples']);
  });
  it('handles comma and hyphen labels but not subtraction', () => {
    const r = splitAnswers(['1 - A', '2- C', '21, Supervised learning', '3 - 2 = 1 so done'], q);
    expect(r.byQuestion['1']).toEqual(['A']);
    expect(r.byQuestion['2']).toEqual(['C']);
    expect(r.byQuestion['21']).toEqual(['Supervised learning', '3 - 2 = 1 so done']);
  });
});
