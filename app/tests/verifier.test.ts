import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { evidenceInTranscript, verifyResults } from '../src/core/verifier';
import type { SchemePoint } from '../src/core/types';

const point = (id: string, extra: Partial<SchemePoint> = {}): SchemePoint => ({
  id,
  text: 'States force with unit N',
  marks: 1,
  conceptKey: 'science:force:units-of-force',
  conceptName: 'Units of force',
  skill: 'recall',
  mixups: [{ id: 'm1', description: 'uses kg for force' }],
  ...extra,
});

const transcript = 'Force = mass x acceleration\nF = 2 × 5\nForce = 10 kg';

describe('evidenceInTranscript', () => {
  it('accepts exact quotes after normalization', () => {
    expect(evidenceInTranscript('Force = 10 kg', transcript)).toBe(true);
    expect(evidenceInTranscript('F = 2 * 5', transcript)).toBe(true); // × and * normalize to x
    expect(evidenceInTranscript('  force   =  10 KG ', transcript)).toBe(true);
  });
  it('tolerates small slips in short quotes only', () => {
    expect(evidenceInTranscript('mass x acceleratoin', transcript)).toBe(true); // 2 edits, 19 chars
    expect(evidenceInTranscript('10 N', transcript)).toBe(false); // too short for any edit
  });
  it('rejects invented or empty evidence', () => {
    expect(evidenceInTranscript('Force = 10 N', transcript)).toBe(false);
    expect(evidenceInTranscript('', transcript)).toBe(false);
    expect(evidenceInTranscript(undefined, transcript)).toBe(false);
  });
});

describe('verifyResults', () => {
  const points = [point('p1'), point('p2'), point('p3')];
  it('keeps verified results, flags missing/invalid ones', () => {
    const out = verifyResults(
      [
        { pointId: 'p1', result: 'mixup', mixupId: 'm1', evidence: 'Force = 10 kg' },
        { pointId: 'p2', result: 'got', evidence: 'the answer is 42 newtons' },
        { pointId: 'zz', result: 'got', evidence: 'Force' },
      ],
      points,
      transcript,
    );
    expect(out.map((r) => r.result)).toEqual(['mixup', 'needs_review', 'needs_review']);
    expect(out[0]).toMatchObject({ mixupId: 'm1', decidedBy: 'model' });
  });
  it('flags unknown mixup ids and unknown result values', () => {
    const out = verifyResults(
      [
        { pointId: 'p1', result: 'mixup', mixupId: 'nope', evidence: 'Force = 10 kg' },
        { pointId: 'p2', result: 'excellent' },
        { pointId: 'p3', result: 'missing' },
      ],
      points,
      transcript,
    );
    expect(out.map((r) => r.result)).toEqual(['needs_review', 'needs_review', 'missing']);
  });

  // Property 4: an evidence string not present in the transcript always yields needs_review.
  it('property: invented evidence never survives verification', () => {
    fc.assert(
      fc.property(
        fc.array(fc.stringMatching(/^[a-m ]{1,40}$/), { minLength: 1, maxLength: 8 }),
        fc.stringMatching(/^[n-z]{4,60}$/),
        fc.constantFrom('got', 'partial', 'mixup', 'calc_slip'),
        (lines, invented, result) => {
          const out = verifyResults([{ pointId: 'p1', result, mixupId: 'm1', evidence: invented }], [point('p1')], lines.join('\n'));
          return out[0].result === 'needs_review';
        },
      ),
    );
  });

  it('property: evidence copied from the transcript is accepted', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z][a-z ]{3,80}[a-z]$/), fc.nat(), fc.nat(), (text, i, len) => {
        const start = i % (text.length - 1);
        const piece = text.slice(start, start + 1 + (len % (text.length - start)));
        fc.pre(piece.trim().length > 0);
        const out = verifyResults([{ pointId: 'p1', result: 'got', evidence: piece }], [point('p1')], text);
        return out[0].result === 'got';
      }),
    );
  });
});
