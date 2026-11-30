import { describe, expect, it } from 'vitest';
import { localIds, normalizeLines, remapResults } from '../src/core/modelOutput';

describe('normalizeLines', () => {
  it('splits a page returned as one line with literal \n', () => {
    expect(normalizeLines(['26. Distinguish \n- structured data\n28. Data pre-processing', '', ' 3. B '])).toEqual([
      '26. Distinguish',
      '- structured data',
      '28. Data pre-processing',
      '3. B',
    ]);
  });
});

describe('normalizeLines footers', () => {
  it('drops page footers but keeps answers that look similar', () => {
    expect(normalizeLines(['Page 1', '1/ total 3', '2 / total 3', '(1)/3', '1/ C', '3/4 of the data', 'Page 2 of 3'])).toEqual(['1/ C', '3/4 of the data']);
  });
});

describe('localIds / remapResults', () => {
  const points = [
    { id: 'q21p1', mixups: [{ id: 'q21p1m1' }, { id: 'q21p1m2' }] },
    { id: 'q21p2', mixups: [] },
  ];
  it('maps p1 / P2 / 1 / global ids back and drops unknown ids', () => {
    const ids = localIds(points);
    expect(ids.local.map((p) => p.id)).toEqual(['p1', 'p2']);
    const out = remapResults(
      [
        { pointId: 'p1', mixupId: 'm2' },
        { pointId: 'P2' },
        { pointId: '1' },
        { pointId: 'q21p2' },
        { pointId: 'p9' },
      ],
      ids,
    );
    expect(out.map((r) => [r.pointId, r.mixupId])).toEqual([
      ['q21p1', 'q21p1m2'],
      ['q21p2', undefined],
      ['q21p1', undefined],
      ['q21p2', undefined],
    ]);
  });
});
