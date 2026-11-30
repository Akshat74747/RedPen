// Demo only: three more (fictional, developer-written) subject tests for the demo class, with
// deterministic pre-confirmed results, so per-student profiles can compare subjects and topics.
import { suggestedMarks } from '../core/marks';
import { conceptKey, type ModelResult, type PointResult, type SchemeQuestion, type Skill } from '../core/types';
import type { QuestionWork } from './localStore';

interface QSpec {
  q: string;
  key: string;
  concept: string;
  skill: Skill;
  points: [string, number][];
  mixup?: string;
  difficulty: number; // added to the chance of losing a point
}

interface SubjectSpec {
  id: string;
  subject: string;
  chapter: string;
  title: string;
  date: string;
  questions: QSpec[];
}

export const EXTRA_SUBJECTS: SubjectSpec[] = [
  {
    id: 'demo-stats-u2',
    subject: 'Statistics',
    chapter: 'Descriptive statistics and probability',
    title: 'Statistics · Unit Test 2',
    date: '2026-09-18',
    questions: [
      { q: 'Find the mean and median of 4, 7, 7, 9, 13.', key: 'Mean 8, median 7.', concept: 'Measures of central tendency', skill: 'calculate', points: [['Mean = 40/5 = 8', 1], ['Median = 7', 1]], difficulty: -0.05 },
      { q: 'When is the median a better summary than the mean?', key: 'When the data are skewed or have outliers.', concept: 'Measures of central tendency', skill: 'explain', points: [['Skewed data or outliers', 1], ['Median is not pulled by extreme values', 1]], mixup: 'Says the mean is always better', difficulty: 0.05 },
      { q: 'Compute the variance of 2, 4, 6.', key: 'Population variance 8/3 ≈ 2.67.', concept: 'Dispersion', skill: 'calculate', points: [['Mean = 4', 1], ['Squared deviations 4, 0, 4', 1], ['Variance = 8/3', 1]], mixup: 'Forgets to square the deviations', difficulty: 0.12 },
      { q: 'What does a standard deviation of zero tell you?', key: 'All values are identical.', concept: 'Dispersion', skill: 'explain', points: [['All values are the same', 2]], difficulty: 0 },
      { q: 'Two coins are tossed. Find P(at least one head).', key: '3/4.', concept: 'Probability', skill: 'calculate', points: [['Sample space of 4 outcomes', 1], ['P = 3/4', 1]], mixup: 'Answers 1/2', difficulty: 0.15 },
      { q: 'Explain independent events with an example.', key: 'One event does not change the probability of the other, e.g. two coin tosses.', concept: 'Probability', skill: 'explain', points: [['Definition', 1], ['Valid example', 1]], mixup: 'Confuses independent with mutually exclusive', difficulty: 0.2 },
      { q: 'Sketch a positively skewed distribution and mark the mean and median.', key: 'Long right tail; mean to the right of the median.', concept: 'Distributions', skill: 'diagram', points: [['Long right tail', 1], ['Mean right of median', 1]], mixup: 'Places the mean left of the median', difficulty: 0.1 },
      { q: 'What fraction of a normal distribution lies within one standard deviation of the mean?', key: 'About 68%.', concept: 'Distributions', skill: 'recall', points: [['About 68%', 1]], difficulty: -0.02 },
    ],
  },
  {
    id: 'demo-py-u1',
    subject: 'Python Programming',
    chapter: 'Python for data',
    title: 'Python Programming · Unit Test 1',
    date: '2026-10-14',
    questions: [
      { q: 'What is the difference between a list and a tuple?', key: 'Lists are mutable; tuples are immutable.', concept: 'Data structures', skill: 'recall', points: [['List mutable', 1], ['Tuple immutable', 1]], difficulty: -0.08 },
      { q: 'Write a dictionary comprehension that maps 1..5 to their squares.', key: '{n: n*n for n in range(1, 6)}', concept: 'Data structures', skill: 'write', points: [['Correct comprehension syntax', 1], ['Correct range 1..5', 1]], mixup: 'Uses range(5)', difficulty: 0.1 },
      { q: 'Write a loop that prints the even numbers from 2 to 20.', key: 'for n in range(2, 21, 2): print(n)', concept: 'Control flow', skill: 'write', points: [['Loop with correct bounds', 1], ['Only even numbers', 1]], mixup: 'Stops at 18 (off by one)', difficulty: 0.02 },
      { q: 'What does a break statement do?', key: 'Exits the nearest enclosing loop.', concept: 'Control flow', skill: 'recall', points: [['Exits the loop', 1]], difficulty: -0.1 },
      { q: 'Write a function that returns the largest of three numbers.', key: 'def largest(a, b, c): return max(a, b, c)', concept: 'Functions', skill: 'write', points: [['Function definition with parameters', 1], ['Returns the largest', 1]], mixup: 'Prints instead of returning', difficulty: 0.08 },
      { q: 'Explain the difference between local and global variables.', key: 'Local exist only inside the function; global at module level.', concept: 'Functions', skill: 'explain', points: [['Local scope', 1], ['Global scope', 1]], difficulty: 0.12 },
      { q: 'How do you select rows of a pandas DataFrame where age > 30?', key: 'df[df["age"] > 30]', concept: 'pandas basics', skill: 'write', points: [['Boolean mask', 1], ['Indexing the DataFrame with it', 1]], mixup: 'Uses df.age > 30 alone (no indexing)', difficulty: 0.22 },
      { q: 'What does df.groupby("city")["sales"].mean() return?', key: 'The mean sales for each city.', concept: 'pandas basics', skill: 'explain', points: [['Groups by city', 1], ['Mean of sales per group', 1]], difficulty: 0.18 },
    ],
  },
  {
    id: 'demo-math-u3',
    subject: 'Mathematics for ML',
    chapter: 'Linear algebra and calculus',
    title: 'Mathematics for ML · Unit Test 3',
    date: '2026-11-08',
    questions: [
      { q: 'Multiply the matrices [[1,2],[3,4]] and [[0,1],[1,0]].', key: '[[2,1],[4,3]]', concept: 'Matrices', skill: 'calculate', points: [['Row-by-column method', 1], ['Correct result [[2,1],[4,3]]', 1]], mixup: 'Multiplies element by element', difficulty: 0.1 },
      { q: 'When can two matrices be multiplied?', key: 'When the columns of the first equal the rows of the second.', concept: 'Matrices', skill: 'recall', points: [['Columns of A = rows of B', 1]], difficulty: -0.05 },
      { q: 'Find the dot product of (1, 2, 3) and (4, 0, -1).', key: '1.', concept: 'Vectors', skill: 'calculate', points: [['Products 4, 0, -3', 1], ['Sum = 1', 1]], difficulty: 0 },
      { q: 'What does a dot product of zero mean geometrically?', key: 'The vectors are perpendicular.', concept: 'Vectors', skill: 'explain', points: [['Perpendicular (orthogonal)', 2]], mixup: 'Says the vectors are parallel', difficulty: 0.08 },
      { q: 'Differentiate f(x) = 3x² + 2x.', key: "f'(x) = 6x + 2", concept: 'Derivatives', skill: 'calculate', points: [['6x', 1], ['+ 2', 1]], difficulty: 0.02 },
      { q: 'Use the chain rule to differentiate (2x + 1)³.', key: '6(2x + 1)²', concept: 'Derivatives', skill: 'calculate', points: [['3(2x+1)²', 1], ['× 2 from the inner function', 1]], mixup: 'Forgets the inner derivative', difficulty: 0.2 },
      { q: 'What is an eigenvector of a matrix?', key: 'A non-zero vector whose direction is unchanged by the matrix: Av = λv.', concept: 'Eigenvalues', skill: 'explain', points: [['Av = λv', 1], ['Direction unchanged / only scaled', 1]], mixup: 'Says the vector is unchanged in length', difficulty: 0.25 },
      { q: 'Find the eigenvalues of [[2,0],[0,5]].', key: '2 and 5.', concept: 'Eigenvalues', skill: 'calculate', points: [['2', 1], ['5', 1]], difficulty: 0.05 },
    ],
  },
];

