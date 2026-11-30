# Testing

Only measured results go in this file.

## Evaluation on real exam scripts (cloud path), 2026-11-30

**Data.** A public research dataset from Mendeley Data: 50 university Data Science exam scripts (scanned handwriting), the question paper, an answer key and the teacher's item-level marks. It was used locally for evaluation only. It is not redistributed, and no student text appears in this repo. Exam: 20 multiple-choice questions at 1 mark each, plus 15 short answers at 2 marks each.

**Pipeline under test.** The product's marking path, unchanged:
1. Pages are scaled to ≤ 1024 px, and the name/ID strip on page 1 is masked.
2. Each page is transcribed.
3. The transcript is split into answers by question number.
4. Each short answer is classified against the scheme.
5. The results pass the evidence verifier and arithmetic checker.
6. Code computes suggested marks.

Model: `gemini-3.8-flash` via Firebase AI Logic (Gemini Developer API backend, App Check debug token), thinking level LOW. The scripts are `app/scripts/eval/scheme.ts` and `app/scripts/eval/handwriting.ts`.

### Answer key / marking scheme generation

Input: question paper + syllabus chapter only.

| Measure | Result |
|---|---|
| Questions found | 35 / 35 |
| Total marks | 50 / 50; every question's points sum to its maximum (0 issues) |
| MCQ answer key vs official key | **20 / 20** |
| Marking points / concepts | 50 points, 23 concepts |
| Latency | 97.7 s at default thinking; **57.1 s** at LOW |

The variant with the teacher's answer key also supplied: 35/35 questions, 20/20 MCQ agreement, 51 points, 50.3 s.

**Parallel drafting (what the app does):** the paper is split into chunks of 9 questions, drafted concurrently and merged in order. 4 chunks: **21.5 s** for the paper alone and 21.7 s with the teacher's key (recorded in `demo/paper/scheme.json` and `demo/paper/scheme-with-key.json`), down from about 56 s for one call.

### Handwriting → suggested marks (50 students, 179 pages)

| Measure | Scheme from paper only | Scheme with teacher's key |
|---|---|---|
| MCQ letters read correctly (vs teacher-recorded letters) | 887 / 987 (89.9%) | 869 / 987 (88.0%) |
| MCQ answers not located | 88 | 111 |
| Short answers the teacher marked that were located | 528 / 565 (93.5%) | 532 / 565 (94.2%) |
| Short-answer mark = teacher's mark | 335 / 748 (44.8%) | 375 / 750 (50.0%) |
| Within 0.5 mark of teacher | 405 / 748 (54.1%) | 433 / 750 (57.7%) |
| Mean absolute error per answer (max 2) | 0.634 | 0.586 |
| Correlation of per-student short-answer totals (Pearson r) | 0.701 | 0.757 |
| Mean absolute error of totals (max 30) | 8.58 | 7.51 |
| Points flagged `needs_review` by the verifier | 22 / 1082 | 22 / 1130 |
| Median seconds per page (transcription) | 5.6 | 5.3 |
| Median seconds per answer (classification) | 3.2 | 3.1 |
| Errors | 2 | 0 |

The two columns use separate transcription runs, so the MCQ rows differ slightly.

**What this shows**
- **Transcription is faithful.** It keeps students' own misspellings rather than correcting them.
- **Ranking is reasonable** (r ≈ 0.76).
- **The suggested marks are systematically stricter than this teacher.** With the teacher's key, the model was below the teacher on 353 answers and above on 33. The teacher's totals added up to 826 marks; the suggestions added up to 421.
- **This is why the teacher decides marks.** Suggestions are a starting point for review, not a grade.

### Re-run with per-point marking (same 50 students, same transcripts)

This run uses the current product marking ("cloud plans, device applies"). Each marking point is checked on its own, using the cloud-drafted `lookFor` phrases and a code-found cue as hints. It reuses the transcripts from the "with teacher's key" column above, so only the marking step differs.

