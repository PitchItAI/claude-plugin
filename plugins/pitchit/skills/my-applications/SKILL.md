---
name: my-applications
description: Use when a job seeker asks where they stand with the jobs they applied to, "my applied jobs", "jobs I applied to", or tells news about one - "I have an interview at X", "X rejected me", "I got an offer", a home assignment, no reply, a note or next step, or a job they applied to elsewhere such as LinkedIn - on PitchIt.
---

# My applications

Shows where the user stands with the jobs they applied to, and keeps PitchIt up to date from what they say. PitchIt stores everything; this skill keeps nothing of its own. Answer what was asked: plain lines, no tables, no advice beyond the follow-ups below.

## Before anything

Call `pitchit_list_my_journey`. If the PitchIt tools are missing or the call says the user is not signed in, say how to connect, then stop:
- Claude Code: "Run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in. PitchIt emails you a code; signing in also creates your account."
- Claude desktop or Cowork: "Open the pitchit plugin from Customize, then Plugins, go to its Connectors tab, and connect PitchIt. PitchIt emails you a code; signing in also creates your account."
- claude.ai, with these skills uploaded rather than the plugin: "In Settings, then Connectors, add a custom connector named PitchIt with the URL https://api.pitchit.co.il/mcp, and connect it. PitchIt emails you a code; signing in also creates your account."

## Where do I stand

Call `pitchit_list_my_journey`, following every page until there is no next one. Then, in this order:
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
| I pulled out, withdrew | end, reason Withdrew |
| I took the offer | end, reason Offer |
| it's back on | reopen |
| I applied to X on LinkedIn / elsewhere | add X as applied elsewhere |

Dates: resolve weekday names against today's date and say the full date back ("Tuesday, 8 December"). Said in the past tense ("I had", "they called"), a weekday is the most recent one before today; in the future tense, the next one after today. If the weekday is today, ask "today or next <weekday>?". A stage may not be dated before the applied date.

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

One change per yes. If the user says no or changes the subject, change nothing. After a change, say what PitchIt now shows.

## Words

Never show: tool names, `applicationId`, `via_pitchit`, `added`, `NoReply`, `HrInterview`, `TechnicalInterview`, `HomeAssignment`, `FinalInterview`, `OfferReceived`, `Sent` as a code. Say "sent", "HR interview", "technical interview", "no reply", "applied through PitchIt", "applied elsewhere".
