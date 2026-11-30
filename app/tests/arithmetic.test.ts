import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { applyArithmetic, evaluate, findEquations } from '../src/core/arithmetic';
import type { PointResult, SchemePoint } from '../src/core/types';

describe('evaluate', () => {
  it('respects precedence and rejects junk', () => {
    expect(evaluate('3 + 4 × 2')).toBe(11);
    expect(evaluate('10 ÷ 4')).toBe(2.5);
    expect(evaluate('7 − 2 − 1')).toBe(4);
    expect(evaluate('4 x 7')).toBe(28);
    expect(evaluate('5 / 0')).toBeNull();
    expect(evaluate('5 +')).toBeNull();
  });
});

describe('findEquations', () => {
  it('finds a calculation slip', () => {
    const [e] = findEquations('Area = 4 × 7 = 21 cm2');
    expect(e).toMatchObject({ stated: 21, value: 28, correct: false });
  });
  it('reads chains as a whole, so a correct chain is not flagged', () => {
    const eqs = findEquations('3 + 4 × 2 = 11');
    expect(eqs).toHaveLength(1);
    expect(eqs[0].correct).toBe(true);
  });
  it('ignores algebra and units', () => {
    expect(findEquations('2x = 6 so x = 3')).toHaveLength(0);
    expect(findEquations('Force = 10 kg')).toHaveLength(0);
  });
  it('accepts sensible rounding only for decimal answers', () => {
    expect(findEquations('10 / 3 = 3.33')[0].correct).toBe(true);
    expect(findEquations('10 / 3 = 3')[0].correct).toBe(false);
    expect(findEquations('1.5 × 2 = 3')[0].correct).toBe(true);
  });

  // Property 5: flags every wrong equation, never a correct one.
  const ops = ['+', '-', '×', 'x', '*', '/', '÷', '−'] as const;
  const eqArb = fc
    .tuple(fc.integer({ min: 0, max: 999 }), fc.constantFrom(...ops), fc.integer({ min: 1, max: 99 }))
    .map(([a, op, b]) => {
      const isDiv = op === '/' || op === '÷';
      const left = isDiv ? a * b : a; // keep division exact
      const value =
        op === '+' ? left + b : op === '-' || op === '−' ? left - b : isDiv ? left / b : left * b;
      return { left, op, b, value };
    });

  it('property: correct equations are never flagged', () => {
    fc.assert(
      fc.property(eqArb, fc.constantFrom('', ' '), ({ left, op, b, value }, sp) => {
        const eqs = findEquations(`so ${left}${sp}${op}${sp}${b}${sp}=${sp}${value} m`);
        return eqs.length === 1 && eqs[0].correct;
      }),
    );
  });
  it('property: wrong equations are always flagged', () => {
    fc.assert(
      fc.property(eqArb, fc.integer({ min: -50, max: 50 }).filter((d) => d !== 0), ({ left, op, b, value }, d) => {
        const eqs = findEquations(`${left} ${op} ${b} = ${value + d}`);
        return eqs.length === 1 && !eqs[0].correct;
      }),
    );
  });
});

describe('applyArithmetic', () => {
  const calc: SchemePoint = { id: 'p2', text: 'Computes area', marks: 1, conceptKey: 'm:a:area', conceptName: 'Area', skill: 'calculate', mixups: [] };
  const setup: SchemePoint = { ...calc, id: 'p1', text: 'Uses A = l × b', skill: 'setup' };
  const pts = [setup, calc];

  it('forces calc_slip on the calculate point regardless of the model', () => {
    const model: PointResult[] = [
      { pointId: 'p1', result: 'got', evidence: 'A = l × b', decidedBy: 'model' },
      { pointId: 'p2', result: 'got', evidence: '21 cm2', decidedBy: 'model' },
    ];
    const out = applyArithmetic(model, pts, 'A = l × b\nA = 4 × 7 = 21 cm2');
    expect(out[0].result).toBe('got');
    expect(out[1]).toMatchObject({ result: 'calc_slip', decidedBy: 'code', evidence: '4 × 7 = 21' });
  });
  it('never lets a model calc_slip stand on a correct calculation', () => {
    const model: PointResult[] = [{ pointId: 'p2', result: 'calc_slip', evidence: '4 × 7 = 28', decidedBy: 'model' }];
    const out = applyArithmetic(model, [calc], 'A = 4 × 7 = 28 cm2');
    expect(out[0].result).toBe('needs_review');
  });
});
