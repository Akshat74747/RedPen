// Run Vitest with one consistent drive-letter spelling.
// Windows paths are case-insensitive but Node caches ES modules by URL, so a shell that starts in
// "d:\..." while other paths resolve to "D:\..." makes Vitest load two copies of its runner
// ("TypeError: Cannot read properties of undefined (reading 'config')"). Uppercase everything.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const up = (p) => p.replace(/^([a-z]):/, (_, d) => `${d.toUpperCase()}:`);
const appDir = up(fileURLToPath(new URL('..', import.meta.url)));
const cli = up(fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url)));
const r = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd: appDir, stdio: 'inherit' });
process.exit(r.status ?? 1);
