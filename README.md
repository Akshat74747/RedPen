<h1 align="center">RedPen</h1>

<p align="center">
  <strong>Understand every student, not just their score.</strong>
</p>

<p align="center">
  <em>A test should tell a teacher more than a number. RedPen turns every test into a clear picture of the class and of each child in it:<br/>which ideas landed, which mix-ups keep coming back, and what to teach next. Gemini Nano does the checking on the teacher's laptop,<br/>so children's work never leaves the classroom.</em>
</p>

<p align="center">
  <a href="https://redpen-516210.web.app"><strong>Live demo</strong></a> ·
  <a href="ARCHITECTURE.md"><strong>Architecture</strong></a> ·
  <a href="docs/TESTING.md"><strong>Measured results</strong></a>
</p>

<p align="center">
  <img alt="Firebase AI Logic" src="https://img.shields.io/badge/Firebase_AI_Logic-FFCA28?style=for-the-badge&logo=firebase&logoColor=black" />
  <img alt="Gemini Nano" src="https://img.shields.io/badge/Gemini_Nano_on--device-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white" />
  <img alt="Chrome" src="https://img.shields.io/badge/Chrome_Prompt_API-1a73e8?style=for-the-badge&logo=googlechrome&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React_19-20232a?style=for-the-badge&logo=react&logoColor=61DAFB" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/License-Apache_2.0-6366f1?style=for-the-badge" />
</p>

<p align="center">
  <a href="#the-idea">The idea</a> ·
  <a href="#how-firebase-ai-logic-is-used">Firebase AI Logic</a> ·
  <a href="#features">Features</a> ·
  <a href="#safety-and-privacy">Safety and privacy</a> ·
  <a href="#measured-results">Results</a> ·
  <a href="#judge-quick-start">Judge quick start</a> ·
  <a href="#run-it-yourself">Run it yourself</a> ·
  <a href="#project-structure">Project structure</a>
</p>

<p align="center">
  <img src="app/public/landing/student.jpg" alt="A student profile in RedPen: average by subject against the class, strengths, areas to improve and repeated mix-ups" width="900" />
</p>

---

## The idea

Most tests end in a column of totals. A total says a student scored 31 out of 50. It does not say *why*: that she has understood probability but keeps confusing semi-structured data with unstructured data, or that half the class lost marks on overfitting for the same reason. Teachers know this matters. They rarely have the hours to dig it out of a stack of answer sheets, so the next lesson repeats the chapter instead of fixing the gap.

AI could do that digging, but most AI marking tools need every child's handwriting uploaded to a server. For a school, that is often a non-starter.

RedPen is built on one premise: **the AI should come to the children's work, not the other way round.**

- **Gemini Nano runs in Chrome on the teacher's laptop** through Firebase AI Logic. It reads each answer sheet and checks each answer against the marking scheme on the device.
- **The cloud only ever sees public material:** the question paper, the syllabus, concept names and class-level counts. It drafts the answer key and the lesson plans, the jobs that need a bigger model and touch no student data.
- **Code checks the model.** Every "got it" must quote the student's own words, code verifies the quote and the arithmetic, and the teacher confirms every mark.
- **Confirmed marks become understanding:** class insights, a profile for every student, a reteaching lesson plan, written feedback, and a school-wide view for the head of department.

```mermaid
flowchart LR
    P["Question paper<br/>+ syllabus<br/>(public)"] --> C["Cloud: Gemini<br/>drafts the answer key"]
    C --> K["Answer key<br/>teacher approves"]
    S["Answer sheet photos<br/>(private)"] --> N["On this laptop: Gemini Nano<br/>reads and checks each answer"]
    K --> N
    N --> V["Code checks<br/>quotes + arithmetic"]
    V --> T["Teacher confirms<br/>every mark"]
    T --> I["Class insights"]
    T --> SP["Student profiles"]
    T --> F["Feedback for each student"]
    I --> L["Cloud: lesson plan<br/>from concept names + rounded %"]
    I --> SC["School view<br/>class-level counts only"]

    style C fill:#eef0ff,stroke:#6366f1,color:#1e1b4b
    style L fill:#eef0ff,stroke:#6366f1,color:#1e1b4b
    style N fill:#e6f6ef,stroke:#1f8a5b,color:#0b3d2a
    style V fill:#fff4e5,stroke:#e08a2c,color:#4a2a00
    style T fill:#fff4e5,stroke:#e08a2c,color:#4a2a00
```

