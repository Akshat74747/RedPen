// Transcription accuracy metrics for docs/TESTING.md (measured, never estimated).

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.=×x*/+\-−÷]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function lcs<T>(a: T[], b: T[]): number {
  const dp = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let prev = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev + 1 : Math.max(dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Share of expected words that appear, in order, in the actual transcript (LCS / expected). */
export function wordAccuracy(expected: string, actual: string): number {
  const e = tokens(expected);
  if (e.length === 0) return 1;
  return lcs(e, tokens(actual)) / e.length;
}

/** Share of expected digits matched in order (LCS over digit characters). */
export function digitAccuracy(expected: string, actual: string): number {
  const e = [...expected.replace(/\D/g, '')];
  if (e.length === 0) return 1;
  return lcs(e, [...actual.replace(/\D/g, '')]) / e.length;
}
