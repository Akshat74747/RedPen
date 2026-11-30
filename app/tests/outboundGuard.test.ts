import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { checkOutbound, guardOutbound, OutboundRejected, type SensitiveContext } from '../src/core/outboundGuard';

const goodReteach = {
  grade: '9',
  subject: 'Science',
  chapter: 'Force and Laws of Motion',
  conceptName: 'Units of force',
  mixupDescriptions: ['uses kg (unit of mass) as the unit of force'],
};

describe('outboundGuard shapes', () => {
  it('allows a clean reteach payload', () => {
    expect(checkOutbound('reteach', goodReteach)).toEqual([]);
  });

  // Property 9: reteach payload contains only allowlisted fields.
  it('property: any extra field on a reteach payload is rejected', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }).filter((k) => !(k in goodReteach)),
        fc.oneof(fc.string(), fc.integer(), fc.array(fc.string())),
        (key, value) => checkOutbound('reteach', { ...goodReteach, [key]: value }).length > 0,
      ),
    );
  });

  it('rejects stats that break suppression or do not sum', () => {
    const base = { n: 6, got: 2, missing: 1, partial: 1, mixup: 1, calcSlip: 1, mixups: { m1: 1 }, suppressed: false };
    expect(checkOutbound('conceptStats', base)).toEqual([]);
    expect(checkOutbound('conceptStats', { ...base, n: 4, got: 0 })).not.toEqual([]);
    expect(checkOutbound('conceptStats', { ...base, got: 3 })).not.toEqual([]);
    expect(checkOutbound('conceptStats', { ...base, suppressed: true })).not.toEqual([]);
    expect(checkOutbound('conceptStats', { ...base, mixups: { 'Asha wrote kg': 1 } })).not.toEqual([]);
    expect(checkOutbound('conceptStats', { ...base, names: ['x'] })).not.toEqual([]);
  });

  it('guardOutbound throws OutboundRejected', () => {
    expect(() => guardOutbound('member', { role: 'admin', displayName: 'x' })).toThrow(OutboundRejected);
  });
});

// Property 8: rejects payloads containing roster names, roll numbers, transcript lines or evidence.
const nameArb = fc
  .tuple(fc.stringMatching(/^[A-Z][a-z]{3,9}$/), fc.stringMatching(/^[A-Z][a-z]{3,11}$/))
  .map(([f, l]) => `${f} ${l}`);
const rollArb = fc.stringMatching(/^9[A-C]-\d{2}$/);
// Lines/quotes of >= 12 normalized chars are matched anywhere in a field. Shorter ones only as a
// whole field (see the unit test below), so short scheme text such as "F = ma" is not blocked.
const lineArb = fc.stringMatching(/^[a-z]{4,8}( [a-z]{3,8}){2,6}$/);

const ctxArb = fc.record({
  names: fc.array(nameArb, { minLength: 1, maxLength: 32 }),
  rollNos: fc.array(rollArb, { minLength: 1, maxLength: 32 }),
  transcriptLines: fc.array(lineArb, { minLength: 1, maxLength: 20 }),
  evidence: fc.array(lineArb, { minLength: 1, maxLength: 10 }),
}) as fc.Arbitrary<SensitiveContext>;

describe('outboundGuard content scan', () => {
  it('property: injected sensitive strings are always caught', () => {
    fc.assert(
      fc.property(
        ctxArb,
        fc.constantFrom('names', 'rollNos', 'transcriptLines', 'evidence'),
        fc.nat(),
        fc.constantFrom('conceptName', 'chapter', 'mixup'),
        fc.constantFrom('prefix', 'whole', 'suffix'),
        (ctx, kind, idx, field, where) => {
          const list = ctx[kind as keyof SensitiveContext];
          const secret = list[idx % list.length];
          const embedded = where === 'whole' ? secret : where === 'prefix' ? `${secret} and more` : `see: ${secret}`;
          const payload =
            field === 'mixup'
              ? { ...goodReteach, mixupDescriptions: [embedded] }
              : { ...goodReteach, [field]: embedded };
          return checkOutbound('reteach', payload, ctx).length > 0;
        },
      ),
    );
  });

  it('short quotes block only as a whole field; long quotes block anywhere', () => {
    const ctx: SensitiveContext = { names: [], rollNos: [], transcriptLines: ['F = 10 kg'], evidence: ['force is mass times speed'] };
    expect(checkOutbound('reteach', { ...goodReteach, mixupDescriptions: ['F = 10 kg'] }, ctx)).not.toEqual([]);
    expect(checkOutbound('reteach', { ...goodReteach, mixupDescriptions: ['writes F = 10 kg instead of N'] }, ctx)).toEqual([]);
    expect(checkOutbound('reteach', { ...goodReteach, chapter: 'Force: force is mass times speed' }, ctx)).not.toEqual([]);
  });

  it('property: clean payloads are not blocked by the scan', () => {
    fc.assert(fc.property(ctxArb, (ctx) => checkOutbound('reteach', goodReteach, ctx).length === 0));
  });
});
