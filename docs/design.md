# Design: Atlas Autofill and the Form Answerer

Atlas never applies to a job. The owner applies on the company's own site, in their own
browser, with **Atlas Autofill** (the Safari extension in `extension/safari/`). When they press
**Help me apply** on a form, the extension reads the form's questions and asks Atlas's
**Form Answerer** to answer what it may. The owner reviews every answer in the extension's panel,
fills, and submits themselves.

## Pillars

1. **The human submits.** No code path clicks Submit, presses Enter in a form or sends anything.
   Clicks go through a guard that refuses any control that sends.
2. **Rules before the model.** Most questions are answered by rules from what the owner wrote
   once; the model only picks among a form's own options or drafts an open question, and every
   output is checked.
3. **Some answers are the owner's alone.** Work authorization, sponsorship, salary, demographic
   and EEO questions are answered only from the owner's own fixed answers, never drafted or guessed.
4. **$0.** Gemini's free tier, capped at 20 forms a day.

## Who answers what (`lib/domain/formPacket.ts`)

| Question | Answered by |
|---|---|
| Contact details, links, answer-bank questions | The owner's answer bank, as written |
| Work authorization, sponsorship, "worked here before" | The owner's fixed answers; never drafted |
| Phone code, country, city, school, degree, discipline, graduation year | The owner's fixed profile (`lib/domain/formProfile.ts`) |
| Demographic and EEO questions | Nobody: left blank or declined (Gender only from the owner's own optional answer) |
| A choice list no rule covers | Gemini picks one of the form's own options, citing a resume passage or a fact the owner wrote (`acceptPicks`) |
| Any other open question | Gemini drafts it from the owner's resume passages; kept only when it cites a passage and every number is in the resume (`lib/knowledge/formAnswer.ts`) |
| Anything else required | Nobody: the panel says the form needs the owner |

The form's text is untrusted. It is matched against fixed patterns; none of its words decide
anything else, and an instruction hidden in a question answers nothing (there is an eval case for it).

## How the extension talks to Atlas

- **An extension key**, made in Settings, shown once, stored only as a SHA-256, compared in
  constant time, revocable. It can call four routes: ping, answers, resume, learn. Every use is
  audited; refusals are recorded like the other token routes.
- **The queue** of jobs the owner chose is read from the Career page while they are signed in,
  as plain embedded JSON. No secret is needed for that read, and the page is never run as code.
- **Reporting back keeps the rule that it never sends.** "Mark submitted" opens Atlas on that
  job; Atlas asks "Did you apply to this one?" and only the owner's answer there moves it to
  Applied. The link itself changes nothing, so a link from anywhere else cannot mark a job.

## The form reader

It handles real widgets: labels from the text before a field, invisible characters and
placeholders ignored, lists that wrap their label, search-and-pick boxes (opened to read their
options), React Select dropdowns that ignore scripted clicks, Yes/No buttons, radios drawn by
their labels, and file uploads. "Next step" moves a multi-step form forward, except on LinkedIn,
Indeed and Glassdoor, where it only fills on the owner's click.

## Observability and evals

- Every form is one run logged under the Form Answerer (agent id `apply`, kept for the stored
  rows), with counts only: never the answers.
- The Form Answerer's eval suite (`lib/evals/suites/formAnswers.ts`) holds every limit it must
  keep as a case, at a 100% threshold, in CI.

## History

From 19 to 23 Nov 2026 a form bot submitted approved applications through a cloud browser. It was
removed: applying for the owner did not work well enough, and the owner chose to apply to every
job themselves. Its answer rules live on as the Form Answerer. Its old table (`apply_runs`) and
storage bucket stay in the schema, unread.