Green runs on the laptop, indigo runs in the cloud, orange is plain code and the teacher. A full technical breakdown with more diagrams is in [`ARCHITECTURE.md`](ARCHITECTURE.md).

---

## How Firebase AI Logic is used

Every model call in the app goes through one module, [`app/src/ai/hybrid.ts`](app/src/ai/hybrid.ts). It is the only file that calls `getGenerativeModel`, and a test enforces that.

```ts
getGenerativeModel(ai, {
  mode,                       // ONLY_ON_DEVICE or ONLY_IN_CLOUD, never PREFER_*
  onDeviceParams: {
    createOptions: { expectedInputs: [{ type: 'text' }, { type: 'image' }] },
    promptOptions: { responseConstraint: schema },          // structured output on Nano
  },
  inCloudParams: {
    model: 'gemini-3.8-flash',
    generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema,
                        temperature: 0, thinkingConfig: { thinkingLevel: 'LOW' } },
  },
});
```

| Task | Inference mode | Why |
|---|---|---|
| Read a handwritten answer sheet (image to text) | `ONLY_ON_DEVICE` | A child's handwriting is personal data. The name area is blacked out first. |
| Check each marking point (quote first, then judge) | `ONLY_ON_DEVICE` | Uses the child's answer. |
| Red-pen feedback on a sheet | `ONLY_ON_DEVICE` | Uses the child's answers and results. |
| Student summary on the profile | `ONLY_ON_DEVICE` | Uses the child's results across tests. |
| Draft the answer key and marking scheme | `ONLY_IN_CLOUD` | Public material only; a 35-question paper needs a bigger model. |
| Worked solutions and teaching illustrations | `ONLY_IN_CLOUD` | Public material only. |
| Reteaching lesson plan | `ONLY_IN_CLOUD` | Only concept names, common mix-ups and class-level percentages (groups of 5 or more, rounded to 10%). |

**Five rules the code enforces:**

1. **One schema, both backends.** The same JSON schema is set as `responseConstraint` on Nano and as `responseJsonSchema` in the cloud. Every reply is parsed and validated; an invalid reply is retried once, then fails safe to "Check this" or manual entry.
2. **The SDK is asked where it ran.** After every call, `response.inferenceSource` is checked. If a request containing student data comes back `IN_CLOUD` without the teacher's consent, `runAI` throws a `PrivacyViolationError` and nothing is used.
3. **No silent fallback.** `PREFER_ON_DEVICE` and `PREFER_IN_CLOUD` are never used (a test scans the code for them). When Nano is unavailable for student data, `runAI` throws `NeedsConsentError` and the UI shows a consent dialog with the exact masked image that would be sent. "No, I'll type it" keeps everything on the laptop.
4. **Cloud plans, device applies.** Nano reads neat handwriting well but is weaker at open-ended judgement. So the cloud drafts the marking scheme from the public question paper, including 2 to 4 short "look for" phrases per marking point. Nano then checks one point at a time against those phrases. Measured on the same sheets, this cut Nano's marking error per answer from 0.75 to 0.45 marks and the "Check this" flags from 31 to 10.
5. **Visible routing.** Every AI action shows a badge ("On this laptop · 4.2 s" or "Cloud · question paper only"), and **Where AI runs** lists every call with its purpose, where it ran and how long it took. No content is logged.

