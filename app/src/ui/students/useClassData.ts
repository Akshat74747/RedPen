import { useMemo } from 'react';
import type { ProfileSheet, ProfileTest } from '../../core/studentProfile';
import { store, type ClassRecord, type SheetRecord, type TestRecord } from '../../data/localStore';
import { useStore } from '../shared/hooks';
import { subjectColors } from './charts';

export interface ClassData {
  cls: ClassRecord | undefined;
  tests: TestRecord[];
  sheets: SheetRecord[]; // all sheets of the class's tests
  confirmed: ProfileSheet[];
  profileTests: ProfileTest[];
  colors: Record<string, string>;
}

/** Everything for one class, from this device's store (nothing is fetched). */
export function useClassData(classId: string | undefined): ClassData | undefined {
  const data = useStore(async () => {
    if (!classId) return undefined;
    const cls = await store.getClass(classId);
    const tests = (await store.listTests()).filter((t) => t.classId === classId && t.schemeApproved);
    const sheets = (await Promise.all(tests.map((t) => store.sheetsForTest(t.id)))).flat();
    return { cls, tests, sheets };
  }, [classId]);
  return useMemo(() => {
    if (!data) return undefined;
    const confirmed: ProfileSheet[] = data.sheets
      .filter((s) => s.status === 'confirmed' && s.questions)
      .map((s) => ({ testId: s.testId, studentId: s.studentId, questions: s.questions! }));
    const profileTests: ProfileTest[] = data.tests.map((t) => ({ id: t.id, title: t.title, subject: t.subject, date: t.date, scheme: t.scheme }));
    return { ...data, confirmed, profileTests, colors: subjectColors(data.tests.map((t) => t.subject)) };
  }, [data]);
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
