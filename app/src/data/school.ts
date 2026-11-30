// School membership (kept on this device) and publishing a test's class-level results to the school.
// What is published: the public scheme, concept names and per-concept counts from groups of 5+.
// Never names, roll numbers, answers, photos or marks of individual students.
import type { SensitiveContext } from '../core/outboundGuard';
import type { ConceptStat, SchemeQuestion } from '../core/types';
import { joinSchool, publishConceptStats, saveConcepts, saveTest, type Role } from './firestore';
import { store, type TestRecord } from './localStore';

export interface Membership {
  schoolId: string;
  schoolName: string;
  role: Role;
  displayName: string;
  joinedAt: number;
}

export const getMembership = () => store.getMeta<Membership>('membership');

export async function join(code: string, displayName: string): Promise<Membership> {
  const m = await joinSchool(code, displayName);
  const rec: Membership = { ...m, displayName, joinedAt: Date.now() };
  await store.setMeta('membership', rec);
  return rec;
}

export async function leave() {
  await store.setMeta('membership', undefined);
}

/** Firestore rejects undefined values; figures are large and not needed by the school. */
function publicScheme(scheme: SchemeQuestion[]): SchemeQuestion[] {
  const slim = scheme.map((q) => (q.detail ? { ...q, detail: { ...q.detail, figure: undefined } } : q));
  return JSON.parse(JSON.stringify(slim)) as SchemeQuestion[];
}

export function publishedPayload(test: TestRecord, stats: Record<string, ConceptStat>) {
  const concepts: Record<string, { subject: string; chapter: string; name: string }> = {};
  for (const q of test.scheme) for (const p of q.points) concepts[p.conceptKey] = { subject: test.subject, chapter: test.chapter, name: p.conceptName };
  return { concepts, stats };
}

export async function publishTest(m: Membership, test: TestRecord, stats: Record<string, ConceptStat>, ctx: SensitiveContext) {
  const { concepts } = publishedPayload(test, stats);
  await saveConcepts(m.schoolId, concepts);
  await saveTest(
    m.schoolId,
    test.id,
    { classId: test.classId, section: test.section, subject: test.subject, chapter: test.chapter, date: test.date, scheme: publicScheme(test.scheme) },
    ctx,
  );
  await publishConceptStats(m.schoolId, test.id, stats, ctx);
  await store.setMeta(`published:${test.id}`, Date.now());
}