| Measure | Whole-answer marking (above) | Per-point marking |
|---|---|---|
| Short-answer mark = teacher's mark | 375 / 750 (50.0%) | 348 / 750 (46.4%) |
| Within 0.5 mark of teacher | 433 / 750 (57.7%) | **449 / 750 (59.9%)** |
| Mean absolute error per answer (max 2) | 0.586 | 0.603 |
| Correlation of per-student short-answer totals (Pearson r) | 0.757 | **0.764** |
| Mean absolute error of totals (max 30) | 7.51 | 7.76 |
| Points flagged `needs_review` by the verifier | 22 / 1130 | **2 / 1100** |
| Code cue matching alone (no model), exact | n/a | 259 / 750 |
| Median seconds per classification call | 3.1 | 4.2 |
| Wall time, 50 students (4 in parallel) | n/a | 542 s |
| Errors | 0 | 0 |

**What this shows**
- On real handwriting, per-point marking performs about the same as whole-answer marking: slightly more marks within 0.5 and a slightly higher r, but slightly fewer exact matches.
- Its real gain is that 2 points were flagged `needs_review` instead of 22, because almost every quote now verifies against the answer.
- **The strictness gap is unchanged.** This teacher gave 826 short-answer marks in total. Per-point suggestions added up to about 425, and whole-answer suggestions to about 440 (recomputed the same way). The suggestion was below the teacher on 367 answers and above on 26.
- The gap is a calibration difference with a lenient teacher (e.g. "well organised data such as csv" earned full marks), not a reading failure: 94% of answered questions were located.
- This is why marks are suggestions the teacher confirms, never final grades.

### Marking style: strict vs lenient (first 10 students, same transcripts)

Lenient mode has two parts:
- **Prompt:** the per-point check is told to mark like a generous teacher. The main idea counts even if brief, vague or shown only through an example.
- **Code rule:** "partial" becomes "got", and "missing" becomes "partial", when a look-for phrase is present.

Mix-ups are never credited. The strict column is the per-point run above, rescored on the same 10 students (`scripts/eval/rescore.ts`).

| Measure (150 short answers) | Strict | Lenient |
|---|---|---|
| Mark = teacher's mark | 71 (47.3%) | **79 (52.7%)** |
| Within 0.5 mark | 85 (56.7%) | **95 (63.3%)** |
| Mean absolute error per answer | 0.627 | **0.527** |
| Suggested marks total (teacher: 159) | 78 | **99** |
| Answers below / above the teacher | 71 / 7 | 58 / 12 |
| Mean absolute error of student totals (max 30) | 8.0 | **5.9** |
| Correlation of student totals (r) | 0.848 | 0.780 |

**What this shows**
- Lenient narrows the gap with this teacher. Almost all of the gain came from the prompt; the code rule fired once.
- The remaining gap, in marks:
  - about 35: the teacher gave credit to answers that are wrong in substance (e.g. an RBF-kernel answer about "margin vectors" got 2/2).
  - about 19: partly-credited answers.
  - 16: answers that were not located on the page.
- RedPen does not award marks for wrong content; the teacher can.
- With only 10 students, r is noisy (it dropped from 0.85 to 0.78).

**Fixes made during the first run, from real sheets**
- The splitter now accepts these question labels: `25 List…` (no dot), `1/ C`, `3). D`, `21, …`, `1 - A`, and two MCQ answers on one line.
- MCQ reading takes the student's final (corrected) letter.
- The classify prompt gives credit for ideas in the student's own words.
- The transcription prompt ignores show-through from the back of the page.

### On-device (Gemini Nano), first 3 students

Chrome 158, Windows. Machine: Ryzen 9 5900HX, 16 GB RAM, RTX 3050 Ti 4 GB. Mode: `ONLY_ON_DEVICE`, and every call was confirmed served on-device. Run from `/#/eval` (dev server only).

| Measure | Nano, run 1 | Nano transcripts after the line fix (re-split, no new AI calls) | Cloud, same 3 students |
|---|---|---|---|
| MCQ letters correct | 50 / 60 | 50 / 60 | 59 / 60 |
| Teacher-marked answers located | 19 / 35 | **27 / 35** | 35 / 35 |
| Points flagged `needs_review` | 26 / 43 | (needs a new run) | 2 / 70 |
| Median seconds per page | **6.1** | | 5.3 |
| Median seconds per answer | **1.9** | | 3.1 |
| Wall time, 3 students | 107 s | | |
| Errors | 0 | | 0 |