/** Build the scheme for a subject spec (same id rules as normalizeDraft). */
export function specScheme(spec: SubjectSpec): SchemeQuestion[] {
  return spec.questions.map((x, i) => {
    const qNo = String(i + 1);
    return {
      qNo,
      question: x.q,
      answerKey: x.key,
      maxMarks: x.points.reduce((a, p) => a + p[1], 0),
      points: x.points.map(([text, marks], j) => ({
        id: `q${qNo}p${j + 1}`,
        text,
        marks,
        conceptName: x.concept,
        conceptKey: conceptKey(spec.subject, spec.chapter, x.concept),
        skill: x.skill,
        mixups: x.mixup ? [{ id: `q${qNo}p${j + 1}m1`, description: x.mixup }] : [],
      })),
    };
  });
}

export function specPaper(spec: SubjectSpec): string {
  return [`${spec.title}`, `${spec.chapter}`, '', ...spec.questions.map((x, i) => `${i + 1}. ${x.q} (${x.points.reduce((a, p) => a + p[1], 0)} marks)`)].join('\n');
}

/**
 * Results for one student on one subject test. aptitude (0..1) is the student's level in this
 * subject; topicOffset shifts individual topics so each student has their own strong/weak topics.
 */
export function seededSubjectQuestions(spec: SubjectSpec, scheme: SchemeQuestion[], r: () => number, aptitude: number, topicOffset: Record<string, number>): QuestionWork[] {
  return scheme.map((q, i) => {
    const x = spec.questions[i];
    const results: PointResult[] = [];
    const marks: Record<string, number> = {};
    for (const p of q.points) {
      const lose = Math.min(0.92, Math.max(0.03, 0.5 - 0.55 * aptitude + x.difficulty - (topicOffset[x.concept] ?? 0)));
      let result: ModelResult = 'got';
      let mixupId: string | undefined;
      if (r() < lose) {
        if (p.mixups.length && r() < 0.55) {
          result = 'mixup';
          mixupId = p.mixups[0].id;
        } else result = r() < 0.45 ? 'partial' : 'missing';
      }
      results.push({ pointId: p.id, result, mixupId, decidedBy: 'teacher' });
      marks[p.id] = suggestedMarks(result, p.marks);
    }
    return { qNo: q.qNo, text: '', results, marks };
  });
}
