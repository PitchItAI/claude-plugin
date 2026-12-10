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

## LinkedIn

Reading LinkedIn takes a minute or more, so it runs only when the user asked for it. When they did not, the brief comes alone and LinkedIn is offered at its end.

- **Claude in Chrome tools connected, and the request did not ask who they know there:** end the brief with one line: "Want me to check your LinkedIn for people you know at <Company>? It only reads, and it can take a few minutes." When PitchIt can apply for the user (the first case of "Where to apply" below), that line asks both, and the APPLY section asks nothing: "Want me to check your LinkedIn for people you know at <Company> (it only reads and can take a few minutes), or apply to this job? I'll show you what is sent before anything goes." On a yes to LinkedIn, follow "People you know" below and reply with the PEOPLE YOU KNOW section. A yes to applying goes to the `find-jobs` Apply section, as the last rule below says. On a no, or any answer that is neither, do nothing more.
- **Claude in Chrome tools connected, and the request already asked who they know there:** that is a yes, so the question above is not asked. Finish Gather, then follow "People you know", and only then reply. That one reply holds the whole brief, a blank line, and the PEOPLE YOU KNOW section. The brief is written once, in that final reply, never in notes before or between the calls: the final reply is the part the user is sure to read. Never write "the brief is above".
- **No Claude in Chrome tools**, whatever the request asked: end the brief with one line: "Connect Claude in Chrome and ask again to see who you know there." Never say LinkedIn is being checked.

## Gather

Gather in one round: send every call below in a single message so they run at the same time. Never use the Agent tool or any helper agent in this skill: when a page must be read, call WebFetch yourself. Use the standard web search mode.

1. **The job posting.** When the brief starts from a PitchIt job with its id or link, call `pitchit_get_job`. When the user names a job but gives no link and PitchIt is connected, call `pitchit_search_jobs` with the company name in the same round; its listing has only a one-line summary, so then call `pitchit_get_job` for the matching job. When PitchIt has the job, do not open any other posting page. Only when PitchIt has no copy, read the real posting page in a second round. Ashby pages render only a title: use `https://api.ashbyhq.com/posting-api/job-board/<company>` instead.
2. **Web search**, five queries: funding and investors, or the stock exchange and listing year when the company is public; founding year, headcount and office addresses; news from the last 12 months including layoffs; the company's Glassdoor rating; the company's own careers page.
3. **Glassdoor:** take the rating from a search result that states the number. Do not open Glassdoor's pages: they refuse automated reads.
4. **The user's profile:** when the PitchIt tools are there, call `pitchit_get_my_profile` in the same round, unless it was already called in this conversation. It gives the user's country for the Office line and their field for "People you know". If it says the user is not signed in, go on without it: only a brief that starts from a PitchIt job needs the sign-in.
5. **Open roles:** in a second round, read the company's own careers page once with WebFetch. Count the open roles, and those in the job's field when the page groups them. Many careers pages show their list only in a browser: when the read gives no list, there is no open-roles signal. Never estimate a count, and never take one from a job site that is not the company's own.

When a lookup fails, nothing is guessed: the matching output line says `not checked`. `not checked` is only for a lookup that failed, such as a search that returned an error: never for something the user did not give, and never for a lookup that ran and found no answer. That line is left out, apart from the two lines the Rules name.

Keep the user's name and personal details out of every search query.

## Output

The reply is the brief: nothing before it. After it comes at most one short line (the LinkedIn line above), or the PEOPLE YOU KNOW section when the request asked who the user knows there. Write it as plain text, not inside a code block, so its links can be clicked. Plain, short sentences. No tables. Short beats complete: leave a detail out rather than pad a line.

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
- Layoffs, last 12 months: <about <number> people, <month and year> / no layoff reports found>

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

PEOPLE YOU KNOW is not one of the brief's sections: it follows the brief, in the format under "People you know". It is in the same reply when the request asked who the user knows there, and in its own reply when the user said yes to the question. APPLY appears only when the brief started from a PitchIt job. THE ROLE and the job type on the Office line come from a posting: with no posting they are left out. When no job is named, the heading is the company name alone. A job the user names by title alone, with no posting found, keeps its title in the heading and counts as no posting for the rest.

**A public company** has no Funding line. In its place is `- Public company: <stock exchange> since <year>`: no rounds, no total, no valuation.

**Where to apply:** when the job's `applyOn` is PitchIt, its id starts with `External-` and the `pitchit_apply_with_cv` tool is available, "PitchIt can apply for you with your CV only. Want me to apply? I'll show you what is sent before anything goes." When `applyOn` is PitchIt for any other job, "Applying happens on the job page and sends your CV only." When it is CompanySite, "You apply on the company's own site, with your own account there:" followed by `companyJobPageUrl`. When the job has no `applyOn`, "Open the job page to see how to apply." Never guess where to apply. Only the first of these asks; the others ask nothing. When the brief ends on the LinkedIn question, the first one drops its question and keeps "PitchIt can apply for you with your CV only.": the LinkedIn line asks both, so the brief ends on one question. A yes to that offer is not a yes to apply: it goes to the `find-jobs` Apply section, as the last rule below says.