**App Check** (reCAPTCHA Enterprise) is enforced on both Firebase AI Logic and Firestore. **Anonymous Auth + Firestore** hold only public schemes, concept names and class-level counts, behind shape-checked security rules ([`firestore.rules`](firestore.rules)).

---

## Features

**Try it live:** https://redpen-516210.web.app (free, no sign-up).

### At a glance

| Where | What the teacher does | What they get |
|---|---|---|
| **New test** | Paste or upload the question paper and syllabus | A full answer key in about 22 s: answers, marking points, look-for phrases, common mistakes, worked solutions, Bloom levels, diagrams |
| **Answer key** | Edit and approve; choose strict or lenient marking | A key they trust, and a clear record of how answers will be judged |
| **Answer sheets** | Add the class list, photograph the sheets, mark the name area once | Every sheet read and checked on the laptop, with the name blacked out |
| **Review** | Check each suggestion, tap to change | The sheet with red-pen marks, the quoted evidence, totals from confirmed marks only |
| **Feedback** | One click per sheet | "Student wrote / Correction / Why this matters" notes, written on-device, and a printable marked copy |
| **Insights** | Read | Concepts ranked by how many students lost marks, the top mix-ups and progress since the last test |
| **Lesson plan** | Pick concepts, periods and minutes | A period-wise reteaching plan with objectives, outcomes, the 5E process, assessment and resources |
| **Students** | Click a student | Averages by subject against the class, strengths, areas to improve, repeated mix-ups, skills and an on-device summary |
| **School** | Publish class-level counts; join with a code | The same concept across sections, and the concepts weak in two or more sections |
| **Where AI runs** | Look | The routing table, Nano status, a one-click model download and a log of every AI call |

---

### 1. Student profiles: every child, not an average

Click any student on the **Students** page to open their profile. It is computed on the laptop from confirmed marks across every test the teacher has marked for them, in every subject.

- **Average by subject:** a ring chart with one colour per subject and the overall average in the centre, next to labelled bars that show each subject against the class average (for example "Mathematics for ML 87%, 16 points above the class").
- **Strengths:** topics where the student scored 75% or more *and* at or above the class average, so a topic everybody found easy does not count as a personal strength.
- **Areas to improve:** the lowest-scoring topics under 60%, with the class figure beside each one.
- **Repeated mix-ups:** the specific misconceptions this student made, quoted from the marking scheme, with the topic they belong to (for example "Stating K is the number of nearest neighbours", Unsupervised learning).
- **Skills:** the student's score by type of thinking (recall, explain, set up, calculate, diagram, write), so a teacher can see whether a student struggles with ideas or with working.
- **Every test:** a list of the student's tests with their score on each.
- **Summary for the teacher:** an optional short summary written by **Gemini Nano on the laptop** from the figures on the page. No name is used in the prompt.
- **Teacher's note:** a private free-text note per student, stored only on the laptop.

Profiles appear only after **3 confirmed tests**. Fewer than that is not enough evidence to describe a child, so the page says so instead of guessing.

### 2. Class insights: what the class did not understand

The **Insights** tab turns confirmed marks into a picture of the class.

<p align="center"><img src="app/public/landing/insights.jpg" alt="Insights: concepts ranked by the share of students who lost marks, with the top mix-ups" width="850" /></p>

- **Headline figures:** sheets confirmed, class average, the number of concepts where 40% or more of the class lost marks, and how many groups were hidden because they had fewer than 5 students.
- **Concepts ranked by the share of students who lost marks**, not by average score, so a concept that half the class missed rises to the top even if a few students aced it.
- **Why they lost marks:** each concept shows how many students got it, missed it, got it partly right, made a known mix-up or slipped in a calculation, with the most common mix-ups written out.
- **Follow-up against earlier tests:** when the same concept appears in an earlier test of the same class, RedPen shows the share who lost marks then and now, so a teacher can see whether the last reteach worked.
- **Small groups hidden:** any concept with fewer than 5 students is shown as hidden, never as a number.

