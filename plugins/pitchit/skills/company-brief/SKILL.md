---
name: company-brief
description: Use when the user asks for a brief on a company they may interview at or work for - "tell me about this company", "is it promising", "brief me on X" - or on a PitchIt job they are looking at. Not for news about a job they applied to, such as "I have an interview at X": that is my-applications.
---

# Company brief

A fixed-format brief on a company the user is considering as an employer. Same sections, same order, every time, so briefs can be compared. The brief informs; the user decides. Give no verdict, score or recommendation.

## Before anything

Only when the brief starts from a PitchIt job: if the PitchIt tools are missing or say the user is not signed in, say how to connect, then stop:
- Claude Code: "Run `/mcp`, choose pitchit, and sign in. PitchIt emails you a code; signing in also creates your account."
- Claude desktop or Cowork: "Open the pitchit plugin from Customize, then Plugins, go to its Connectors tab, and connect PitchIt. PitchIt emails you a code; signing in also creates your account."

A brief on a company named by the user needs no PitchIt connection.

## Gather

1. **The job posting.** When the brief starts from a PitchIt job, call `pitchit_get_job` with its id and use that listing. Otherwise read the real posting page. Ashby pages render only a title: use `https://api.ashbyhq.com/posting-api/job-board/<company>` instead.
2. **Web search**, three queries sent together: funding rounds and investors; headcount, founders and offices; news from the last 12 months including layoffs.
3. **Glassdoor.** Open the company's Glassdoor page and read the rating.

A page that cannot be opened is never guessed at: the matching output line says `not checked`. `not checked` is only for a page that failed, never for something the user did not give.

Keep the user's name and personal details out of every search query.

## Output

The reply is the brief: nothing before it, at most one short line after it. Write it as plain text, not inside a code block, so its links can be clicked. Plain, short sentences. No tables. Short beats complete: leave a detail out rather than pad a line.

```
<Company>: <job title>
Checked: <date>

FACTS
- Founded: <year>
- Job location: <city, street>
- Job type: <hybrid with days in office / on site / remote>; <full time>
- Company size: <number> people. <Headquarters and other offices, one short line>
- Glassdoor rating: <number>
- Funding rounds:
  - <Round>: <amount>, <date>, <lead investor>
  - Total: <amount>
  - Valuation: <amount, or "not disclosed">

WHAT THE COMPANY DOES
<Two or three sentences: the product, who buys it, customer count, main competitors.>

RECENT INDICATIONS
Positive:
- <at most five>
Unclear or cautionary:
- <at most five>

THE ROLE
- Reports to: <title>
- Team: <what the role leads>
- Why it is open: <new role / replaces someone>

QUESTIONS FOR THE RECRUITER
<Numbered, at most five. Each one is something the brief could not find, written as a question for the first call.>

SOURCES
- [title](url)

APPLY
<job page link>. Applying happens on PitchIt and sends your CV only.
```

APPLY appears only when the brief started from a PitchIt job. When no job is named, the heading is the company name alone, and Job location, Job type and THE ROLE are left out: they come from a posting.

**Job page link:** use the job's `pitchitUrl` when the result has one. Otherwise build it from the job's id: `<Source>-<id>` becomes `https://pitchit.co.il/app/jobs/<source in lower case>/<id>`, so `Partner-4` becomes `https://pitchit.co.il/app/jobs/partner/4`.

## Rules

- **Uncertain details are marked on the same line**, in brackets, with the reason: `(uncertain: sources say 200 to 250)`, `(reported by a news site, not confirmed)`, `(my inference from LinkedIn)`.
- **Job location:** leave the street out when the posting gives none.
- **Offices:** name who works in an office (R&D, sales) only when a source says so. Otherwise give the city alone.
- **Glassdoor:** report the number from the page. If the page could not be opened, write `(the company's claim, page not opened)` or `not checked`.
- **No pay line, no working-hours line.**
- Third-party revenue estimates conflict. Report that no reliable figure exists; never pick one.
- A growth figure carries its date. Compare a hiring plan with today's headcount and open roles.
- Write "no layoff reports found", never "no layoffs".
- In WHAT THE COMPANY DOES, a customer count or competitor that no source gives is left out, not marked.
- A line in FACTS or THE ROLE that the posting does not answer is left out and becomes a recruiter question. When more than five things are missing, keep the five that matter most to the decision.
- Asking for a brief changes nothing in PitchIt.

## Words

Never show tool names, job ids such as `Partner-4`, `jobId`, `matchScore` or other field names from PitchIt's tools.