**Job page link:** use the job's `pitchitJobPageUrl` when the result has one. Otherwise build it from the job's id: `<Source>-<id>` becomes `https://pitchit.co.il/app/jobs/<source in lower case>/<id>`, so `Partner-4` becomes `https://pitchit.co.il/app/jobs/partner/4`.

## People you know

Read only, in the user's own LinkedIn, through Claude in Chrome. Runs only after a yes, or when the request asked who the user knows there, and only with the Claude in Chrome tools connected. It can take a few minutes.

1. **Search:** LinkedIn people search with two filters: first-degree connections, and "Current company" set to the company. Without the company filter the results include people who left years ago or only mention the company. When the filter does not offer the company, search by the company name as keyword instead, and keep only people whose result line names the company as where they work now. Scroll before reading.
2. **Read the result list only:** each person's name and role. Open no other person's profile: a visit shows the user's profile view to a stranger.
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

**More than ten:** the list comes from the first page of results. When LinkedIn's result count is higher than the number of names listed, end the section with one question: "<number> more people you know work at <Company>. Want their names?" Leave the number out when LinkedIn shows no count. On a yes, read the following pages, at most three, and list those people in the same order under the same heading. On a no, or any answer that is not a yes, do nothing more.

**Fewer than three names:** end the section with one question: "Only <number> direct connections at <Company>. Want me to look at second-degree connections too?" With one name, "Only 1 direct connection at <Company>." With none: "Want me to look at second-degree connections?" Never search second-degree connections without a yes to that question, or the user asking for them: the list is long and slow to read. On a no, or any answer that is not a yes, do nothing more.

On a yes, say "Checking second-degree connections now. This can take a few minutes." Then run the same search once with the second-degree filter in place of the first-degree one. Read the result list only; open no profile and no mutual-connections page. Keep only people in the field, the most senior first, at most ten. Each line names the mutual connection LinkedIn shows on that result, because a second-degree name is only useful with the person who links the user to it; leave "Through" out when LinkedIn shows none.

```
SECOND-DEGREE CONNECTIONS AT <Company>
1. <Name>, <their role>. Through <mutual connection>
...
```

When the search finds nobody in the field, the section has one line under its heading: "No second-degree connections in <field>." Never fill it with people outside the field. When the search page could not be read, that line is `not checked`.

## Rules

- **Uncertain details are marked on the same line**, in brackets, with the reason: `(uncertain: sources say 200 to 250)`, `(reported by a news site, not confirmed)`, `(my inference from the posting)`.
- **IN SHORT** says what the lines below it add up to for someone joining now: how stable the company is, whether it is growing, what is uncertain. Every claim in it rests on a line of the brief or on a page read in this run. A detail that is marked uncertain below is not stated as fact here: write "a news site reports", or leave it out.
- **Signals:** each is one line: the fact, a colon, what it means for someone working there. Keep the meaning plain and modest, such as "hiring can slow": never a prediction stated as fact. Keep the three per side that matter most to someone joining. A public company's share price movement belongs here when a source gives it.
- **Open roles** are a signal when the careers page gave a count, with the month it was read: `14 open roles, 6 of them in R&D (December 2026): the team is growing`. Under Good when the company is hiring in the job's field; under Watch when the page shows no open role in that field. It takes one of the three places.
- **Office:** one office only. The job's office when the posting names it; otherwise the company's office in the user's country, when the user said where they are or their PitchIt profile does; otherwise the headquarters. Give the street when the posting or another source gives it, and never guess one.
- **Funding:** leave out any part that no source gives. A valuation that was not disclosed is left out, not written as "not disclosed".
- **Glassdoor:** report the number a search result states, with the review count when given. When no result states it, write `not checked`: this line is never left out, because a rating almost always exists and the skill may not open the page that has it.
- **No pay line, no working-hours line.**
- Third-party revenue estimates conflict. Report that no reliable figure exists; never pick one.
- **A revenue, profit or growth figure names its period and when it was reported:** `Q3 2026 (reported November 9)`. A funding round carries its own date and needs nothing more. Never "last quarter" or "recently". When the sources leave the period unclear, one more search to settle it is allowed; if it stays unclear, mark it uncertain. Compare a hiring plan with today's headcount and open roles.
- **Layoffs:** the line is in every brief, because a layoff is the fact that matters most to someone joining. When the news search ran and found none, write "no layoff reports found", never "no layoffs". When that search failed, write `not checked`. A layoff on this line is not repeated under Watch: the three places there go to other things.
- A line in FACTS or THE ROLE whose lookup ran and found no answer is left out. Glassdoor and Layoffs are the two exceptions, above: they are in every brief.
- **No sources in the brief:** no source list and no source links. Keep track of the pages used: when the user asks where something came from, list them as links.
- Asking for a brief changes nothing in PitchIt. When the user asks to apply, load the `find-jobs` skill and follow its Apply section from step 1: nothing is sent without the user's yes to the proposal for that job.

## Words

Never show tool names, job ids such as `Partner-4`, `jobId`, `matchScore`, `applyOn`, `CompanySite` or other field names from PitchIt's tools.