### 3. Reteaching lesson plans

From Insights, **Create lesson plan** turns the weakest concepts into a plan a teacher can walk into class with.

- **The teacher chooses** which concepts to cover, how many periods and how many minutes per period. **Draft reteach** on a single concept makes a one-period plan.
- **Each period lists:** the concept, the learning objective, outcomes tagged with Bloom levels, the 5E process (Engage, Explore, Explain, Elaborate, Evaluate) with timings, assessment, resources and 21st century skills.
- **Practice questions with answers** at the end.
- **Copy text, Download PDF, or save** it with the test. Saved plans can be reopened or deleted.
- **"Exactly what was sent"** shows the precise payload that went to the cloud: concept names, the mix-up descriptions from the marking scheme, and class-level percentages rounded to the nearest 10%, from groups of 5 or more. Nothing else can pass the outbound guard.

### 4. Feedback students can use

On any reviewed sheet, **Write feedback** asks Gemini Nano, on the laptop, to explain each lost mark.

- **One card per question where marks were lost:** *Student wrote* (a quote from the answer), *Correction* and *Why this matters*, tagged Major or Minor with its mark impact.
- **Every quote is checked** against the student's transcript in code; a quote that is not really there is dropped.
- **An overall note** that is kind and specific, with no labels about the child.
- **Marked copy** prints the sheet with the red-pen marks and the feedback, ready to hand back.

### 5. Answer key in about 22 seconds

**New test** asks for the subject and chapter, the class, the question paper and the syllabus chapter. The question paper can be pasted or uploaded as a PDF; the text is extracted on the laptop with pdf.js. An optional teacher answer key can be added. No student information is used to draft the key.

The cloud drafts the key in parallel chunks of 9 questions and merges them in order. For each question it writes:

- the model answer and the **marking points**, with marks that add up to the question's total (checked in code);
- **2 to 4 "look for" phrases** per point, describing how a correct answer usually says it;
- **common mistakes and mix-ups**, which later power insights and profiles;
- the **concept** and the **skill** each point tests;
- on request, a **worked solution**, **marking notes**, the **Bloom level** and, where it helps, a **teaching diagram** (an SVG that is sanitised in code and only ever rendered as an image).

<p align="center"><img src="app/public/landing/key.jpg" alt="Answer key: worked solution, marks distribution, marking notes, Bloom level and a teaching diagram beside the question paper" width="850" /></p>

The **Answer key** tab shows the question paper beside the key. The teacher can expand any question, edit every answer, point, mark, look-for phrase and mistake, and then approve. Nothing is marked until the key is approved.

**Marking style:**
- **Strict** gives marks only for what the scheme asks for.
- **Lenient** upgrades "partly right" to "got it", and "missing" to "partly right", when a look-for phrase is clearly present in the answer. Known mix-ups are never forgiven.

### 6. Answer sheets read and checked on the laptop

On the **Answer sheets** tab, the teacher adds the class list (one "roll number, name" per line; names never leave the laptop), uploads photos of each sheet and draws a box around the name area once. **Read on this laptop** queues every sheet for Gemini Nano.

For each sheet, on the device:

1. **Prepare the image:** each page is downscaled to 1024 px and the name area is blacked out on page 1.
2. **Read:** Nano transcribes each page into lines.
3. **Split:** code splits the lines into answers by question number, matching labels only at the start of a line and only for real question numbers, so "4." inside an answer or a decimal never causes a false split.
4. **Multiple choice:** code reads the chosen letter (the last one written, since students correct themselves) and compares it with the key.
5. **Written answers:** for each marking point, code first looks for the look-for phrases, then Nano is asked one narrow question: quote the evidence, then decide *got*, *partly*, *missing*, *mix-up* or *calculation slip*.
6. **Check:** code verifies every quote and every equation, applies the marking style and suggests marks.

