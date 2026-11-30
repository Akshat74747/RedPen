# RedPen architecture

This document explains how RedPen is built: where each piece of work runs, how student data is kept on the teacher's laptop, how the marking pipeline turns a photo into a confirmed mark, and how confirmed marks become insights, profiles, lesson plans and a school view.

For what the app does from a teacher's point of view, see the [README](README.md). For measured accuracy and speed, see [`docs/TESTING.md`](docs/TESTING.md).

**Contents**

1. [Design principles](#1-design-principles)
2. [System overview](#2-system-overview)
3. [Code layers and boundaries](#3-code-layers-and-boundaries)
4. [The hybrid AI gateway (`runAI`)](#4-the-hybrid-ai-gateway-runai)
5. [Answer key drafting (cloud)](#5-answer-key-drafting-cloud)
6. [Reading and marking a sheet (on-device)](#6-reading-and-marking-a-sheet-on-device)
7. [Code checks: verifier, arithmetic, leniency, marks](#7-code-checks-verifier-arithmetic-leniency-marks)
8. [Consent and the no-AI path](#8-consent-and-the-no-ai-path)
9. [Review and feedback](#9-review-and-feedback)
10. [From marks to understanding: insights, follow-ups, profiles](#10-from-marks-to-understanding-insights-follow-ups-profiles)
11. [Lesson plans and the outbound guard](#11-lesson-plans-and-the-outbound-guard)
12. [School view: publishing and Firestore](#12-school-view-publishing-and-firestore)
13. [Storage on the laptop](#13-storage-on-the-laptop)
14. [Security layers](#14-security-layers)
15. [Routing and UI](#15-routing-and-ui)
16. [Testing and evaluation](#16-testing-and-evaluation)
17. [Failure handling](#17-failure-handling)

---

## 1. Design principles

| Principle | What it means in code |
|---|---|
| **The AI comes to the children's work** | Anything derived from a child's work (images, transcripts, results) is processed with `ONLY_ON_DEVICE`. |
| **The cloud sees only public material** | Question papers, syllabi, concept names, mix-up descriptions from the scheme, and rounded class-level percentages. |
| **No silent fallback** | `PREFER_ON_DEVICE` and `PREFER_IN_CLOUD` are never used. When Nano is unavailable, the teacher decides per sheet. |
| **Trust, then verify** | The SDK's `inferenceSource` is checked after every call. Model output is schema-validated. Quotes and arithmetic are verified in code. |
| **Cloud plans, device applies** | The large cloud model writes the marking scheme once per test; the small on-device model applies it one marking point at a time. |
| **The teacher decides** | Every AI result is a suggestion. Totals, insights and profiles come only from confirmed marks. |
| **Small groups stay hidden** | Any concept count from fewer than 5 students is suppressed in code and rejected by Firestore rules. |
| **Pure core** | All rules that matter (verification, arithmetic, aggregation, profiles, the guard) are pure functions in `core/`, covered by property tests. |

---

## 2. System overview

```mermaid
flowchart TB
    subgraph Laptop["Teacher's laptop: Chrome"]
        UI["RedPen web app<br/>React 19"]
        IDB[("IndexedDB<br/>rosters, photos, transcripts,<br/>marks, feedback, notes, plans")]
        Nano["Gemini Nano<br/>Chrome Prompt API"]
        Core["core/: pure logic<br/>verifier, arithmetic, aggregation,<br/>profiles, outbound guard"]
        UI <--> IDB
        UI --> Core
        UI -- "ONLY_ON_DEVICE<br/>via Firebase AI Logic" --> Nano
    end

    subgraph Firebase["Firebase project"]
        AC["App Check<br/>reCAPTCHA Enterprise<br/>(enforced)"]
        AIL["Firebase AI Logic<br/>Gemini Developer API"]
        Gem["Gemini 3.8 Flash<br/>thinking LOW"]
        Auth["Anonymous Auth"]
        FS[("Cloud Firestore<br/>schemes, concept names,<br/>class-level counts")]
        Host["Firebase Hosting"]
        AIL --> Gem
    end

    Host -. "serves the app" .-> UI
    UI -- "ONLY_IN_CLOUD<br/>public material only" --> AC
    AC --> AIL
    UI -- "aggregates only,<br/>after the outbound guard" --> AC
    AC --> FS
    UI --> Auth

    style Laptop fill:#f2fbf6,stroke:#1f8a5b
    style Firebase fill:#f3f2ff,stroke:#6366f1
    style IDB fill:#fff,stroke:#1f8a5b
    style FS fill:#fff,stroke:#6366f1
```

There is no RedPen server. The app is a static site on Firebase Hosting. Every request from the app to Firebase AI Logic and Firestore carries an App Check token; enforcement is on for both.

**What goes where:**

| Data | Laptop (IndexedDB) | Gemini Nano | Cloud Gemini | Firestore |
|---|:---:|:---:|:---:|:---:|
| Roster names, roll numbers | yes | no | no | no |
| Sheet photos | yes | masked | only with consent, masked | no |
| Transcripts, answers, evidence quotes | yes | yes | only with consent | no |
| Confirmed marks, feedback, teacher notes | yes | feedback and summary input | no | no |
| Question paper, syllabus, answer key | yes | point text and look-for phrases | yes | scheme, when published |
| Concept names, mix-up descriptions | yes | yes | yes (lesson plans) | yes, when published |
| Class-level concept counts (n of 5 or more) | yes | no | rounded to 10% | yes, when published |

---

## 3. Code layers and boundaries

```mermaid
flowchart LR
    UI["ui/<br/>pages and components"] --> MK["marking/<br/>sheet queue, feedback"]
    UI --> DATA["data/<br/>IndexedDB, Firestore,<br/>demo seed"]
    UI --> AI["ai/<br/>prompts, schemas,<br/>hybrid gateway"]
    MK --> EV["eval/pipeline.ts<br/>shared marking pipeline"]
    MK --> AI
    MK --> DATA
    EV --> CORE["core/<br/>pure logic"]
    AI --> CORE
    DATA --> CORE
    UI --> CORE
    AI -. "never imports" .-> FSW["data/firestore.ts"]

    style CORE fill:#fff4e5,stroke:#e08a2c
    style AI fill:#eef0ff,stroke:#6366f1
    style DATA fill:#e6f6ef,stroke:#1f8a5b
```

| Folder | Responsibility | Rules (enforced by `tests/boundaries.test.ts`) |
|---|---|---|
| `core/` | Verifier, arithmetic, splitter, cues, leniency, marks, aggregation, follow-ups, profiles, school matrix, lesson-plan input, outbound guard, SVG sanitiser, types | No Firebase, no DOM. Pure and deterministic. |
| `ai/` | Prompts, JSON schemas, the `runAI` gateway, scheme drafting, details and diagrams, lesson plans, Nano availability | Never imports Firestore. `hybrid.ts` is the only `getGenerativeModel` caller. No `PREFER_*` modes. |
| `eval/` | `runStudent`: the marking pipeline with the model caller injected | Runs unchanged in Chrome (on-device) and in Node (cloud evaluation scripts). |
| `marking/` | The on-device sheet queue (`processSheet.ts`), sheet feedback, sensitive-context builder | |
| `data/` | `firebase.ts` (app, App Check, auth), `firestore.ts` (the only Firestore writer), `localStore.ts` (IndexedDB), `school.ts` (join, publish), demo seed | Every Firestore write passes the outbound guard. |
| `ui/` | Landing page, tests dashboard, new test, answer key, sheets, review, insights, lesson plans, students, school, Where AI runs | |

---

## 4. The hybrid AI gateway (`runAI`)

Every model call goes through `runAI` in [`app/src/ai/hybrid.ts`](app/src/ai/hybrid.ts). The caller states the purpose, whether the prompt contains student data, whether the teacher consented to the cloud for this item, the prompt parts and a JSON schema.

```mermaid
flowchart TD
    R["runAI(purpose, studentData,<br/>cloudConsent, parts, schema)"] --> Q1{"studentData?"}
    Q1 -- "no" --> CLOUD["mode = ONLY_IN_CLOUD"]
    Q1 -- "yes" --> Q2{"cloudConsent?"}
    Q2 -- "yes" --> CLOUD
    Q2 -- "no" --> Q3{"Force cloud<br/>(dev toggle)?"}
    Q3 -- "yes" --> NC["throw NeedsConsentError<br/>UI shows consent dialog"]
    Q3 -- "no" --> DEV["mode = ONLY_ON_DEVICE"]
    CLOUD --> BUILD["getGenerativeModel(mode,<br/>onDeviceParams.responseConstraint = schema,<br/>inCloudParams.responseJsonSchema = schema)"]
    DEV --> BUILD
    BUILD --> CALL["generateContent(parts)"]
    CALL -- "throws on device" --> NC
    CALL --> SRC{"response.inferenceSource<br/>= IN_CLOUD for student data<br/>without consent?"}
    SRC -- "yes" --> PV["throw PrivacyViolationError<br/>nothing is used"]
    SRC -- "no" --> VAL{"JSON parses and<br/>matches schema?"}
    VAL -- "yes" --> OK["return data, where,<br/>latency; log the call"]
    VAL -- "no, attempt 1" --> CALL
    VAL -- "no, attempt 2" --> INV["throw InvalidModelOutputError<br/>caller fails safe"]

    style NC fill:#fff4e5,stroke:#e08a2c
    style PV fill:#fdecea,stroke:#d64a3e
    style INV fill:#fdecea,stroke:#d64a3e
    style OK fill:#e6f6ef,stroke:#1f8a5b
```

**Details:**

- **One schema, two backends.** The schema is passed as `onDeviceParams.promptOptions.responseConstraint` for Nano and as `inCloudParams.generationConfig.responseJsonSchema` for Gemini, so both return the same shape.
- **Multimodal on-device.** `createOptions.expectedInputs` declares text and image, so Nano can read photos.
- **Cloud settings.** Temperature 0 and thinking level LOW for every purpose ([`thinking.ts`](app/src/ai/thinking.ts)), which roughly halves latency with no measured loss in answer-key quality.
- **Large schemas are kept flat.** Gemini rejects deeply constrained schemas ("too many states"), so lesson plans and details use flat schemas, and code normalises the result.
- **Model download.** `prepareDeviceModel()` calls `initializeDeviceModel()` from a click (Chrome requires a user gesture), with progress shown in **Where AI runs**.
- **Call log.** Each call records purpose, where it ran, latency and validity in memory and in IndexedDB (`aiLog`). No prompt or response content is stored. The badge and the Where AI runs page read this log.

**Purposes:**

| Purpose | Student data | Mode | Caller |
|---|:---:|---|---|
| `scheme` | no | cloud | `ai/scheme.ts`, `ai/schemeParallel.ts` |
| `detail` | no | cloud | `ai/detail.ts` (worked solutions, diagrams) |
| `lessonPlan` | no (aggregates) | cloud | `ai/lessonPlan.ts` |
| `transcribe` | yes | device | `eval/pipeline.ts` via `marking/processSheet.ts` |
| `classify` | yes | device | `eval/pipeline.ts` (per-point checks) |
| `feedback` | yes | device | `marking/feedback.ts` |
| `summary` | yes | device | `ui/students/StudentProfilePage.tsx` |
| `warmup` | no | device | model download |

---

## 5. Answer key drafting (cloud)

```mermaid
sequenceDiagram
    autonumber
    actor T as Teacher
    participant UI as New test page
    participant PDF as pdf.js (laptop)
    participant SP as schemeParallel.ts
    participant G as runAI (ONLY_IN_CLOUD)
    participant N as normalizeDraft (core)

    T->>UI: subject, chapter, class, question paper (text or PDF), syllabus, optional key
    UI->>PDF: extract text on the laptop
    PDF-->>UI: paper text
    UI->>SP: draft
    SP->>SP: chunkPaper(): split into chunks of 9 questions
    par chunk 1
        SP->>G: schemePrompt(chunk 1, syllabus, key)
    and chunk 2
        SP->>G: schemePrompt(chunk 2, ...)
    and chunk 3
        SP->>G: schemePrompt(chunk 3, ...)
    and chunk 4
        SP->>G: schemePrompt(chunk 4, ...)
    end
    G-->>SP: questions per chunk (JSON)
    SP->>N: merge in order, check marks add up,<br/>stable ids, concepts, skills
    N-->>UI: scheme + issues
    UI-->>T: Answer key tab: edit, then approve
```

- **Per question**, the scheme holds: question text, answer key, marking points (text, marks, concept, skill, 2 to 4 `lookFor` phrases, known mix-ups) and the question's maximum marks. Code checks that each question's point marks add up to its maximum and reports any issue to the teacher.
- **Details on request** ([`ai/detail.ts`](app/src/ai/detail.ts)): a worked solution, marking notes, topic, Bloom level and, where useful, a diagram. Diagrams are SVG text drafted by the model, sanitised in code ([`core/svg.ts`](app/src/core/svg.ts): no scripts, no event handlers, no external references) and rendered only through `<img>` as a data URL, never inserted into the page as HTML.
- **Measured:** 35/35 questions, 20/20 multiple-choice answers against the official key, 21.5 s with 4 parallel chunks versus about 56 s for one call.
- **Approval gate.** Sheets cannot be read until the teacher approves the key.

---

## 6. Reading and marking a sheet (on-device)

### 6.1 The sheet queue

[`marking/processSheet.ts`](app/src/marking/processSheet.ts) runs a single-worker queue so Nano handles one sheet at a time.

```mermaid
stateDiagram-v2
    [*] --> new: photos added
    new --> reading: "Read on this laptop"
    reading --> marking: pages transcribed
    marking --> ready: suggestions saved
    reading --> needs_consent: Nano unavailable
    needs_consent --> reading: teacher says Yes (cloud, masked image)
    needs_consent --> ready: teacher types answers (no AI)
    reading --> error
    marking --> error
    error --> reading: retry
    ready --> confirmed: teacher confirms marks
    confirmed --> ready: teacher reopens
```

### 6.2 The pipeline

```mermaid
sequenceDiagram
    autonumber
    participant Q as processSheet
    participant IMG as prepareImage
    participant P as runStudent (eval/pipeline.ts)
    participant N as Gemini Nano (ONLY_ON_DEVICE)
    participant C as core/ checks
    participant DB as IndexedDB

    Q->>IMG: each page: downscale to 1024 px,<br/>black out the name box on page 1
    IMG-->>Q: masked JPEGs
    Q->>DB: save model pages (what the AI saw)
    loop each page
        P->>N: TRANSCRIBE_PROMPT + image
        N-->>P: lines (JSON)
    end
    P->>C: splitAnswers(lines, question numbers)
    C-->>P: answer text per question + unassigned lines
    loop each question
        alt multiple choice
            P->>C: mcqLetter(answer): last capital A to D
            C-->>P: letter, compared with the key in code
        else written answer
            loop each marking point
                P->>C: findCue(answer, lookFor)
                C-->>P: snippet hint, if any
                P->>N: checkPointPrompt(answer, point, hint, style)
                N-->>P: evidence quote, result, mix-up id
            end
            P->>C: verifyResults, applyArithmetic,<br/>applyLeniency, suggestedMarks
            C-->>P: verified results + suggested marks
        end
    end
    Q->>DB: transcript, per-question results and marks,<br/>where it ran, seconds, status = ready
```

**Why one call per marking point.** Asking Nano to judge a whole answer against several points at once produced many unverifiable quotes. Asking one narrow question per point ("quote the part of the answer that matches this point, then decide"), with the cloud-drafted look-for phrases and any phrase code already found, gave measurably better results on the same sheets:

| Measure (4 synthetic students, Gemini Nano) | Whole answer | Per point + look-for |
|---|---|---|
| Mean absolute error per answer (max 2) | 0.75 | **0.45** |
| "Check this" flags | 31 / 108 | **10 / 110** |
| Wall time | 764 s | **218 s** |

**Splitting answers.** [`core/splitter.ts`](app/src/core/splitter.ts) only treats a line as a new answer when it *starts* with a label such as `Q4`, `4.`, `4)` or `Ans 4`, and the number is a real question in the scheme. A "4." in the middle of an answer or a decimal never splits. Two-column lines are handled, and lines that match no question are kept as "unassigned" for the teacher.

**The same code everywhere.** `runStudent` takes the model caller as a parameter. In the app it is `runAI` with `studentData: true`; in `app/scripts/eval/` it is a REST call to the cloud model, which is how the 50-student evaluation was run on exactly the production pipeline.

---

## 7. Code checks: verifier, arithmetic, leniency, marks

```mermaid
flowchart LR
    RAW["Nano's result per point<br/>result + evidence quote"] --> V{"Verifier:<br/>is the quote really<br/>in the answer?"}
    V -- "no (got / partial)" --> CR["needs_review<br/>shown as Check this"]
    V -- "yes" --> A{"Arithmetic:<br/>do the answer's<br/>equations hold?"}
    A -- "a stated result is wrong" --> CS["calc_slip"]
    A -- "ok" --> L{"Marking style"}
    L -- "strict" --> M["suggestedMarks"]
    L -- "lenient and a look-for<br/>phrase is present" --> UP["partial → got<br/>missing → partial<br/>(mix-ups never)"]
    UP --> M
    CS --> M
    CR --> M
    M --> S["got = full marks<br/>partial = half, rounded down to 0.5<br/>others = 0"]

    style CR fill:#fff4e5,stroke:#e08a2c
    style CS fill:#fff4e5,stroke:#e08a2c
    style S fill:#e6f6ef,stroke:#1f8a5b
```

- **Verifier** ([`core/verifier.ts`](app/src/core/verifier.ts)). Text is normalised (case, spacing, punctuation). Quotes up to 40 normalised characters may match with a small edit distance found by a sliding window; longer quotes must appear exactly. Numbers and short tokens must match exactly, so "10 N" never matches "10 kg". A "got" or "partial" without a verifiable quote becomes `needs_review`.
- **Arithmetic** ([`core/arithmetic.ts`](app/src/core/arithmetic.ts)). Equations in the answer are found and evaluated by a small recursive-descent parser (no `eval`). `x` means multiplication only between two numbers (`4 x 7`), never in algebra (`2x = 6`); `÷` and `−` are supported; decimals are compared with a tolerance. A wrong stated result becomes a calculation slip.
- **Leniency** ([`core/leniency.ts`](app/src/core/leniency.ts)). In lenient mode a result moves up one step only when code finds a look-for phrase in the answer. Mix-ups are never upgraded.
- **Marks** ([`core/marks.ts`](app/src/core/marks.ts)). Suggestions only. Totals are computed from the teacher's confirmed marks and clamped to each question's maximum.

---

## 8. Consent and the no-AI path

```mermaid
sequenceDiagram
    autonumber
    actor T as Teacher
    participant UI as Answer sheets tab
    participant H as runAI
    participant D as ConsentDialog
    participant CL as Cloud Gemini

    UI->>H: transcribe (studentData, no consent)
    H-->>UI: NeedsConsentError (Nano unavailable)
    UI->>D: show the exact masked image that would be sent
    alt Yes, send this image
        T->>D: Yes
        D->>UI: sheet.cloudConsent = true
        UI->>H: transcribe (studentData, cloudConsent)
        H->>CL: ONLY_IN_CLOUD
        CL-->>H: lines
        H-->>UI: result, where = cloud (badge "Cloud")
    else No, I'll type it
        T->>D: No
        D->>UI: open "Type answers" for this student
        Note over UI: The teacher types each answer.<br/>core/manualMarking.ts suggests marks<br/>from look-for phrases. No AI call at all.
    end
```

Consent is per sheet, never global. The **Force cloud** developer toggle still goes through this dialog, so it can be used to demonstrate the flow without ever bypassing it.

---

## 9. Review and feedback

- **Review** ([`ui/review/ReviewPage.tsx`](app/src/ui/review/ReviewPage.tsx)) shows the original photo with red-pen marks and each answer with its point results, reasons and highlighted evidence. Pins for ticks, crosses and part-marks are placed from where each question label was found in the transcript ([`core/sheetMarks.ts`](app/src/core/sheetMarks.ts)), spread apart so they don't overlap, and can be dragged. Totals are always recomputed from confirmed marks.
- **Feedback** ([`marking/feedback.ts`](app/src/marking/feedback.ts)) runs on-device. For each written question where marks were lost, Nano gets the question, the key, the student's answer and the lost points, and returns *Student wrote / Correction / Why this matters*. The "Student wrote" quote is checked with the same verifier; if it is not in the answer, the verified marking evidence is used instead, or the quote is dropped.
- **Marked copy** prints the sheet with marks and feedback through a print-only portal.

---

## 10. From marks to understanding: insights, follow-ups, profiles

```mermaid
flowchart TB
    CS[("Confirmed sheets<br/>IndexedDB")] --> AGG["aggregateConcepts()<br/>one outcome per student per concept"]
    SCH[("Approved scheme<br/>concepts, skills, mix-ups")] --> AGG
    AGG --> SUP{"n of 5 or more?"}
    SUP -- "no" --> HID["suppressed: no counts"]
    SUP -- "yes" --> ST["n, got, missing, partial,<br/>mixup, calcSlip, top mix-ups"]
    ST --> RANK["rankConcepts():<br/>by share who lost marks"]
    RANK --> INS["Insights tab"]
    ST --> FU["followups():<br/>same concept, earlier test,<br/>same class: before and after"]
    FU --> INS
    ST --> LP["Lesson plan input<br/>(rounded to 10%)"]
    ST --> PUB["Publish to school"]

    CS --> PRO["buildProfile(student)<br/>across every test and subject"]
    SCH --> PRO
    PRO --> GATE{"3 or more<br/>confirmed tests?"}
    GATE -- "no" --> WAIT["Profile not shown yet"]
    GATE -- "yes" --> PP["Student profile:<br/>subjects vs class, topics,<br/>skills, strengths, areas to improve,<br/>repeated mix-ups"]
    PP --> SUM["Optional summary<br/>Gemini Nano, on-device,<br/>no name in the prompt"]

    style HID fill:#f4f4f5,stroke:#a1a1aa
    style INS fill:#e6f6ef,stroke:#1f8a5b
    style PP fill:#e6f6ef,stroke:#1f8a5b
```

**Concept outcome per student** ([`core/aggregate.ts`](app/src/core/aggregate.ts)). A student's results for all points of one concept are reduced to one outcome, so counts always add up to n:

1. any mix-up → `mixup`
2. else any calculation slip → `calcSlip`
3. else all missing → `missing`
4. else all got → `got`
5. else → `partial`

Unreadable points are ignored. "Lost marks" means anything other than `got`. Concepts are ranked by the share who lost marks.

**Follow-ups** ([`core/followup.ts`](app/src/core/followup.ts)). When a concept appears in two tests of the same class, the earlier and later shares are shown side by side, which tells the teacher whether the last reteach worked.

**Student profiles** ([`core/studentProfile.ts`](app/src/core/studentProfile.ts)), computed on the laptop:

| Part | Rule |
|---|---|
| Overall and per-subject average | Sum of confirmed marks over maximum marks, per subject, with the class average for the same tests |
| Topic scores | Per concept, only when the student had at least 2 marks' worth of points on it |
| Strengths | Topics at 75% or more **and** at or above the class average |
| Areas to improve | The lowest topics under 60%, with the class figure |
| Repeated mix-ups | The scheme's mix-up descriptions this student made, with the topic |
| Skills | Score by skill: recall, explain, set up, calculate, diagram, write |
| Gate | Shown only after 3 confirmed tests (`MIN_PROFILE_TESTS`) |

The optional summary sends Nano only the figures on the page (`profileForPrompt`), never the name.

---

## 11. Lesson plans and the outbound guard

```mermaid
sequenceDiagram
    autonumber
    actor T as Teacher
    participant UI as Insights / lesson planner
    participant LP as core/lessonPlan.ts
    participant G as outboundGuard (core)
    participant H as runAI (ONLY_IN_CLOUD)
    participant N as normalizePlan (core)
    participant DB as IndexedDB

    T->>UI: choose concepts, periods, minutes per period
    UI->>LP: lessonConcepts(stats, selection)
    LP-->>UI: concept names, mix-up descriptions,<br/>lost share rounded to 10% (groups of 5+ only)
    UI->>G: guardOutbound("lessonPlan", payload, sensitive context)
    G->>G: 1. exact-field allowlist and types
    G->>G: 2. scan for roster names, roll numbers,<br/>transcript lines, evidence quotes
    alt anything fails
        G-->>UI: OutboundRejected (nothing is sent)
    else clean
        G-->>H: payload
        H-->>N: flat JSON plan
        N-->>UI: periods: concept, objective, outcomes + Bloom,<br/>5E steps with minutes, assessment, resources,<br/>21st century skills, practice questions
        UI->>DB: save plan with "exactly what was sent"
    end
```

**The outbound guard** ([`core/outboundGuard.ts`](app/src/core/outboundGuard.ts)) has two layers:

1. **Structure (the real control).** Each payload kind (`lessonPlan`, `reteach`, `scheme`, `detail`, `test`, `concept`, `conceptStats`, `member`, `studentSkills`) has an exact list of allowed keys and value types. Unknown keys, wrong types, unsafe map keys and oversized strings are rejected.
2. **Content (the backstop).** Every string is scanned against the device's sensitive context ([`marking/sensitive.ts`](app/src/marking/sensitive.ts)):
   - names as whole words (the full name, or any part of 4 or more letters);
   - roll numbers exactly, or as a whole word when 4 or more characters or containing a letter;
   - answer lines and evidence quotes anywhere when 12 or more normalised characters, otherwise only as a whole field.

The guard runs before every cloud prompt built from app data and before every Firestore write.

---

## 12. School view: publishing and Firestore

### 12.1 Data model

```mermaid
erDiagram
    joinCodes {
        string code PK
        string sid
        string role "teacher or hod"
    }
    schools {
        string sid PK
        string name
    }
    members {
        string uid PK "anonymous auth uid"
        string role
        string displayName
        string joinCode
    }
    concepts {
        string conceptKey PK
        string subject
        string chapter
        string name
    }
    tests {
        string tid PK
        string classId
        string section
        string subject
        string chapter
        string date
        list scheme "public marking scheme"
    }
    conceptStats {
        string conceptKey PK
        int n "0 when suppressed, else 5 or more"
        int got
        int missing
        int partial
        int mixup
        int calcSlip
        map mixups "up to 10"
        bool suppressed
    }
    joinCodes }o--|| schools : "grants a role in"
    schools ||--o{ members : has
    schools ||--o{ concepts : has
    schools ||--o{ tests : has
    tests ||--o{ conceptStats : has
```

There are no student documents. A pseudonymous per-student skill collection exists in the rules for a future cross-teacher feature, keyed by a SHA-256 of a school secret plus roll number, but the app does not write it.

### 12.2 Join, publish, compare

```mermaid
sequenceDiagram
    autonumber
    actor TE as Teacher
    actor HOD as Head of department
    participant APP as RedPen
    participant G as outboundGuard
    participant FS as Firestore (rules + App Check)

    TE->>APP: School: code REDPEN-TEACH, name
    APP->>FS: get joinCodes/REDPEN-TEACH
    APP->>FS: create schools/{sid}/members/{uid}
    Note over FS: rules: the code must exist and<br/>match this school and role
    TE->>APP: Insights: Share with your school
    APP->>G: test doc, concepts, conceptStats
    G-->>APP: allowlisted and scanned
    APP->>FS: concepts, tests/{tid} (scheme without figures),<br/>tests/{tid}/conceptStats/*
    Note over FS: rules: exact fields, suppressed means all zero,<br/>otherwise n of 5 or more and counts sum to n
    HOD->>APP: School: code REDPEN-HOD
    APP->>FS: read tests, concepts, conceptStats
    APP->>APP: schoolMatrix(): latest test per section,<br/>share who lost marks per concept,<br/>weak = 40% or more
    APP-->>HOD: heatmap + "Weak across sections"<br/>(weak in 2 or more sections)
```

### 12.3 Rules highlights ([`firestore.rules`](firestore.rules))

- **Join codes** can be read one at a time by a signed-in user who knows the code, and can never be listed or written by clients.
- **Membership** is created only for yourself, only with a valid join code whose school and role match.
- **Writes** need the teacher or head of department role; every document's keys are checked with `hasOnly` (and `hasAll` for stats), with types and lengths.
- **Small groups:** a `conceptStats` document is either suppressed with every count zero and no mix-ups, or has `n >= 5` and outcome counts summing exactly to `n`.
- **No deletes**, and everything outside these paths is closed.
- **App Check** is enforced on Firestore, so requests must come from the real app.

---

## 13. Storage on the laptop

[`data/localStore.ts`](app/src/data/localStore.ts) wraps one IndexedDB database:

| Store | Holds |
|---|---|
| `tests` | Test details, the approved scheme with details and diagrams, marking style, approval state |
| `classes` | Class rosters (roll number, name) |
| `sheets` | Per student per test: photos, masked model pages, name box, transcript, per-question results, suggested and confirmed marks, feedback, pin positions, status, where it was read and how long it took, consent flag |
| `aiLog` | Purpose, where, latency and validity of every AI call (no content) |
| `meta` | School membership, saved lesson plans (`plans:{testId}`), teacher notes (`note:{class}:{student}`), publish records, student summaries |

**Delete this test's student data** removes the sheets for a test, including photos, transcripts and marks. The demo seed writes only fictional records.

---

## 14. Security layers

```mermaid
flowchart TB
    subgraph L1["1. Routing"]
        A1["ONLY_ON_DEVICE for student data<br/>no PREFER_* modes"]
    end
    subgraph L2["2. Runtime check"]
        A2["inferenceSource checked;<br/>cloud without consent throws"]
    end
    subgraph L3["3. Masking"]
        A3["Name area blacked out<br/>before any model sees a page"]
    end
    subgraph L4["4. Outbound guard"]
        A4["Allowlist + content scan<br/>before cloud prompts and Firestore writes"]
    end
    subgraph L5["5. Aggregation"]
        A5["Groups under 5 suppressed;<br/>lesson plans get rounded %"]
    end
    subgraph L6["6. Firebase"]
        A6["App Check enforced on AI Logic + Firestore<br/>Shape-checked rules, role from join code"]
    end
    subgraph L7["7. Tests"]
        A7["Boundary tests, guard property tests,<br/>publish-payload scan"]
    end
    L1 --> L2 --> L3 --> L4 --> L5 --> L6 --> L7
```

**Secrets.** The Firebase web config is public by design. The App Check debug token is used only on localhost from `.env.local` (gitignored); `.env.production.local` blanks it so it can never be built into the hosted app.

---

## 15. Routing and UI

A small hash router in [`App.tsx`](app/src/App.tsx):

| Route | Page |
|---|---|
| `#/` | Landing page |
| `#/tests` | Tests dashboard |
| `#/tests/new` | New test |
| `#/test/{id}/key`, `/sheets`, `/insights` | Answer key, answer sheets, insights |
| `#/test/{id}/review/{student}` | Review a sheet |
| `#/test/{id}/type/{student}` | Type answers (no AI) |
| `#/test/{id}/plan/{planId}` | A saved lesson plan |
| `#/students`, `#/student/{class}/{student}` | Roster and student profile |
| `#/school` | School view |
| `#/ai` | Where AI runs |
| `#/spike`, `#/eval` | Developer pages (evaluation only in development) |

The UI uses no component library: plain React with one stylesheet ([`index.css`](app/src/index.css)) in a soft clay style, a line-icon set drawn for the app ([`Icon.tsx`](app/src/ui/shared/Icon.tsx)), and hand-built SVG charts for profiles ([`charts.tsx`](app/src/ui/students/charts.tsx)).

---

## 16. Testing and evaluation

**Automated tests** (`cd app && npm test`, 72 tests, Vitest + fast-check):

```mermaid
flowchart LR
    subgraph Properties["Property tests (fast-check)"]
        P1["Verifier: invented evidence<br/>always needs review"]
        P2["Arithmetic: every wrong<br/>equation flagged"]
        P3["Marks: totals never<br/>exceed the maximum"]
        P4["Aggregation: suppression,<br/>counts sum to n, deterministic"]
        P5["Outbound guard: generated rosters<br/>and transcripts always blocked"]
    end
    subgraph Unit["Unit tests"]
        U1["Splitter, paper split,<br/>MCQ letters, model output"]
        U2["Profiles, school matrix,<br/>leniency, manual marking, SVG"]
        U3["Publish payload scan"]
    end
    subgraph Arch["Architecture tests"]
        B1["ai/ never imports Firestore"]
        B2["One getGenerativeModel caller"]
        B3["No PREFER_* modes"]
        B4["core/ stays pure"]
    end
```

**Evaluation** runs the production pipeline (`eval/pipeline.ts`) against real and synthetic sheets:

- **In Chrome** at `#/eval`, on-device with Gemini Nano.
- **In Node** with `app/scripts/eval/*.ts`, against the cloud model, for larger runs (50 real exam scripts, strict vs lenient, answer keys, details, diagrams, lesson plans).

Results, method and caveats are recorded in [`docs/TESTING.md`](docs/TESTING.md).

---

## 17. Failure handling

| Situation | What happens |
|---|---|
| Nano not available | `NeedsConsentError`; the teacher chooses cloud for this sheet or types the answers |
| Model output is not valid JSON or breaks the schema | One retry, then `InvalidModelOutputError`; the point becomes "Check this" or the step reports an error |
| Student data served from the cloud without consent | `PrivacyViolationError`; nothing is saved |
| A quote is not in the answer | `needs_review`, shown as "Check this" |
| A page fails to read | That page is marked with an error; other pages continue; the sheet can be retried |
| Lines match no question | Kept as "Lines not linked to a question" on the review screen |
| A payload contains something sensitive | `OutboundRejected`; nothing leaves the device |
| A concept has fewer than 5 students | Shown and published as "hidden", with no counts |
| Firestore write with the wrong shape or role | Rejected by the security rules |
| Request without a valid App Check token | Rejected by Firebase AI Logic and Firestore |
