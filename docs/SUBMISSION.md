# Submission kit

## Devpost

**Name:** RedPen

**Tagline:** Gemini Nano marks handwritten answer sheets on the teacher's laptop. Children's work never leaves the classroom.

### Inspiration

Every test ends in a number. What a teacher really needs to know is what the class didn't understand. Finding that out means rereading a pile of answer sheets, and there's never time. AI could help, but most marking tools ask schools to upload every child's handwriting to a server. We wanted the AI to come to the children's work, not the other way round.

### What it does

- **Answer key in about 20 seconds.** The teacher pastes or uploads a question paper. The cloud drafts the full answer key: marks, marking points, short "look for" phrases, common mistakes, worked solutions, Bloom levels and teaching diagrams. The teacher edits and approves it.
- **Marking on the laptop.** Gemini Nano reads each photographed answer sheet on the teacher's laptop, with the name area blacked out first. It checks one marking point at a time, and must quote the student's own words. Code verifies every quote and every equation.
- **Review in red pen.** The sheet appears with ticks, crosses, circled part-marks and the total. Feedback cards (Student wrote / Correction / Why this matters) are written on-device. The teacher decides every mark.
- **Class insights.** Concepts are ranked by the share of students who lost marks, with the most common mix-ups and a follow-up against earlier tests. Groups under 5 students are hidden.
- **Reteaching lesson plan.** A period-wise plan with objectives, outcomes, the 5E process, assessment and resources. It is drafted in the cloud from concept names and class-level percentages only, and shows exactly what was sent.
- **Student profiles.** Averages per subject, strengths, areas to improve and repeated mix-ups, all computed on the laptop.
- **School view.** Teachers publish class-level counts. The head of department sees which concepts are weak across sections.

### How we built it: Firebase AI Logic hybrid inference

Every AI call goes through one module that picks an explicit mode per task. It sets structured output for both backends from one schema, and checks `inferenceSource` after every call.

- **`ONLY_ON_DEVICE` (Gemini Nano):** reading handwriting (multimodal image input), checking marking points, writing feedback and student summaries. These all touch children's work.
- **`ONLY_IN_CLOUD` (Gemini):** the answer key, worked solutions, diagrams and lesson plans. These use public material or class-level aggregates only, and pass an outbound guard: an exact-field allowlist plus a content scan against names, roll numbers and answer text on the device.
- **No silent fallback.** If Nano isn't available, a sheet goes to the cloud only after a consent dialog shows the exact masked image. "No, I'll type it" keeps everything local, with no AI at all.
- **"Cloud plans, device applies."** Nano reads neat handwriting nearly as well as the cloud model, but open-ended judgement is harder for a small model. So the cloud turns the public question paper into narrow, checkable "look for" phrases, and Nano applies them one point at a time. That raised Nano's exact-mark agreement from 23/60 to 32/60, and cut uncertain results from 31 to 10.
- **Rest of the stack:** App Check with reCAPTCHA Enterprise on AI Logic, Anonymous Auth, Firestore with shape-checked rules that enforce small-group suppression, and Firebase Hosting. The app is built in React and TypeScript. Student data lives only in IndexedDB.

### Challenges

- **Nano's quirks:** returning a whole page as one line, one result for a whole answer, or "got" with no quote. Each was fixed with schema constraints (an exact result count, short ids, evidence first) and code checks, and each fix was measured.
- **The cloud's limits:** a large lesson-plan schema was rejected as too complex, so we kept it flat and enforced counts in code.
- **Real exam scripts:** suggestions were about half of a lenient teacher's marks. We added a lenient marking style and measured it. Exact agreement went from 47% to 53% and mean error per answer from 0.63 to 0.53. We still don't award marks for wrong content.

### Accomplishments

- **Measured results.** On developer-written sheets, Nano reads 95.3% of words and 99% of digits correctly. On 50 real exam scripts, student totals correlate with the teacher at r = 0.76.
- **A complete product.** It covers the full teacher workflow, from question paper to lesson plan, with privacy rules enforced in code and covered by tests.

### What we learned

On-device models are strongest when the cloud does the planning on public data, and the device applies narrow, checkable rules to private data.

### What's next

- Per-student skill counts shared across teachers under a pseudonymous key.
- More handwriting styles, and diagrams in answers.
- A Gemini Nano setup checker for schools.

### Built with

firebase-ai-logic, gemini-nano, gemini, chrome-built-in-ai, firebase-app-check, firestore, firebase-hosting, firebase-auth, react, typescript, vite, indexeddb, pdf.js, vitest

---

## Video script (2:55)

Record on the laptop **with Gemini Nano ready**, so the badges say "On this laptop". Use only the demo class.

| Time | On screen | Voice-over |
|---|---|---|
| 0:00 | Review screen: Asha's sheet with red-pen ticks, circled 47/50, the "On this laptop · N s" badge, a highlighted quote. | "This answer sheet was just read and marked by Gemini Nano, on this laptop. The child's handwriting never left the classroom." |
| 0:12 | Home page. | "Tests end in a number. Teachers need to know *what* the class didn't understand, and nobody has time to find out." |
| 0:22 | New test → Fill with demo paper → Draft answer key; the timer runs; the key appears. Open Q22: solution, diagram, marks distribution. | "The question paper is public, so the cloud drafts the answer key in about 20 seconds: marking points, look-for phrases, worked solutions, even diagrams. The teacher edits and approves." |
| 0:50 | Answer sheets → Read 4 on this laptop. Progress runs; the sidebar shows "On-device AI ready". | "Children's work is different. Names are blacked out, and Gemini Nano reads each sheet locally, checking one marking point at a time against the cloud's look-for phrases." |
| 1:15 | Review: change one result, adjust a half mark, Write feedback, show a feedback card. Point at "Checked by code". | "Every suggestion must quote the student. Code checks the quotes and the arithmetic. The teacher decides every mark, and feedback is written on the laptop too." |
| 1:40 | Insights: the overfitting card with the follow-up "93% → 77%". Create lesson plan; the table appears. Open "Exactly what was sent". | "Confirmed marks become insights: what the class didn't understand, and the mix-ups behind it. The lesson plan is drafted in the cloud from concept names and class percentages only. Here's exactly what was sent." |
| 2:10 | Students → a profile: subject rings, strengths, areas to improve. | "Each student gets a profile across subjects, computed on the laptop." |
| 2:22 | School view: concepts weak in 2+ sections. | "Teachers publish class-level counts only, so the head of department sees what's weak across sections. Small groups stay hidden." |
| 2:35 | Where AI runs: the routing table and the call log. Then Force cloud → the consent dialog with the masked image. | "Every call shows where it ran. If Nano isn't available, nothing goes to the cloud without the teacher's OK, and they see exactly what would be sent." |
| 2:50 | Logo / URL. | "RedPen. The AI comes to the children's work, not the other way round." |