Everything is saved in the browser's IndexedDB. Sheets show their status as they move through the queue (reading, marking, ready, confirmed).

**Without Gemini Nano**, the teacher sees a consent dialog with the *exact masked image* that would be sent. "Yes, send this image" reads that one sheet in the cloud, and the result is badged "Cloud". **"No, I'll type it"** opens a typing page where the teacher types the answers and code suggests marks from the look-for phrases, with no AI at all.

### 7. Review: the teacher decides every mark

<p align="center"><img src="app/public/landing/review.jpg" alt="Review: the sheet with red-pen marks beside each answer and the quoted evidence highlighted" width="850" /></p>

- **The sheet photo with red-pen marks:** ticks, crosses, circled part-marks and the total, placed beside each answer. Marks can be dragged, and the ink can be hidden.
- **Each answer beside it**, with the quoted evidence highlighted and every marking point's result and reason.
- **One tap** changes a result or a mark. Anything the verifier could not confirm is marked **Check this**.
- **Totals come only from marks the teacher confirms.**
- **Lines not linked to a question** are listed, so nothing the student wrote is silently lost.
- The student's name links straight to their profile.

### 8. School view for heads of department

<p align="center"><img src="app/public/landing/school.jpg" alt="School view: the same concepts across three sections, as a heatmap of the share of students who lost marks" width="850" /></p>

- **Teachers publish** from Insights with **Share with your school**. Only concept names and per-concept counts from groups of 5 or more are written, and the card shows exactly what is published. Never names, answers, photos or individual marks.
- **The head of department** sees the same concepts across sections as a heatmap (darker means more students lost marks), the number of concepts weak in two or more sections, and a **Weak across sections** list worth a department-wide reteach. Groups under 5 show as "hidden".
- **Joining** uses a code that fixes the role (teacher or head of department). The Firestore rules check the code, so a client cannot give itself a role.

### 9. Where AI runs

The **Where AI runs** page shows:

- **The routing table:** every AI task and where it is allowed to run.
- **This laptop:** Gemini Nano status (available, downloading or unavailable), with a **Prepare on-device model** button that starts the one-time download.
- **The cloud model**, and the last call's latency.
- **Recent AI calls:** purpose, where it ran, how long it took and whether the output was valid. No content.

The sidebar always shows whether on-device AI is ready on this laptop.

### 10. Tests dashboard and demo class

- **Tests** lists every test with its subject colour, progress (sheets confirmed out of total) and counts of tests, sheets confirmed, sheets ready to review and students.
- **Try the demo class** (on the home page) or **Load demo class** (under Tests) loads a complete fictional class: a Data Science unit test with 4 handwritten sheets to read, 26 pre-marked students, a later Data Science quiz, and earlier tests in Statistics, Python Programming and Mathematics for ML, so insights, follow-ups, profiles and the school view all have data from the first click.
- **Delete this test's student data** removes the roster, photos, transcripts and marks for a test from the laptop.

---

## Safety and privacy

