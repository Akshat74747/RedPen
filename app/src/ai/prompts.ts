// Prompts from plan section 8. Kept short for the on-device CPU path.

export const TRANSCRIBE_PROMPT =
  'Transcribe this handwritten answer exactly, line by line. Do not correct spelling, maths or facts. ' +
  'Write [unreadable] for words you cannot read. If answers are written in two columns, include both columns. ' +
  'Ignore faint text showing through from the back of the page. Return JSON: {"lines": [..]}.';

export interface PromptPoint {
  id: string;
  text: string;
  mixups: { id: string; description: string }[];
}

export function classifyPrompt(transcript: string, points: PromptPoint[]): string {
  const pts = points
    .map((p) => {
      const m = p.mixups.length ? ` Mistakes: ${p.mixups.map((x) => `${x.id}=${x.description}`).join('; ')}.` : '';
      return `- ${p.id}: ${p.text}.${m}`;
    })
    .join('\n');
  return (
    `Student answer:\n"""\n${transcript}\n"""\n` +
    `Marking points:\n${pts}\n` +
    'For each point choose one result: got, missing, partial, mixup, calc_slip, unreadable. ' +
    'Give got when the idea is clearly there in the student\'s own words, even without textbook terms; use mixup only for one of the listed mistakes. ' +
    'If mixup, give the mistake id as mixupId. For got, partial, mixup and calc_slip, copy the exact words from the student answer as evidence, never words from the marking points or mistakes. ' +
    'Return JSON only: {"results":[{"pointId","result","mixupId","evidence"}]}.'
  );
}

export interface CheckPoint {
  text: string;
  lookFor?: string[];
  mixups: { id: string; description: string }[];
}

/**
 * One marking point at a time (on-device friendly). The cloud-drafted lookFor phrases turn an open
 * judgement into narrow matching; codeHint is a phrase code found in the answer, if any.
 */
export function checkPointPrompt(answer: string, point: CheckPoint, codeHint?: string, style: 'strict' | 'lenient' = 'strict'): string {
  const look = point.lookFor?.length ? `A correct answer might say: ${point.lookFor.map((l) => `"${l}"`).join('; ')}.\n` : '';
  const wrong = point.mixups.length ? `Wrong ideas: ${point.mixups.map((m) => `${m.id}="${m.description}"`).join('; ')}.\n` : '';
  const hint = codeHint ? `Possibly relevant words in the answer: "${codeHint}".\n` : '';
  return (
    `Student answer:\n"""\n${answer}\n"""\n` +
    `Marking point: ${point.text}\n${look}${wrong}${hint}` +
    'Does the student answer express this marking point, in any wording? First copy the exact words from the student answer that show it (empty if none). ' +
    (style === 'lenient'
      ? 'Mark like a generous teacher: give got if the main idea is there, even briefly, vaguely or only through an example; give partial if any relevant part of it is there. '
      : '') +
    'Then choose: got (clearly there), partial (only part of it), missing (not there)' +
    (point.mixups.length ? ', mixup (the answer states one of the wrong ideas; give its id)' : '') +
    ', unreadable. Return JSON only.'
  );
}

export function schemePrompt(questionPaper: string, syllabus: string, teacherKey?: string): string {
  const key = teacherKey?.trim()
    ? `\n\nTEACHER'S ANSWER KEY (the authority: use these answers, and base the marking points on what it expects; do not demand more than it does):\n${teacherKey.trim()}`
    : '';
  return (
    'You are given a question paper and the syllabus chapter it covers. For every question on the paper, in order: ' +
    'give its number (qNo), the question text, its maximum marks as printed on the paper, and an answer key ' +
    '(for multiple choice: the correct option letter and its text, e.g. "B. Random Forest"; otherwise a concise model answer). ' +
    'Then list the marking points a teacher would award marks for; the point marks must add up to the question maximum. ' +
    'Use half marks where natural (a 2-mark answer usually has two 1-mark points). For each point give: the point text, marks, ' +
    'the concept it tests (short name from the syllabus), the skill (explain, setup, calculate, recall, diagram, write), ' +
    'lookFor: 2 to 4 short phrases (2 to 6 words) that a correct student answer would typically contain for this point, including plain everyday wordings a student might use ' +
    '(these are used to check answers automatically, so keep them short and literal), ' +
    'and up to 3 common student mistakes (for multiple choice: the tempting wrong options). Return JSON matching the schema. Do not invent questions.\n\n' +
    `QUESTION PAPER:\n${questionPaper}\n\nSYLLABUS CHAPTER:\n${syllabus}${key}`
  );
}

