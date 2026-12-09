---
name: company-brief
description: Use when the user asks for a brief on a company they may interview at or work for - "tell me about this company", "is it promising", "brief me on X", "who do I know there" - or on a PitchIt job they are looking at. Not for news about a job they applied to, such as "I have an interview at X": that is my-applications.
---

# Company brief

A fixed-format brief on a company the user is considering as an employer. Same sections, same order, every time, so briefs can be compared. The brief informs; the user decides. Give no verdict, score or recommendation: never say to apply or not to. Saying what a fact means for someone working there is not a verdict, and the brief does it.

## Before anything

Only when the brief starts from a PitchIt job: if the PitchIt tools are missing or say the user is not signed in, say how to connect, then stop:
- Claude Code: "Run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in. PitchIt emails you a code; signing in also creates your account."
- Claude desktop or Cowork: "Open the pitchit plugin from Customize, then Plugins, go to its Connectors tab, and connect PitchIt. PitchIt emails you a code; signing in also creates your account."

A brief on a company named by the user needs no PitchIt connection.

## LinkedIn comes after the brief

The brief comes first; LinkedIn is offered at its end, because reading LinkedIn takes minutes and the brief should not wait for it.

- **Claude in Chrome tools connected:** end the brief with one line: "Want me to check your LinkedIn for people you know at <Company>? It only reads, and it can take a few minutes." On a yes, follow "People you know" below and reply with the PEOPLE YOU KNOW section alone. On a no, or any answer that is not a yes, do nothing more.
- **The request already asked who they know there:** that is a yes. Write the brief first and end it with one line: "Checking your LinkedIn now. This can take a few minutes." Only then follow "People you know", and give the PEOPLE YOU KNOW section in its own reply. The brief never waits for LinkedIn.
- **No Claude in Chrome tools:** end the brief with one line: "Connect Claude in Chrome and ask again to see who you know there."

## Gather

Gather in one round: send every call below in a single message so they run at the same time. Never use the Agent tool or any helper agent in this skill: when a page must be read, call WebFetch yourself. Use the standard web search mode.

1. **The job posting.** When the brief starts from a PitchIt job with its id or link, call `pitchit_get_job`. When the user names a job but gives no link and PitchIt is connected, call `pitchit_search_jobs` with the company name in the same round; its listing has only a one-line summary, so then call `pitchit_get_job` for the matching job. When PitchIt has the job, do not open any other posting page. Only when PitchIt has no copy, read the real posting page in a second round. Ashby pages render only a title: use `https://api.ashbyhq.com/posting-api/job-board/<company>` instead.
2. **Web search**, four queries: funding and investors, or the stock exchange when the company is public; headcount and office addresses; news from the last 12 months including layoffs; the company's Glassdoor rating.
3. **Glassdoor:** take the rating from a search result that states the number. Do not open Glassdoor's pages: they refuse automated reads.

When a lookup fails, nothing is guessed: the matching output line says `not checked`. `not checked` is only for a lookup that failed, never for something the user did not give.

Keep the user's name and personal details out of every search query.

## Output

The reply is the brief: nothing before it, at most one short line after it (the LinkedIn line above). Write it as plain text, not inside a code block, so its links can be clicked. Plain, short sentences. No tables. Short beats complete: leave a detail out rather than pad a line.

```
<Company>: <job title>
Checked: <date>

IN SHORT
<Two or three sentences: what the company does and who buys it, how it is doing, and what that means for someone joining now.>

FACTS
- Founded: <year>
- Size: <number> people
- Office: <street, city>. <hybrid with days in office / on site / remote>; <full time>
- Glassdoor: <number>, <review count> reviews
- Funding: <total> raised. Last round: <round>, <amount>, <date>, <lead investor>. Valuation: <amount>

SIGNALS
Good:
- <at most three. A fact, a colon, what it means for someone working there.>
Watch:
- <at most three, in the same form.>

THE ROLE
- Reports to: <title>
- Team: <what the role leads>
- Why it is open: <new role / replaces someone>

APPLY
<job page link>. <Where to apply>
```

PEOPLE YOU KNOW is never part of the brief: it comes in its own reply after it, in the format under "People you know". APPLY appears only when the brief started from a PitchIt job. THE ROLE and the job type on the Office line come from a posting: with no posting they are left out. When no job is named, the heading is the company name alone. A job the user names by title alone, with no posting found, keeps its title in the heading and counts as no posting for the rest.

**A public company** has no Funding line. Its line is `- Public company: <stock exchange> since <year>`: no rounds, no total, no valuation.

**Where to apply:** when the job's `applyOn` is PitchIt, its id starts with `External-` and the `pitchit_apply_with_cv` tool is available, "PitchIt can apply for you with your CV only. When you ask, I show you what is sent before anything goes." When `applyOn` is PitchIt for any other job, "Applying happens on the job page and sends your CV only." When it is CompanySite, "You apply on the company's own site, with your own account there:" followed by `companyJobPageUrl`. When the job has no `applyOn`, "Open the job page to see how to apply." Never guess where to apply. The APPLY line asks nothing, so the brief ends on one question at most: the LinkedIn line.