| Safeguard | What it does | Where |
|---|---|---|
| **The teacher decides** | AI results are suggestions. Totals come only from confirmed marks. | [`core/marks.ts`](app/src/core/marks.ts) |
| **Evidence verifier** | Every "got" or "partly" must quote the student's answer. Short quotes (40 characters or less) may differ by a few characters, but numbers and short tokens must match exactly ("10 N" never matches "10 kg"). A quote that is not there becomes **Check this**. | [`core/verifier.ts`](app/src/core/verifier.ts) |
| **Arithmetic checker** | Equations in answers are evaluated by a small safe parser in code, never by the model. A wrong result becomes a calculation slip. | [`core/arithmetic.ts`](app/src/core/arithmetic.ts) |
| **Name masking** | The name area is blacked out before any model sees a page. | [`marking/processSheet.ts`](app/src/marking/processSheet.ts) |
| **Outbound guard** | Everything that leaves the device passes an exact-field allowlist per payload type, then a content scan against roster names, roll numbers, transcript lines and evidence quotes. | [`core/outboundGuard.ts`](app/src/core/outboundGuard.ts) |
| **Small groups hidden** | Concept counts for fewer than 5 students are never shown or published. Firestore rules reject them too. | [`core/aggregate.ts`](app/src/core/aggregate.ts), [`firestore.rules`](firestore.rules) |
| **Rounded percentages** | Lesson plans receive class percentages rounded to the nearest 10%. | [`core/lessonPlan.ts`](app/src/core/lessonPlan.ts) |
| **Consent before cloud** | No silent fallback. Student work reaches the cloud only after the teacher approves the exact masked image. | [`ai/hybrid.ts`](app/src/ai/hybrid.ts), [`ui/shared/ConsentDialog.tsx`](app/src/ui/shared/ConsentDialog.tsx) |
| **No labels** | No grades about the child, no screening for learning conditions. Feedback is kind and specific. | prompts in [`ai/prompts.ts`](app/src/ai/prompts.ts) |
| **Local by default** | Rosters, photos, transcripts, marks, feedback and notes live only in the browser's IndexedDB. | [`data/localStore.ts`](app/src/data/localStore.ts) |
| **App Check** | reCAPTCHA Enterprise, enforced on Firebase AI Logic and Firestore. | [`data/firebase.ts`](app/src/data/firebase.ts) |

**Limits, stated honestly:**
- If a teacher consents, a masked sheet image is read in the cloud.
- Gemini Nano needs a capable desktop (see below).
- Nano's suggested marks are stricter than a lenient teacher, which is why the teacher confirms every mark.
- Nano reads neat handwriting well; messy handwriting produces more "Check this" flags.

---

## Measured results

Every number below is measured, not a target. Method and full tables are in [`docs/TESTING.md`](docs/TESTING.md).

| What | Result |
|---|---|
| Answer key from the question paper | 35/35 questions found, marks add up on every question, multiple-choice key **20/20** against the official key, about 22 s with parallel drafting |
| Gemini Nano reading neat handwriting (4 developer-written sheets, 8 pages) | **95.3%** word accuracy, **99%** digit accuracy |
| "Cloud plans, device applies" on Nano (same 4 sheets) | Error per answer 0.75 → **0.45** marks; "Check this" flags 31 → **10**; marking time 764 s → **218 s** |
| Real exam scripts (50 students, 179 pages, public research dataset, cloud path) | **94%** of answered questions located; student totals correlate with the teacher at **r = 0.76** |
| Strict vs lenient marking (10 of those students) | Within 0.5 mark of the teacher on **63%** of answers, up from 57% |
| Gemini Nano speed on a laptop | About 6 s per page to read, about 2 s per marking decision |

---

## Judge quick start

1. Open **https://redpen-516210.web.app** in desktop Chrome.
2. Click **Try the demo class** on the home page. This loads a fictional class with 4 handwritten sheets to read, 26 pre-marked students, and earlier tests in three more subjects.
3. **Answer sheets → Read 4 on this laptop.**
   - With Gemini Nano: sheets are read on the laptop (badge "On this laptop").
   - Without Nano: the consent dialog shows the masked image. "Yes" reads it in the cloud; "No, I'll type it" opens the manual path.
4. **Review** a sheet, then **Write feedback** and **Marked copy**.
5. **Insights → Create lesson plan.**
6. **Students** → click any student to open their profile.
7. **School:** join with code **`REDPEN-HOD`** (head of department) or **`REDPEN-TEACH`** (teacher), with any name. Publish from Insights; the school view compares three sections.
8. **Where AI runs** shows the routing table, Nano status and a log of every AI call.

### Turning on Gemini Nano in Chrome