export interface ReteachInput {
  grade: string;
  subject: string;
  chapter: string;
  conceptName: string;
  mixupDescriptions: string[];
}

export function reteachPrompt(r: ReteachInput): string {
  const m = r.mixupDescriptions.length ? ` Common mistakes: ${r.mixupDescriptions.join('; ')}.` : '';
  return (
    `Grade ${r.grade} ${r.subject}, chapter ${r.chapter}. Students struggle with the concept "${r.conceptName}".${m} ` +
    'Write a 10 to 15 minute reteaching activity and 5 practice questions with answers. Return JSON.'
  );
}

export function feedbackPrompt(pointsAndResults: string): string {
  return (
    `From these marking results for one student's answers:\n${pointsAndResults}\n` +
    'Write 2 to 3 short, kind, specific sentences on what they did well and one thing to practise. ' +
    'No grades, no labels about the student. Return JSON {"note": "..."}.'
  );
}

// ---------------------------------------------------------------------------------------------
// Detailed answer key (cloud; public material only: the question, its key and marking points).

export interface DetailInput {
  subject: string;
  chapter: string;
  qNo: string;
  question: string;
  maxMarks: number;
  answerKey: string;
  points: { text: string; marks: number }[];
  mcq: boolean;
}

export function detailPrompt(d: DetailInput, syllabus: string): string {
  const pts = d.points.map((p, i) => `${i + 1}. ${p.text} (${p.marks} mark${p.marks === 1 ? '' : 's'})`).join('\n');
  return (
    `Subject: ${d.subject}. Chapter: ${d.chapter}.\n` +
    `Question ${d.qNo} (${d.maxMarks} marks): ${d.question}\nAnswer key: ${d.answerKey}\nMarking points:\n${pts}\n\n` +
    (d.mcq
      ? 'Write the worked solution as 2 to 3 short steps: why the correct option is right and why the most tempting wrong options are wrong. '
      : 'Write a complete worked solution a teacher can mark against, as 3 to 8 numbered steps in full sentences, showing any formulas, working or examples a full-marks answer would give. ') +
    'markingNotes: one or two sentences on how to award the marks (what to accept, including plain wordings, and what not to accept). ' +
    'topic: the syllabus topic this question tests (a few words). bloom: the Bloom level the question demands. ' +
    'figureSvg: ONLY if the question asks students to draw, sketch, label or show a diagram, flowchart, graph or table, or a small labelled diagram would clearly help a teacher, ' +
    'give a clean SVG (viewBox about 600 by 360, simple shapes, arrows and text labels in font-family sans-serif, dark text on a white background, ' +
    'no scripts, no images, no links, no CSS); otherwise give an empty string. figureTitle: a short caption, or empty. Return JSON.\n\n' +
    `SYLLABUS (for topic names):\n${syllabus.slice(0, 4000)}`
  );
}

/** Teacher asked for an illustration of this question (cloud, public material only). */
export function figurePrompt(d: DetailInput): string {
  return (
    `Subject: ${d.subject}. Question ${d.qNo}: ${d.question}\nAnswer key: ${d.answerKey}\n\n` +
    'Draw ONE clear, labelled teaching diagram that illustrates the correct answer (for example a graph, flowchart, labelled sketch or comparison). ' +
    'Give a clean SVG: viewBox about 640 by 380, simple shapes, arrows, axes and short text labels in font-family sans-serif, dark text on a white background, ' +
    'at most 3 accent colours, no scripts, no images, no links, no CSS, no foreignObject. figureTitle: a short caption. Return JSON.'
  );
}

