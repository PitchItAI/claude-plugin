# find-jobs: wants about the company and about people the user knows there

Status: approved by the user, 2026-12-10.

## Why

A PitchIt user asked find-jobs: "find me new jobs in <100 people companies as team lead where i know at least 1 person via linkedin". Claude answered that PitchIt cannot apply either filter, and sorted the list by a guessed company size. The user got neither filter.

Both filters can be applied outside PitchIt's search, and both were applied by hand in an earlier session: company size from web searches, and people the user knows from a LinkedIn people search in Claude in Chrome. The skill should do that itself.

## What the user decided

- **Flexible:** any want about the company that PitchIt's search cannot filter on is checked by the skill (size, founded year, funding or ownership, public or private, layoffs, and so on). Size is one case, not a special one.
- **Same as filtering today:** this extends "Jobs for me" step 3, which already leaves out jobs that break a want the search filters could not express. No new section, no grouping of the list by company.
- **Unclear stays:** a job whose want could not be settled stays in the list, after the jobs that pass, marked with why.
- **Ten companies a round:** the skill checks up to 10 companies, shows what it has, then asks whether to check 10 more.
- **Facts about the company come from a web search only.** Every PitchIt tool call counts against the user's daily allowance (Free: 20 calls a day, Pro: 300, in `PitchIt.Api/appsettings.json` on PitchIt's main). Opening each job to read its company facts would spend most of a free user's day on one request, and PitchIt's own size data is sparse today: a size is known only when some posting of the company stated it.
- **Skill first, PitchIt later:** the skill ships on today's API. In parallel, a PitchIt issue asks for company data on each search result and a company filter in the search. When that ships, the skill reads it from the search results instead of searching the web.

## Design

### Step 3 of "Jobs for me"

Step 3 today: "Leave out jobs that break a want the user stated in this conversation and that the filters could not express. Say how many were left out and why, in one line."

It gains where the facts come from:

1. **A want about the company** (its size, age, funding, owner, public or private, layoffs): one web search per company, standard mode. A company already checked keeps its answer for its other jobs in the list. Keep the user's name and personal details out of the query.
2. **A want about people the user knows there:** LinkedIn, through Claude in Chrome, only for jobs that passed every other want. The same read-only steps as company-brief's "People you know": a people search with first-degree connections and "Current company" set to the company; read the result list only; open no one's profile; never click Connect, Message or Follow; close the tab when done. A company already checked keeps its answer.
3. **Settled:** the job passes or is left out. **Not settled** (sources disagree across the limit, no source gives the fact, or the LinkedIn page could not be read): the job stays, marked with why.

Checks run in best-match order. The cheap checks (web) run before the slow one (LinkedIn), so LinkedIn only runs for jobs still in the list.

### Rounds of ten companies

- Before any check starts, one line says what will be checked, that it comes from the web (and LinkedIn, when people are asked about) rather than from PitchIt, so a fact can be off, and about how long: a few seconds per company on the web, about 20 seconds per company on LinkedIn (R1 read 4 companies in about a minute). For example: "PitchIt can't filter by company size, so I'll check each company on the web, and your LinkedIn for people you know there. About 4 minutes for the first 10 companies." The line tells; it does not ask. The request is the yes, as in company-brief.
- After 10 companies are checked, the list shows what passed and what is unclear, and ends with: "Check 10 more companies?" On a yes, the next 10, reading the next search page when needed. The search's limit of 3 pages per round stays.

### The job lines

Each job that went through a check gains one line with what was checked, before "Where to apply":

```
<Company>: <title>
<Band> match. Open <N> days. <why it fits>
About 60 people. You know: <Name>, <role>; <Name>, <role>
<Where to apply>
<job page link>
```

- At most 3 names per job; more are counted: "and 4 more".
- An uncertain fact is marked in brackets with the reason, as in company-brief: "About 80 to 130 people (sources differ)".
- Jobs that pass come first; unclear jobs follow under the line "Not sure about these:", each with why.

### Without Claude in Chrome

A want about people the user knows cannot be checked. The other wants still filter. One line says the people part was not checked and how to connect: "Connect Claude in Chrome and ask again to see who you know there." No job is left out for that want.

### Unchanged

- A request with no such want makes no web search and opens no browser.
- No PitchIt call is added: profile, search pages and applications, as today.
- PitchIt still ranks; the skill never reorders by a checked fact.

### Also in this change

- Version 0.5.0 to 0.6.0 in `claude/pitchit/.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`.
- README "What you can ask": one row for a request with company wants, for example "Jobs at companies under 100 people where I know someone."
- An issue in `PitchItAI/PitchIt`: company data on each search result (employees, founded, ownership, layoffs, rating) and filters on them in the search, so the skill can stop searching the web.

## Proof

No screen changes: the skill's output is chat text. Proof is a DoD receipt (`receipt.md` in this folder) from real runs: a fresh Claude Code session with this branch's plugin loaded, real PitchIt, real web search and the user's real LinkedIn in Claude in Chrome.

- The runs read PitchIt production (`api.pitchit.co.il`): profile, search and applications, read only. The plugin's connector points there and staging has no copy of the user's profile and matches. Each run waits for the user's yes, naming production.
- LinkedIn runs read the user's own connections. Nothing is written anywhere.

## Definition of Done

DoD approved by the user, 2026-12-10.

Lanes: **real run** is a fresh Claude Code session with this branch's plugin loaded, real PitchIt, real web search and the user's real LinkedIn; **static** is a file check, nothing runs.

1. The request "new jobs at companies under 100 people, as team lead, where I know at least one person on LinkedIn" returns jobs that each show the company's size and up to 3 people the user knows there; jobs at companies of 100 or more, or where the user knows nobody, are left out, with a one-line count and the reason. *Real run.*
2. Wants about the company other than size filter the list. Cases, one run each, web only: (a) "no layoffs in the last 12 months"; (b) "only private companies". Each run leaves out jobs that break the want and shows the checked fact on each kept job. *Real run.*
3. A job whose want could not be settled is listed after the passing jobs, under "Not sure about these:", with the reason. *Real run; stays orange in the receipt when no run produces an unclear case.*
4. Before any check starts, the reply says what will be checked, that it comes from the web or LinkedIn and not PitchIt, and about how long; after 10 companies it shows the results and asks "Check 10 more companies?". *Real run.*
5. With the Claude in Chrome tools turned off, the request in bullet 1 still filters by size, says the people part was not checked and how to connect Chrome, and leaves out no job for that reason. *Real run.*
6. Across all runs, no person's LinkedIn profile is opened, no Connect, Message or Follow is clicked, and each tab is closed at the end. *Real run, read from the run's browser calls.*
7. The request in bullet 1 makes the same kinds of PitchIt calls as a plain request (profile, search pages, applications) and opens no job. *Real run, counted from the run's record.*
8. "Any new jobs for me?" makes no web search and opens no browser. *Real run.*
9. CI's checks pass: plugin validate, nothing personal, copies identical, sample brief matches the skill. *Static.*
10. The version is 0.6.0 in both manifests. *Static.*
11. An issue in `PitchItAI/PitchIt` asks for company data on each search result and filters on it. *Static.*

Done when: merged. Size: small (one skill file, two manifests, one README row). Risk: reversible (a version bump rolls back).
