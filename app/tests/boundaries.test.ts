// Architecture rules from plan section 6, enforced as tests.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '..', 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}
const all = files(SRC).map((p) => ({ path: relative(SRC, p).replace(/\\/g, '/'), text: readFileSync(p, 'utf8') }));
const imports = (text: string) => [...text.matchAll(/(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);

describe('module boundaries', () => {
  it('nothing under ai/ imports data/firestore', () => {
    const bad = all.filter((f) => f.path.startsWith('ai/') && imports(f.text).some((i) => /data\/firestore/.test(i)));
    expect(bad.map((f) => f.path)).toEqual([]);
  });

  it('only ai/hybrid.ts calls getGenerativeModel', () => {
    const bad = all.filter((f) => /getGenerativeModel\s*\(/.test(f.text) && f.path !== 'ai/hybrid.ts');
    expect(bad.map((f) => f.path)).toEqual([]);
  });

  it('only data/firestore.ts writes to Firestore', () => {
    const writeApi = /\b(setDoc|addDoc|updateDoc|deleteDoc|writeBatch|runTransaction)\b/;
    const bad = all.filter((f) => writeApi.test(f.text) && f.path !== 'data/firestore.ts');
    expect(bad.map((f) => f.path)).toEqual([]);
  });

  it('core/ is pure: no firebase, no react, no DOM globals', () => {
    const bad = all.filter(
      (f) =>
        f.path.startsWith('core/') &&
        (imports(f.text).some((i) => /^(firebase|react|idb)/.test(i) || /\.\.\/(ai|data|ui)\//.test(i)) ||
          /\b(document|window|localStorage|indexedDB)\./.test(f.text)),
    );
    expect(bad.map((f) => f.path)).toEqual([]);
  });

  it('no PREFER_* inference modes anywhere (no silent fallback)', () => {
    const bad = all.filter((f) => /PREFER_ON_DEVICE|PREFER_IN_CLOUD/.test(f.text.replace(/\/\/.*$/gm, '')));
    expect(bad.map((f) => f.path)).toEqual([]);
  });
});