// ---------------------------------------------------------------------------------------------
// Lesson plan (cloud; ONLY class-level aggregates from groups of 5+ and public curriculum names).

export interface LessonPlanInput {
  grade: string;
  subject: string;
  chapter: string;
  periods: number;
  minutesPerPeriod: number;
  /** Concepts the class lost marks on, with rounded class-level share and the most common mix-ups. */
  concepts: { name: string; lostPct: number; mixups: string[] }[];
}

export function lessonPlanPrompt(r: LessonPlanInput): string {
  const cs = r.concepts
    .map((c) => `- ${c.name}: about ${c.lostPct}% of the class lost marks.${c.mixups.length ? ` Common mix-ups: ${c.mixups.join('; ')}.` : ''}`)
    .join('\n');
  return (
    `You are an experienced school teacher planning a reteaching lesson for grade ${r.grade} ${r.subject}, chapter "${r.chapter}". ` +
    `After a class test, these concepts need reteaching:\n${cs}\n\n` +
    `Write a structured, period-wise lesson plan for exactly ${r.periods} period${r.periods === 1 ? '' : 's'} of ${r.minutesPerPeriod} minutes, giving most time to the weakest concepts and directly correcting the mix-ups. ` +
    'For each period give: the concept(s) covered with a short explanation; 2 to 4 learning objectives; 2 to 4 learning outcomes ("Students will be able to ...") each tagged with a Bloom level; ' +
    'the teacher-learning process as Engage, Explore, Explain, Elaborate and Evaluate (each 1 to 3 concrete sentences a teacher can follow, using classroom-friendly activities, examples and board work); ' +
    'assessment items (quick checks, exit ticket); resources (blackboard, chart, worksheet, textbook pages; no websites); ' +
    'and 21st century skills with how the period builds each (Critical thinking, Communication, Collaboration, Creativity). ' +
    'Also give a title, the topic, a book or reference (e.g. the class textbook), the chapter names, and 5 practice questions with answers that target the mix-ups. ' +
    'Do not mention individual students. Return JSON.'
  );
}

// ---------------------------------------------------------------------------------------------
// Student profile summary (student data: on-device only). Input is computed figures, no names.

export function studentSummaryPrompt(profile: string): string {
  return (
    `These are one student's results across class tests, computed by the teacher's app:\n${profile}\n\n` +
    'Write for the teacher: summary = 2 short sentences on how the student is doing, naming their strongest subject or topics and where they lose marks; ' +
    'nextSteps = 2 or 3 specific, practical things to work on next (each one short sentence). Be kind and factual; use only the figures given; no labels about the student. Return JSON only.'
  );
}

// ---------------------------------------------------------------------------------------------
// Sheet feedback (student data: on-device, or cloud only with the teacher's OK for this sheet).

export interface FeedbackPoint {
  text: string;
  result: string;
  mistake?: string;
}

export function sheetFeedbackPrompt(question: string, answerKey: string, answer: string, lost: FeedbackPoint[]): string {
  const pts = lost
    .map((p, i) => `${i + 1}. ${p.text} (${p.result === 'mixup' && p.mistake ? `wrong idea: ${p.mistake}` : p.result})`)
    .join('\n');
  return (
    `Question: ${question}\nCorrect answer: ${answerKey}\nStudent answer:\n"""\n${answer}\n"""\n` +
    `The student lost marks on these points:\n${pts}\n` +
    'For each point, in order: studentWrote = the exact words from the student answer that relate to it (empty if they wrote nothing on it); ' +
    'correction = the correct idea in one short sentence; why = one short sentence on why it matters. ' +
    'Then overall = one kind, specific sentence of feedback for this answer. Return JSON only.'
  );
}
