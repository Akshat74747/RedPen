// Seed the demo school in Firestore (fictional data only): school doc, two join codes, the public
// concept catalogue, and published class-level results for three sections of the demo test.
// Uses the Firestore REST API with an OAuth token from the gcloud CLI of a project owner
// (admin path, bypasses security rules, never shipped to clients).
//
//   node scripts/seed-firestore.mjs [projectId]
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PROJECT = process.argv[2] || 'redpen-516210';
const SID = 'demo-school';
const token = execSync('gcloud auth print-access-token', { encoding: 'utf8', shell: true }).trim();
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

// ---- Firestore REST value encoding ----
function enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, enc(x)])) } };
}
const docName = (path) => `projects/${PROJECT}/databases/(default)/documents/${path}`;

async function commit(writes) {
  for (let i = 0; i < writes.length; i += 400) {
    const r = await fetch(`${base}:commit`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'x-goog-user-project': PROJECT, 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: writes.slice(i, i + 400) }),
    });
    if (!r.ok) throw new Error(`commit failed: ${r.status} ${await r.text()}`);
  }
}
const set = (path, data) => ({ update: { name: docName(path), fields: enc(data).mapValue.fields } });

// ---- data ----
const scheme = JSON.parse(readFileSync(new URL('../app/public/demo/scheme.json', import.meta.url), 'utf8')).scheme;
const publicScheme = scheme.map(({ detail, ...q }) => q); // keep it small: no worked solutions/figures

const concepts = {};
const mixupOf = {};
for (const q of scheme)
  for (const p of q.points) {
    concepts[p.conceptKey] = { subject: 'Data Science', chapter: 'Unit 1', name: p.conceptName };
    if (p.mixups.length && !mixupOf[p.conceptKey]) mixupOf[p.conceptKey] = p.mixups[0].id;
  }

// Target share of students who lost marks, per section, for the concepts the demo is about.
const TARGET = {
  'Overfitting and underfitting': { A: 0.5, B: 0.62, C: 0.45 },
  'Distance-based methods': { A: 0.42, B: 0.25, C: 0.48 },
  'Unsupervised learning': { A: 0.46, B: 0.52, C: 0.2 },
  'Types of data': { A: 0.2, B: 0.42, C: 0.15 },
  'Support Vector Machines': { A: 0.3, B: 0.35, C: 0.28 },
};
const SIZE = { A: 30, B: 28, C: 31 };

let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

function stat(section, key, name) {
  if (section === 'C' && name === 'Data visualisation') {
    // Demonstrates suppression: too few readable answers in this section.
    return { n: 0, got: 0, missing: 0, partial: 0, mixup: 0, calcSlip: 0, mixups: {}, suppressed: true };
  }
  const n = SIZE[section];
  const share = TARGET[name]?.[section] ?? 0.05 + rnd() * 0.2;
  const lost = Math.round(n * share);
  const mixup = mixupOf[key] ? Math.round(lost * 0.45) : 0;
  const partial = Math.round((lost - mixup) * 0.5);
  const missing = lost - mixup - partial;
  return { n, got: n - lost, missing, partial, mixup, calcSlip: 0, mixups: mixup ? { [mixupOf[key]]: mixup } : {}, suppressed: false };
}

const writes = [
  set(`schools/${SID}`, { name: 'Demo School (fictional)' }),
  set('joinCodes/REDPEN-HOD', { sid: SID, role: 'hod' }),
  set('joinCodes/REDPEN-TEACH', { sid: SID, role: 'teacher' }),
  ...Object.entries(concepts).map(([k, c]) => set(`schools/${SID}/concepts/${k}`, c)),
];
const sections = [
  { id: 'demo-ds-unit1', classId: 'DS-A', section: 'A' },
  { id: 'demo-ds-unit1-b', classId: 'DS-B', section: 'B' },
  { id: 'demo-ds-unit1-c', classId: 'DS-C', section: 'C' },
];
for (const s of sections) {
  writes.push(set(`schools/${SID}/tests/${s.id}`, { classId: s.classId, section: s.section, subject: 'Data Science', chapter: 'Unit 1', date: '2026-11-30', scheme: publicScheme }));
  for (const [k, c] of Object.entries(concepts)) writes.push(set(`schools/${SID}/tests/${s.id}/conceptStats/${k}`, stat(s.section, k, c.name)));
}
await commit(writes);
console.log(`Seeded ${writes.length} documents in ${PROJECT}: school ${SID}, join codes REDPEN-HOD / REDPEN-TEACH, 3 sections.`);