- **Hardware:** desktop Chrome on Windows, macOS, Linux or a Chromebook Plus; about 22 GB free disk; a GPU with more than 4 GB VRAM, or 16 GB RAM and 4 or more CPU cores.
- **Flags:** in `chrome://flags`, enable **Prompt API for Gemini Nano with Multimodal Input** (`#prompt-api-for-gemini-nano-multimodal-input`). If the model doesn't appear, also set `#optimization-guide-on-device-model` to *Enabled BypassPerfRequirement*. Restart Chrome.
- **Model download:** in RedPen, open **Where AI runs → Prepare on-device model**. The model downloads once; progress is visible at `chrome://on-device-internals`. When the sidebar shows **On-device AI ready**, reading runs on the laptop.

---

## Tech stack

| Technology | Purpose |
|:---|:---|
| **Firebase AI Logic** (`firebase/ai`, hybrid inference) | Every model call: Gemini Nano on-device, Gemini in the cloud, one schema for both |
| **Gemini Nano** (Chrome Prompt API, multimodal) | Reading sheets, checking marking points, feedback, student summaries |
| **Gemini 3.8 Flash** (thinking LOW) | Answer keys, worked solutions, diagrams, lesson plans |
| **Firebase App Check** (reCAPTCHA Enterprise) | Enforced on AI Logic and Firestore |
| **Firebase Anonymous Auth + Cloud Firestore** | Join codes, membership, public schemes, concept names and class-level counts only |
| **Firebase Hosting** | The live demo |
| **React 19 + Vite + TypeScript** | The app; a small hash router; no UI library |
| **IndexedDB** (`idb`) | Everything about students, on the teacher's laptop |
| **pdf.js** (`pdfjs-dist`) | Question paper text extraction on the laptop |
| **Vitest + fast-check** | Property tests for the verifier, arithmetic, aggregation, guard, profiles and code boundaries |

---

## Run it yourself

**Requirements:** Node 22 or later, and a Firebase project with **AI Logic (Gemini Developer API)**, **Anonymous Auth**, **Firestore** and **App Check (reCAPTCHA Enterprise)** enabled.

```bash
git clone <this repo> && cd <repo>/app
cp .env.example .env.local      # fill in your Firebase web config and reCAPTCHA Enterprise site key
npm install
npm run dev                     # http://localhost:5173
```

- **App Check on localhost:** leave `VITE_APPCHECK_DEBUG_TOKEN` empty on first run, copy the debug token printed in the browser console, register it under App Check > Manage debug tokens, then put it in `.env.local`. Never commit it; production builds blank it.
- **Tests:** `npm test`.
- **Deploy:** `firebase deploy --only hosting,firestore:rules` (the build runs first).
- **Demo school data:** `node scripts/seed-firestore.mjs <projectId>` writes a fictional school, two join codes and three sections' published counts, using your gcloud login.
- **Developer pages:** **Evaluation** runs the marking pipeline over a set of sheets and scores it against a teacher's marks; **Spike** is the original on-device reading test. The scripts in `app/scripts/eval/` run the same pipeline from Node against the cloud model.

### Automated tests

`npm test` runs 72 tests in 17 files (Vitest + fast-check):

| Area | What is checked |
|---|---|
| Verifier | Invented evidence always becomes "Check this"; "10 N" never matches "10 kg" |
| Arithmetic | Every wrong equation is flagged, no correct one is |
| Marks | Totals equal the sum of confirmed marks and never exceed the maximum |
| Aggregation | Groups under 5 are suppressed; counts add up to n; results are deterministic |
| Outbound guard | Names, roll numbers, answer text and evidence are blocked; only allowlisted fields pass |
| Publishing | A full publish payload is scanned for every roster and transcript string |
| Splitter and paper split | Question labels found; no splits on decimals or numbers inside answers |
| Profiles and school view | Strengths, areas to improve, the 3-test gate and weak-in-two-sections logic |
| Marking style and manual marking | Lenient upgrades only with a look-for phrase; mix-ups never forgiven |
| Code boundaries | `ai/` never imports Firestore; one `getGenerativeModel` caller; no `PREFER_*` modes; `core/` stays pure |

