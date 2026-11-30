// IndexedDB on the teacher's device (plan 9.3). Everything student-level lives here and only here:
// rosters (names), answer-sheet images, transcripts, results, marks, notes. Firestore never sees it.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { PointResult, SchemeQuestion } from '../core/types';
import type { RelRect } from '../ui/shared/image';
import type { Where } from '../ai/hybrid';
import type { Pin } from '../core/sheetMarks';
import type { MarkingStyle } from '../core/leniency';
import type { SavedLessonPlan } from '../core/lessonPlan';

export interface TestRecord {
  id: string;
  title: string;
  classId: string;
  section: string;
  subject: string;
  chapter: string;
  grade: string;
  date: string; // yyyy-mm-dd
  questionPaper: string;
  syllabus: string;
  teacherKey?: string;
  scheme: SchemeQuestion[];
  schemeApproved: boolean;
  schemeDraftSeconds?: number;
  /** How generously suggested marks are drafted (the teacher still decides). Default strict. */
  markingStyle?: MarkingStyle;
  createdAt: number;
  demo?: boolean;
}

export interface Student {
  id: string;
  rollNo: string;
  name: string;
}

export interface ClassRecord {
  id: string; // e.g. "DS-A"
  name: string;
  students: Student[];
}

export type SheetStatus = 'new' | 'reading' | 'marking' | 'ready' | 'confirmed' | 'error' | 'needs_consent';

export interface QuestionWork {
  qNo: string;
  text: string;
  letter?: string; // MCQ
  results: PointResult[];
  marks: Record<string, number>; // pointId -> marks (suggested until confirmed; teacher edits)
  hints?: Record<string, string>;
  where?: Where;
  latencyMs?: number;
  error?: string;
  feedback?: QuestionFeedback;
}

/** Red-pen feedback for one answer (student data: written on-device; stays on this laptop). */
export interface QuestionFeedback {
  notes: { pointId: string; studentWrote: string; correction: string; why: string; quoted: boolean }[];
  overall: string;
  where?: Where;
  latencyMs?: number;
}

export interface SheetRecord {
  id: string; // `${testId}:${studentId}`
  testId: string;
  studentId: string;
  pages: Blob[]; // display images (header NOT masked, never sent anywhere)
  modelPages?: Blob[]; // <=1024px, header masked: the only images a model ever sees
  headerBox?: RelRect;
  status: SheetStatus;
  progress?: string;
  transcript?: string[][]; // lines per page
  readWhere?: Where;
  readSeconds?: number;
  questions?: QuestionWork[];
  unassigned?: string[];
  cloudConsent?: boolean;
  confirmedAt?: number;
  error?: string;
  seeded?: boolean; // demo: pre-confirmed results without images
  /** Red-pen mark positions the teacher dragged (qNo or "total" -> page position). */
  pins?: Record<string, Pin>;
  feedbackNote?: string;
  feedbackAt?: number;
}

export interface AILogRow {
  id?: number;
  at: number;
  purpose: string;
  where: string;
  latencyMs: number;
  valid: boolean;
}

interface RedPenDB extends DBSchema {
  tests: { key: string; value: TestRecord };
  classes: { key: string; value: ClassRecord };
  sheets: { key: string; value: SheetRecord; indexes: { byTest: string } };
  aiLog: { key: number; value: AILogRow };
  meta: { key: string; value: unknown };
}

let dbp: Promise<IDBPDatabase<RedPenDB>> | null = null;
function db() {
  if (!dbp) {
    dbp = openDB<RedPenDB>('redpen', 1, {
      upgrade(d) {
        d.createObjectStore('tests', { keyPath: 'id' });
        d.createObjectStore('classes', { keyPath: 'id' });
        const s = d.createObjectStore('sheets', { keyPath: 'id' });
        s.createIndex('byTest', 'testId');
        d.createObjectStore('aiLog', { keyPath: 'id', autoIncrement: true });
        d.createObjectStore('meta');
      },
    });
  }
  return dbp;
}

// ---- tiny change bus so screens re-render after writes ----
const listeners = new Set<() => void>();
export function onStoreChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function changed() {
  listeners.forEach((l) => l());
}

export const store = {
  async listTests() {
    return (await (await db()).getAll('tests')).sort((a, b) => b.createdAt - a.createdAt);
  },
  async getTest(id: string) {
    return (await db()).get('tests', id);
  },
  async putTest(t: TestRecord) {
    await (await db()).put('tests', t);
    changed();
  },
  async deleteTest(id: string) {
    const d = await db();
    const sheets = await d.getAllFromIndex('sheets', 'byTest', id);
    const tx = d.transaction(['tests', 'sheets'], 'readwrite');
    await Promise.all([tx.objectStore('tests').delete(id), ...sheets.map((s) => tx.objectStore('sheets').delete(s.id)), tx.done]);
    changed();
  },
  async listClasses() {
    return (await db()).getAll('classes');
  },
  async getClass(id: string) {
    return (await db()).get('classes', id);
  },
  async putClass(c: ClassRecord) {
    await (await db()).put('classes', c);
    changed();
  },
  async sheetsForTest(testId: string) {
    return (await db()).getAllFromIndex('sheets', 'byTest', testId);
  },
  async getSheet(id: string) {
    return (await db()).get('sheets', id);
  },
  async putSheet(s: SheetRecord) {
    await (await db()).put('sheets', s);
    changed();
  },
  async patchSheet(id: string, patch: Partial<SheetRecord>) {
    const d = await db();
    const cur = await d.get('sheets', id);
    if (!cur) return;
    await d.put('sheets', { ...cur, ...patch });
    changed();
  },
  /** "Delete this test's student data" (plan 9.3): images, transcripts, results. Keeps the public scheme. */
  async deleteStudentData(testId: string) {
    const d = await db();
    const sheets = await d.getAllFromIndex('sheets', 'byTest', testId);
    const tx = d.transaction('sheets', 'readwrite');
    await Promise.all([...sheets.map((s) => tx.store.delete(s.id)), tx.done]);
    changed();
  },
  async logAI(row: AILogRow) {
    await (await db()).add('aiLog', row);
  },
  async listPlans(testId: string): Promise<SavedLessonPlan[]> {
    return ((await this.getMeta<SavedLessonPlan[]>(`plans:${testId}`)) ?? []).sort((a, b) => b.createdAt - a.createdAt);
  },
  async savePlan(p: SavedLessonPlan) {
    const cur = (await this.getMeta<SavedLessonPlan[]>(`plans:${p.testId}`)) ?? [];
    await this.setMeta(`plans:${p.testId}`, [p, ...cur.filter((x) => x.id !== p.id)]);
  },
  async deletePlan(testId: string, id: string) {
    const cur = (await this.getMeta<SavedLessonPlan[]>(`plans:${testId}`)) ?? [];
    await this.setMeta(`plans:${testId}`, cur.filter((x) => x.id !== id));
  },
  async getMeta<T>(key: string): Promise<T | undefined> {
    return (await (await db()).get('meta', key)) as T | undefined;
  },
  async setMeta(key: string, value: unknown) {
    await (await db()).put('meta', value, key);
    changed();
  },
};

export const sheetId = (testId: string, studentId: string) => `${testId}:${studentId}`;
export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