**Job page link:** use the job's `pitchitJobPageUrl` when the result has one. Otherwise build it from the job's id: `<Source>-<id>` becomes `https://pitchit.co.il/app/jobs/<source in lower case>/<id>`, so `Partner-4` becomes `https://pitchit.co.il/app/jobs/partner/4`.

## People you know

Read only, in the user's own LinkedIn, through Claude in Chrome. Runs only after a yes, with the Claude in Chrome tools connected. It can take a few minutes, and the user was told so before it starts.

1. **Search:** LinkedIn people search, keyword the company name, with the first-degree filter only. Scroll before reading.
2. **Read the result list only:** each person's name and role. Open no other person's profile: a visit shows the user's profile view to a stranger. Keep only people who work at the company now.
3. Never click Connect, Message or Follow. Close the tab when done.

**The field** is the job's field: R&D for a developer job, sales for a sales job. When no job is named, it is the user's own field: from what they said, from their PitchIt profile when PitchIt is connected, otherwise from their own LinkedIn profile.

Order, at most ten names:
1. People in the field, the most senior first. For an R&D job the VP R&D leads the list; for a sales job the VP Sales does.
2. Everyone else at the company, in the order LinkedIn gave them. Seniority earns nothing outside the field: for an R&D job, a VP Sales ranks no higher than anyone else in this group.

Nobody is left out for their field or their job: anyone at the company can help, recruiters and salespeople included. They only rank lower when they are outside the field. Fewer than ten real names is fine: never pad the list.

```
PEOPLE YOU KNOW AT <Company>
1. <Name>, <their role>
...
```

When the search finds nobody, the section has one line under its heading: "No direct connections." When the search page could not be read, that line is `not checked`, and no second-degree question is asked.

**Fewer than three names:** end the section with one question: "Only <number> direct connections at <Company>. Want me to look at second-degree connections too?" With none: "Want me to look at second-degree connections?" Never search second-degree connections without a yes to that question, or the user asking for them: the list is long and slow to read. On a no, or any answer that is not a yes, do nothing more.

On a yes, say "Checking second-degree connections now. This can take a few minutes." Then run the same search once with the second-degree filter. Read the result list only; open no profile and no mutual-connections page. Keep only people in the field who work at the company now, the most senior first, at most ten. Each line names the mutual connection LinkedIn shows on that result, because a second-degree name is only useful with the person who links the user to it; leave "Through" out when LinkedIn shows none.

```
SECOND-DEGREE CONNECTIONS AT <Company>
1. <Name>, <their role>. Through <mutual connection>
...
```

## Rules

- **Uncertain details are marked on the same line**, in brackets, with the reason: `(uncertain: sources say 200 to 250)`, `(reported by a news site, not confirmed)`, `(my inference from LinkedIn)`.
- **IN SHORT** says what the lines below it add up to for someone joining now: how stable the company is, whether it is growing, what is uncertain. Every claim in it rests on a line of the brief or on a page read in this run.
- **Signals:** each is one line: the fact, a colon, what it means for someone working there. Keep the meaning plain and modest, such as "hiring can slow": never a prediction stated as fact. Keep the three per side that matter most to someone joining. A public company's share price movement belongs here when a source gives it.
- **Office:** one office only. The job's office when the posting names it; otherwise the company's office in the user's country, when the user said where they are or their PitchIt profile does; otherwise the headquarters. Give the street when the posting or another source gives it, and never guess one.
- **Funding:** leave out any part that no source gives. A valuation that was not disclosed is left out, not written as "not disclosed".
- **Glassdoor:** report the number a search result states, with the review count when given. When no result states it, write `not checked`.
- **No pay line, no working-hours line.**
- Third-party revenue estimates conflict. Report that no reliable figure exists; never pick one.
- **A money or growth figure names its period and when it was reported:** `Q3 2026 (reported November 9)`. Never "last quarter" or "recently". When the sources leave the period unclear, one more search to settle it is allowed; if it stays unclear, mark it uncertain. Compare a hiring plan with today's headcount and open roles.
- Write "no layoff reports found", never "no layoffs".
- A line in FACTS or THE ROLE that no source answers is left out.
- **No sources in the brief:** no source list and no source links. Keep track of the pages used: when the user asks where something came from, list them as links.
- Asking for a brief changes nothing in PitchIt. When the user asks to apply, load the `find-jobs` skill and follow its Apply section from step 1: nothing is sent without the user's yes to the proposal for that job.

## Words

Never show tool names, job ids such as `Partner-4`, `jobId`, `matchScore`, `applyOn`, `CompanySite` or other field names from PitchIt's tools.
