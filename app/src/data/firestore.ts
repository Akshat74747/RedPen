// The ONLY module that writes to Firestore (plan section 6). Every write passes outboundGuard.
// Firestore holds public material and aggregate counts only.
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { ensureSignedIn, getFirebaseApp, useEmulators } from './firebase';
import { guardOutbound, type SensitiveContext } from '../core/outboundGuard';
import type { ConceptStat, SchemeQuestion } from '../core/types';

let db: Firestore | null = null;
export function getDb(): Firestore {
  if (db) return db;
  db = getFirestore(getFirebaseApp());
  if (useEmulators) connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return db;
}

export type Role = 'teacher' | 'hod';

export interface Membership {
  schoolId: string;
  role: Role;
  schoolName: string;
}

/** Join a school with a code (the code fixes the role; rules verify it). */
export async function joinSchool(joinCode: string, displayName: string): Promise<Membership> {
  const user = await ensureSignedIn();
  const code = joinCode.trim().toUpperCase();
  const codeSnap = await getDoc(doc(getDb(), 'joinCodes', code));
  if (!codeSnap.exists()) throw new Error('That join code is not valid.');
  const { sid, role } = codeSnap.data() as { sid: string; role: Role };
  const memberRef = doc(getDb(), 'schools', sid, 'members', user.uid);
  const existing = await getDoc(memberRef).catch(() => null);
  if (!existing?.exists()) {
    await setDoc(memberRef, guardOutbound('member', { role, displayName: displayName.trim().slice(0, 80), joinCode: code }));
  }
  const school = await getDoc(doc(getDb(), 'schools', sid));
  return { schoolId: sid, role, schoolName: (school.data()?.name as string) ?? sid };
}

export interface TestDoc {
  classId: string;
  section: string;
  subject: string;
  chapter: string;
  date: string;
  scheme: SchemeQuestion[];
}

export async function saveTest(sid: string, tid: string, test: TestDoc, ctx?: SensitiveContext): Promise<void> {
  await ensureSignedIn();
  await setDoc(doc(getDb(), 'schools', sid, 'tests', tid), guardOutbound('test', test, ctx));
}

export async function saveConcepts(
  sid: string,
  concepts: Record<string, { subject: string; chapter: string; name: string }>,
): Promise<void> {
  await ensureSignedIn();
  const batch = writeBatch(getDb());
  for (const [key, c] of Object.entries(concepts)) {
    batch.set(doc(getDb(), 'schools', sid, 'concepts', key), guardOutbound('concept', c));
  }
  await batch.commit();
}

/** Publish aggregate concept stats for one test (teacher action, plan 7.6). */
export async function publishConceptStats(
  sid: string,
  tid: string,
  stats: Record<string, ConceptStat>,
  ctx?: SensitiveContext,
): Promise<void> {
  await ensureSignedIn();
  const batch = writeBatch(getDb());
  for (const [key, s] of Object.entries(stats)) {
    batch.set(doc(getDb(), 'schools', sid, 'tests', tid, 'conceptStats', key), guardOutbound('conceptStats', s, ctx));
  }
  await batch.commit();
}

export async function listTests(sid: string): Promise<Array<TestDoc & { id: string }>> {
  await ensureSignedIn();
  const snap = await getDocs(collection(getDb(), 'schools', sid, 'tests'));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as TestDoc) }));
}

export async function listConcepts(sid: string): Promise<Record<string, { subject: string; chapter: string; name: string }>> {
  await ensureSignedIn();
  const snap = await getDocs(collection(getDb(), 'schools', sid, 'concepts'));
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as { subject: string; chapter: string; name: string }]));
}

export async function getConceptStats(sid: string, tid: string): Promise<Record<string, ConceptStat>> {
  await ensureSignedIn();
  const snap = await getDocs(collection(getDb(), 'schools', sid, 'tests', tid, 'conceptStats'));
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as ConceptStat]));
}