---

## Project structure

```
RedPen/
├── app/                              The web app (React + Vite + TypeScript)
│   ├── src/
│   │   ├── ai/                       All model calls
│   │   │   ├── hybrid.ts             The ONLY getGenerativeModel caller: routing, schema, retry, source check
│   │   │   ├── availability.ts       Gemini Nano status
│   │   │   ├── prompts.ts, schemas.ts  Every prompt and JSON schema
│   │   │   ├── scheme.ts, schemeParallel.ts  Answer key drafting (cloud, chunked)
│   │   │   ├── transcribe.ts, classify.ts    Sheet reading and point checking (on-device)
│   │   │   ├── detail.ts             Worked solutions and diagrams (cloud)
│   │   │   ├── lessonPlan.ts         Lesson plans (cloud, guarded)
│   │   │   └── thinking.ts           Thinking level per purpose
│   │   ├── core/                     Pure logic: no Firebase, no DOM
│   │   │   ├── verifier.ts           Evidence quotes checked against the answer
│   │   │   ├── arithmetic.ts         Safe equation evaluator
│   │   │   ├── splitter.ts, paperSplit.ts  Answers by question; papers into chunks
│   │   │   ├── cues.ts, leniency.ts  Look-for phrase matching; strict / lenient
│   │   │   ├── marks.ts              Suggested marks and confirmed totals
│   │   │   ├── aggregate.ts, followup.ts  Class concept stats, suppression, before/after
│   │   │   ├── studentProfile.ts     Profiles: subjects, topics, skills, strengths, mix-ups
│   │   │   ├── school.ts             Cross-section matrix and weak concepts
│   │   │   ├── lessonPlan.ts         Lesson plan input (rounded %) and normalisation
│   │   │   ├── outboundGuard.ts      Allowlist + content scan for anything leaving the device
│   │   │   ├── sheetMarks.ts, svg.ts, manualMarking.ts, ...
│   │   │   └── types.ts
│   │   ├── marking/                  processSheet.ts (the on-device queue), feedback.ts, sensitive.ts
│   │   ├── eval/pipeline.ts          The marking pipeline, shared by the app and the eval scripts
│   │   ├── data/
│   │   │   ├── firebase.ts           App, App Check, Anonymous Auth
│   │   │   ├── firestore.ts          The ONLY Firestore writer
│   │   │   ├── localStore.ts         IndexedDB: tests, classes, sheets, AI log, meta
│   │   │   ├── school.ts             Join, publish
│   │   │   └── seed.ts, seedSubjects.ts  The fictional demo class
│   │   └── ui/                       landing, home, setup, test (key, sheets, insights, lesson plan),
│   │                                 review, students, school, shell (sidebar, Where AI runs), shared
│   ├── public/                       Demo sheets, demo scheme, landing screenshots
│   ├── scripts/eval/                 Node evaluation scripts (cloud path)
│   └── tests/                        Vitest + fast-check
├── demo/                             Fictional question paper, syllabus, scheme and synthetic sheets
├── scripts/                          seed-firestore.mjs, make_synthetic_sheets.py
├── docs/                             TESTING.md (measured results), SUBMISSION.md
├── firestore.rules                   Shape-checked rules; aggregates only
├── ARCHITECTURE.md                   Technical deep-dive with diagrams
├── DISCLOSURE.md                     Data sources and what was built when
└── LICENSE                           Apache-2.0
```

---

## Data and disclosure

All demo content is original or fictional: the question paper, answer key, syllabus, handwriting sheets (rendered by `scripts/make_synthetic_sheets.py`), names and school. A public research dataset was used **locally** to measure accuracy and is not included in this repo. See [`DISCLOSURE.md`](DISCLOSURE.md).

Built during the #BuildHybridAI 2026 submission period. Licensed under [Apache-2.0](LICENSE).