**What Nano does differently (observed)**
- **Formatting:** it once returned a whole page as a single line with literal `\n` sequences. Code now splits these (`core/modelOutput.ts`).
- **Question numbers:** it misreads or drops some digits ("28" → "29", "33" → "39", "1. D" → ". D"), which puts answers under the wrong question.
- **Spelling:** it silently corrects some misspellings ("confidentail" → "confidential"). The cloud model kept them as written.
- **Point ids:** it often did not echo long point ids (`q21p1`); 22 of 26 `needs_review` flags were "no result for this point". Prompts now use short per-answer ids (`p1`, `m1`), mapped back by code.
- **Verifier at work:** it caught Nano quoting a mistake description as if it were evidence, and flagged it instead of awarding marks.

**Repeat runs after the fixes (same 3 students)**

| Measure | Run 1 | Run 2 (line fix, short ids) | Run 3 (+ exact result count in schema) |
|---|---|---|---|
| MCQ letters correct | 50 / 60 | 53 / 60 | 51 / 60 |
| Teacher-marked answers located | 19 / 35 | 23 / 35 | 24 / 35 |
| Points flagged `needs_review` | 26 / 43 | 28 / 50 | **13 / 49** |
| "No result for this point" | 22 | 24 | **0** |
| Short-answer mark = teacher's | 15 / 45 | 17 / 44 | 16 / 44 |
| Median seconds per page / per answer | 6.1 / 1.9 | 6.7 / 1.8 | 6.3 / 2.9 |
| Answers that failed on-device (consent dialog offered, no silent fallback) | 0 | 1 | 1 |

**Findings from the runs**
- **Run 2:** Nano returned exactly one result per answer (first point only). The fix in run 3 constrains the per-answer schema to `minItems = maxItems = number of points`, with `pointId` limited to `p1..pn`. After it, every answer received one result per point.
- **Run 3:** 9 of the 13 remaining flags were Nano quoting the mistake description as "evidence". The verifier rejected all of them.
- **Prompt change after run 3:** evidence must come from the student answer, never from the marking points. This has not been measured yet.

### Synthetic neat handwriting (4 fictional students, 8 pages)

**Sheets.** Answers written by the developer for four fictional students (strong, average, weak with misconceptions, strong but out of order). They are rendered in four handwriting fonts on ruled paper with small baseline and size jitter. Generated by `scripts/make_synthetic_sheets.py` into `demo/synthetic-sheets/`. Ground truth is the exact text plus intended marks against the official key.

| Measure | Gemini Nano (on-device) | Cloud (`gemini-3.8-flash`) |
|---|---|---|
| Word accuracy vs exact text | **95.3%** | 95.9% |
| Digit accuracy | **99.0%** | 100% |
| MCQ letters correct | **80 / 80** | 80 / 80 |
| Answers located | **54 / 55** | 55 / 55 |
| Short-answer mark = intended | 23 / 58 | 49 / 60 |
| Within 0.5 mark | 26 / 58 | 54 / 60 |
| Mean absolute error per answer (max 2) | 0.75 | 0.14 |
| Points flagged `needs_review` | 31 / 108 | 0 / 114 |
| Median seconds per page / per answer | 7.6 / 2.5 | 6.9 / 2.8 |
| Errors | 2 | 0 |

**What the synthetic run shows**
- **Reading:** on neat handwriting, on-device transcription matches the cloud. Nano's gap on the real scans came from messy handwriting, not from the model.
- **Marking:** on-device point classification is inconsistent. Strong answers sometimes got 0, and a wrong answer got 2/2.
- **Verifier at work:** it sent 31 unsupported results to teacher review: 18 without a quote, 8 quoting text not in the answer, 5 naming an unknown mistake id.
- **Follow-up change (not yet measured on Nano):** evidence is now a required field that comes before the result in the schema, so the model quotes before it judges.

### "Cloud plans, device applies" marking (synthetic sheets, Gemini Nano)

