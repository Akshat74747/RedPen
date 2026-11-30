// Minimal Node client for Firebase AI Logic (Gemini Developer API backend), mirroring what the web SDK
// sends: firebasevertexai.googleapis.com + x-goog-api-key + X-Firebase-AppCheck (from the localhost
// debug token). Used only by local evaluation scripts; the app itself uses firebase/ai.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseModelJson, validateSchema, type JsonSchema } from '../../src/core/validate';

function loadEnv(): Record<string, string> {
  const p = fileURLToPath(new URL('../../.env.local', import.meta.url));
  const out: Record<string, string> = {};
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const env = loadEnv();
const API_KEY = env.VITE_FIREBASE_API_KEY;
const PROJECT = env.VITE_FIREBASE_PROJECT_ID;
const APP_ID = env.VITE_FIREBASE_APP_ID;
const DEBUG = env.VITE_APPCHECK_DEBUG_TOKEN;
export const CLOUD_MODEL = process.env.EVAL_MODEL || env.VITE_CLOUD_MODEL || 'gemini-3.8-flash';

let appCheck: { token: string; exp: number } | null = null;
async function appCheckToken(): Promise<string> {
  if (appCheck && appCheck.exp > Date.now() + 60_000) return appCheck.token;
  const r = await fetch(
    `https://content-firebaseappcheck.googleapis.com/v1/projects/${PROJECT}/apps/${APP_ID}:exchangeDebugToken?key=${API_KEY}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ debug_token: DEBUG }) },
  );
  if (!r.ok) throw new Error(`App Check exchange failed: ${r.status} ${await r.text()}`);
  const j = (await r.json()) as { token: string; ttl: string };
  appCheck = { token: j.token, exp: Date.now() + parseFloat(j.ttl) * 1000 };
  return j.token;
}

export type Part = string | { inlineData: { mimeType: string; data: string } };

export interface GenResult<T> {
  data: T;
  latencyMs: number;
  attempts: number;
}

/** One structured generation call with schema validation and one retry (same policy as hybrid.ts). */
export async function generate<T>(parts: Part[], schema: JsonSchema, thinking: string = 'LOW', model = CLOUD_MODEL): Promise<GenResult<T>> {
  const started = performance.now();
  let lastErr = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`https://firebasevertexai.googleapis.com/v1beta/projects/${PROJECT}/models/${model}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': API_KEY,
        'X-Firebase-AppCheck': await appCheckToken(),
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: parts.map((p) => (typeof p === 'string' ? { text: p } : p)) }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, temperature: 0, thinkingConfig: { thinkingLevel: thinking } },
      }),
    });
    if (res.status === 429 || res.status >= 500) {
      lastErr = `${res.status} ${(await res.text()).slice(0, 200)}`;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    if (!res.ok) throw new Error(`AI Logic ${res.status}: ${(await res.text()).slice(0, 500)}`);
    const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    const parsed = parseModelJson(text);
    const errs = parsed === undefined ? ['not JSON'] : validateSchema(parsed, schema);
    if (errs.length === 0) return { data: parsed as T, latencyMs: Math.round(performance.now() - started), attempts: attempt };
    lastErr = errs.slice(0, 3).join('; ');
  }
  throw new Error(`generation failed: ${lastErr}`);
}

/** Run tasks with bounded concurrency, preserving order. */
export async function pool<I, O>(items: I[], n: number, fn: (x: I, i: number) => Promise<O>): Promise<O[]> {
  const out: O[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}
