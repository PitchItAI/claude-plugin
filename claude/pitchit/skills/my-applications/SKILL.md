---
name: my-applications
description: Use when a job seeker asks where they stand with the jobs they applied to, "my applied jobs", "jobs I applied to", or tells news about one - "I have an interview at X", "X rejected me", "I got an offer", "I pulled out", "withdraw my application", a home assignment, no reply, a note or next step, or a job they applied to elsewhere such as LinkedIn - on PitchIt.
---

# My applications

Shows where the user stands with the jobs they applied to, and keeps PitchIt up to date from what they say. PitchIt stores everything; this skill keeps nothing of its own. Answer what was asked: plain lines, no tables, no advice beyond the follow-ups below.

An application through PitchIt with `sent` false is waiting for PitchIt to send the CV to the company, which happens some time after applying. That is normal: never call it stuck, failed or unconfirmed, and bring it up only when the user asks about sending or withdrawing.

## Before anything

Call `pitchit_list_my_journey`. If the PitchIt tools are missing or the call says the user is not signed in, say how to connect, then stop:
- Claude Code: "Run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in. PitchIt emails you a code; signing in also creates your account."
- Claude desktop or Cowork: "Open the pitchit plugin from Customize, then Plugins, go to its Connectors tab, and connect PitchIt. PitchIt emails you a code; signing in also creates your account."

## Where do I stand

Go on from the call above, following every page until there is no next one. Then, in this order:
1. **Coming up this week:** stages dated from today to 7 days ahead: company, role, what it is, the day.
2. **No reply for 14 days or more:** active jobs still at the sent stage whose applied date is 14 or more days ago. For each, suggest one follow-up (for example a short note to the recruiter).
3. **Everything active:** company, role, status in plain words, since when.

Ended jobs only when the user asks. A section with nothing in it gets one line saying so.

## Updates from plain speech

| The user says | Proposed change |
|---|---|
| HR call, recruiter call | status HR interview |
| tech interview, technical interview | status Technical interview |
| home assignment, take-home | status Home assignment |
| final interview, final round | status Final interview |
| offer | status Offer received |
| any other step | status Other, labelled with their words (60 characters at most) |
| a time of day, an interviewer's name, a next step, a follow-up | a note |
| rejected | end, reason Rejected |
| never heard back, ghosted | end, reason No reply |
| I pulled out, withdrew | withdraw: see "Pulling out" |
| I took the offer | end, reason Offer |
| it's back on | reopen |
| I applied to X on LinkedIn / elsewhere | add X as applied elsewhere |

Dates: resolve weekday names against today's date and say the full date back ("Tuesday, 8 December"). Said in the past tense ("I had", "they called"), a weekday is the most recent one before today; in the future tense, the next one after today. If the weekday is today, ask "today or next <weekday>?". A stage may not be dated before the applied date.

## Pulling out

What "I pulled out" does depends on how the user applied.

- **The job has already ended** (withdrawn, rejected, no reply or offer): say it already ended and why, in plain words, and propose nothing.
- **Applied elsewhere** (a job the user added): end, reason Withdrew, proposed like any other change.
- **Applied through PitchIt:** PitchIt may not have sent the application yet, and only then can it still be stopped. Show these lines, as plain lines (not a code block), and wait:

  ```
  Withdraw from <Company>, <role>:
  If PitchIt has not sent your application yet, it is stopped: the company does not get your CV, PitchIt deletes its copy, and your PitchIt page link for this job stops working.
  If it was already sent, the company keeps your CV, and the job is only marked as withdrawn in your applications.
  OK?
  ```

  On a yes, call `pitchit_withdraw_application`, then by its answer:
  - **Withdrawn:** say the application was stopped before it reached the company.
  - **Refused because the application was already sent:** call `pitchit_end_journey_application` with reason Withdrew; the same yes covers this one call. Say the CV had already gone, and the job is now marked as withdrawn.
  - **Anything else** (nothing changed, an error, no answer): check the job again with `pitchit_list_my_journey` and say what it shows. Call nothing more without a new yes.

  Never say an application was stopped, or that the company did not get the CV, unless the withdraw call says so.

## Finding the job

Match the company (and role, when given) against the list. One match: use it. Several: ask which, naming each by role and applied date. None: offer to add it as applied elsewhere.

## Never guess

- "An interview" with no kind: ask which kind (HR, technical, final, other).
- A new status with no day: ask when it is or was, and propose nothing until they say. Never fall back to today: PitchIt saves today when no date is sent.
- A job applied to elsewhere with no role or no applied date: ask for them before proposing to add it, for the same reason.
- An ended job that needs a new status: propose reopening first, as its own change with its own yes, then the status.
- Ending always passes the reason the user gave; if they gave none, ask.

## Every write waits for a yes

Before each call that changes PitchIt, show in plain words what changes on which job, as plain lines (not a code block), and wait:

```
Change on <Company>, <role>:
<status from> -> <status to>, <date>
OK?
```

One change per yes; the only exception is the one call named in "Pulling out". If the user says no or changes the subject, change nothing. After a change, say what PitchIt now shows.

## Words

Never show: tool names, `applicationId`, `via_pitchit`, `added`, `withdrawn`, `NoReply`, `HrInterview`, `TechnicalInterview`, `HomeAssignment`, `FinalInterview`, `OfferReceived`, `Sent` as a code. Say "sent", "HR interview", "technical interview", "no reply", "applied through PitchIt", "applied elsewhere".
