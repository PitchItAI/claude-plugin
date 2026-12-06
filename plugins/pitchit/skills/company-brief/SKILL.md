---
name: company-brief
description: Use when the user asks for a brief on a company they may interview at or work for - "tell me about this company", "is it promising", "brief me on X", "who do I know there" - or on a PitchIt job they are looking at. Not for news about a job they applied to, such as "I have an interview at X": that is my-applications.
---

# Company brief

A fixed-format brief on a company the user is considering as an employer. Same sections, same order, every time, so briefs can be compared. The brief informs; the user decides. Give no verdict, score or recommendation.

## Before anything

Only when the brief starts from a PitchIt job: if the PitchIt tools are missing or say the user is not signed in, say how to connect, then stop:
- Claude Code: "Run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in. PitchIt emails you a code; signing in also creates your account."
- Claude desktop or Cowork: "Open the pitchit plugin from Customize, then Plugins, go to its Connectors tab, and connect PitchIt. PitchIt emails you a code; signing in also creates your account."

A brief on a company named by the user needs no PitchIt connection.

## Ask before LinkedIn

When the Claude in Chrome tools are connected, ask first, in one line, and wait for the answer: "Should I also look on your LinkedIn for people you know at <Company>? It only reads, and it takes a few minutes." Ask nothing when the user's request already asked who they know there: that is a yes. On a no, or any answer that is not a yes, skip "People you know there" and give the brief without that section.

## Gather

1. **The job posting.** When the brief starts from a PitchIt job, call `pitchit_get_job` with its id and use that listing. Otherwise read the real posting page. Ashby pages render only a title: use `https://api.ashbyhq.com/posting-api/job-board/<company>` instead.
2. **Web search**, three queries sent together: funding rounds and investors; headcount, founders and offices; news from the last 12 months including layoffs.
3. **Glassdoor.** Open the company's Glassdoor page and read the rating.
4. **People you know there**, only when the Claude in Chrome tools are connected and the user said yes. See "People you know" below. Otherwise skip this step: the brief comes without that section.

A page that cannot be opened is never guessed at: the matching output line says `not checked`. `not checked` is only for a page that failed, never for something the user did not give.

Keep the user's name and personal details out of every search query.

## Output

The reply is the brief: nothing before it, at most one short line after it. The LinkedIn question, when it is asked, comes in its own reply before the brief. Write it as plain text, not inside a code block, so its links can be clicked. Plain, short sentences. No tables. Short beats complete: leave a detail out rather than pad a line.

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

PEOPLE YOU KNOW AT <Company>
1. <Name>, <their role, and the employer shared with the user>. Knows <company person, title>; <second person, title>.
...
No warm path to: <key company people with no former colleague in common>

SOURCES
- [title](url)

APPLY
<job page link>. <Where to apply>
```

PEOPLE YOU KNOW appears only when the Claude in Chrome tools are connected and the user said yes. Without the tools, leave the section out and end with one line: "Connect Claude in Chrome and ask again to see who you know there." When the user said no, leave the section out and add nothing. APPLY appears only when the brief started from a PitchIt job. When no job is named, the heading is the company name alone, and Job location, Job type and THE ROLE are left out: they come from a posting.

**Where to apply:** when the job's `applyOn` is PitchIt, "Applying happens on PitchIt and sends your CV only." When it is CompanySite, "You apply on the company's own site, with your own account there:" followed by `companyJobPageUrl`.

**Job page link:** use the job's `pitchitJobPageUrl` when the result has one. Otherwise build it from the job's id: `<Source>-<id>` becomes `https://pitchit.co.il/app/jobs/<source in lower case>/<id>`, so `Partner-4` becomes `https://pitchit.co.il/app/jobs/partner/4`.

## People you know

Read only, in the user's own LinkedIn, through Claude in Chrome. It is slow, and a wrong click shows the user's profile view to a stranger.

1. **The user's former employers:** from their PitchIt profile when PitchIt is connected, otherwise from their own LinkedIn profile.
2. **Direct connections:** LinkedIn people search, keyword the company name, with the first-degree filter, then with the second-degree filter. Scroll before reading.
3. **Key company people:** the hiring manager, whoever held the role before, future peers, senior leaders. Six is enough.
4. For each key person, open their mutual-connections link. Find it with the page search and click that element, never a guessed position: a miss opens the profile.
5. On the mutual-connections page, type one former employer of the user in the search box. The result is the user's former colleagues who know that person. Repeat for each former employer.
6. Never click Connect, Message or Follow. Close the tab when done.

Rank, at most ten names:
1. Direct connections who work at the company now.
2. Former colleagues who know a key company person. Reaching more key people ranks higher; a more senior or more relevant company person ranks higher.
3. Everyone else, only to fill the list.

Leave out recruiters and salespeople: their connection counts are large and their ties are weak. Every line names the person's role and the employer they share with the user, because only the user knows who they really worked with. Fewer than ten real names is fine: never pad the list. A key person or page that could not be checked is listed as `not checked`.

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

Never show tool names, job ids such as `Partner-4`, `jobId`, `matchScore`, `applyOn`, `CompanySite` or other field names from PitchIt's tools.