**The change.**
- **Cloud (once per test, public material only):** scheme drafting now also writes 2 to 4 short `lookFor` phrases per marking point, i.e. how a correct answer typically says it.
- **On-device:** marking asks Nano one narrow question per point (answer + point + lookFor phrases + any phrase code found in the answer): quote first, then decide.
- **Unchanged:** the verifier and arithmetic checker still run on every result.
- **Cloud calls:** none added for student data.

| Measure (same 4 synthetic students) | Nano, whole answer at once | **Nano, per point + lookFor** | Cloud, per point + lookFor |
|---|---|---|---|
| Short-answer mark = intended | 23 / 58 | **32 / 60** | 50 / 60 |
| Within 0.5 mark | 26 / 58 | **34 / 60** | 55 / 60 |
| Mean absolute error per answer (max 2) | 0.75 | **0.45** | 0.125 |
| Mean absolute error of student totals (max 30) | 9.88 | **5.0** | n/a |
| Points flagged `needs_review` | 31 / 108 | **10 / 110** | 0 / 110 |
| Median seconds per marking call | 2.5 | **1.3** | 4.1 |
| Wall time, 4 students | 764 s | **218 s** | n/a |
| Code cue matching alone (reference, no model) | n/a | 25 / 60 exact | 25 / 60 exact |

**What changed in Nano's marking**
- **Judgement:** wrong answers from the weak student now mostly score 0. Remaining errors lean towards under-crediting full answers (2 → 1), which a teacher catches in review.
- **Flags:** all 10 remaining `needs_review` flags were quotes not found in the answer, and the verifier blocked them.
- **Transcription:** this run, Nano skipped the right-hand column of one two-column MCQ page (10 MCQs), which it had read in the previous run. The transcribe prompt now asks for both columns. Recommendation for teachers: one answer per line.

**Verdict (plan section 4): Partial.**
- Nano is fast enough on this CPU path (≈ 6 s per page) and reads words well.
- It occasionally misreads digits and normalizes spelling.
- The on-device path is usable with teacher review, so the demo should use neat handwriting. These limits go in the README.

## Phase 0: handwriting go / no-go

Run `npm run dev` in `app/`, open `http://localhost:5173/#/spike`, click **Prepare on-device model**, then upload the three developer-written samples.

| # | Sample | What it tests |
|---|---|---|
| 1 | Science answer with a unit error ("Force = 10 kg") | key term + unit read exactly |
| 2 | Maths answer with a calculation slip ("4 × 7 = 21") | digits read exactly, no silent correction |
| 3 | 3 to 4 line history answer | general handwriting |

Paste the spike page's "Copy as Markdown" output here:

_(not run yet)_

Classification of sample 1 against the one-point scheme:

_(not run yet)_

**Verdict:** Pass / Partial / Fail _(pending)_

Hardware: Ryzen 9 5900HX, 16 GB RAM, RTX 3050 Ti 4 GB. Chrome version: _(fill in)_

## Automated tests

`cd app && npm test` runs Vitest + fast-check:

| File | Covers (plan section 10) |
|---|---|
| `verifier.test.ts` | property 4: invented evidence always becomes `needs_review`; "10 N" never matches "10 kg" |
| `arithmetic.test.ts` | property 5: every wrong equation flagged, no correct one flagged |
| `marks.test.ts` | property 3: totals equal clamped sums, never above max |
| `aggregate.property.test.ts` | properties 1, 2, 6: suppression under 5, counts sum to n, deterministic |
| `outboundGuard.test.ts` | properties 8, 9: names, roll numbers, answer text and evidence blocked; reteach allowlist |
| `splitter.test.ts` | question labels, no splits on decimals |
| `boundaries.test.ts` | `ai/` never imports Firestore; one `getGenerativeModel` caller; no `PREFER_*` modes; pure `core/` |

Outbound content-scan thresholds (stated honestly): names match as whole words (full name, or any part of 4+ letters); roll numbers match exactly, or as a whole word when 4+ chars or containing a letter; answer lines and evidence match anywhere when 12+ normalized chars, otherwise only as an entire field. The structural allowlist is the primary control.
