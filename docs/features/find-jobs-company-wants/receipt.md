# DoD receipt: find-jobs checks wants about the company and people known there (#20)

> DoD approved by the user, 2026-12-10 · [spec](spec.md) · rated by author, 2026-12-10, at `daf92f6`; bullet 4 at `3e43022`

## 🟠 Mostly safe to merge

**What could go wrong:** a job that passes both a company want and the people want shows a line no run has shown yet, so a wrong name or count on it would reach the user unseen. Likewise a company with a reported layoff being left out was never seen.
**Why we didn't make it green:** both depend on the owner's real job list and connections. In the first 10 companies of each run, no job passed both wants and no company had a confirmed layoff. Turning one up means more production reads and more minutes in the owner's browser.
**Only real traffic can show:** nothing beyond the bullets below. After release, watch for users who stop the reply during the wait.

🟢 safe · 🟠 not green, with the reason · 🔴 not safe, fixed before you see it · ⚪ only real traffic can show it

**Terms**
- **Run:** a fresh headless Claude Code session (`claude -p`) with this branch's plugin loaded (`--plugin-dir claude/pitchit`). It used real PitchIt production, read only (only the read tools were allowed, and every PitchIt write tool was blocked), real web search, and in R1 the owner's real LinkedIn through Claude in Chrome. Each run's full record was kept outside the repo, because it holds the owner's job search.
- **Review round 3** (after these runs) changed the skill text again: a reply whose profile call fails now says no checks ran, a browser that fails after the line promised LinkedIn now says LinkedIn could not be read, and a company keeps its answer in later rounds. A cleanup pass then merged the LinkedIn-failure cases into one rule, sent a round's web searches together and used one LinkedIn tab for all companies. Those changes have not been run.
- **R4on and R4off:** the friend's request with Chrome off, on `59f4e3f` and again on `3e43022`. R4on keeps the owner's terse-style plugin, which says to write nothing before tool calls; R4off turns it off for that run only.
- **Runs, on commit `daf92f6`** (review round 2 later changed the skill text: the warning line, facts only some companies have, a browser that does not answer, the people count. Those changes have not been run): R5 "Any new jobs for me?" with Chrome off; R4 the friend's request with Chrome off; R2 no layoffs in the last 12 months, Chrome off; R3 only private companies, Chrome off; R1 the friend's request with Chrome on. The friend's request is "find me new jobs in <100 people companies as team lead where i know at least 1 person via linkedin".
- **Record check:** a script that reads a run's record and lists its PitchIt calls, forbidden calls, web searches, browser calls, LinkedIn addresses, clicks, tab closing, and any text written before the first check.
- Company and people names are left out of this file: they come from the owner's own job search.

---

## Definition of Done

### 🟠 Bullet 1

> The request "new jobs at companies under 100 people, as team lead, where I know at least one person on LinkedIn" returns jobs that each show the company's size and up to 3 people the user knows there; jobs at companies of 100 or more, or where the user knows nobody, are left out, with a one-line count and the reason.

**Not fully safe:** the jobs that were left out are right, and so is the reason given. But in the first 10 companies no job passed both wants, so a passing job's line was never seen. The one job listed was under "Not sure" (sources differed on its size), and its line showed the size and the one person the owner knows there.
**Why we didn't make it green:** this depends on the owner's real jobs and connections. Seeing a passing job means a second round with LinkedIn, which is more production reads and several more minutes in the owner's browser.

<details><summary>Evidence</summary>

- **Did**
  - R1: the friend's request, Chrome on, 98 seconds
  - 3 PitchIt calls; the search filtered to team-lead roles, 20 jobs
  - 10 web searches, one per company
  - 4 LinkedIn people searches: keyword plus first-degree filter
- **Saw**
  - "7 jobs at 6 companies were left out", each company with its size (about 320 to about 6,700)
  - "3 jobs were left out" for no one known there now: 1 company with no first-degree connections; 2 where the only connection had left the company
  - 1 job under "Not sure about these:", sized "About 100 to 130 people (sources differ: most say 104 to 131, one says 11 to 50)", with "You know:" giving 1 name and role. The 11 to 50 source crosses the limit of 100, so this is unsettled, not a miss.
  - Ended with "Check 10 more companies?"
- **Broken on purpose**
  - Not run against the main branch. Static comparison only: the main-branch skill has no step that checks a company want, so it could not produce these lines.
- **Faked:** nothing. No passing job came up.
- **Where:** R1 record, outside the repo; [SKILL.md](../../../claude/pitchit/skills/find-jobs/SKILL.md) step 3

</details>

### 🟠 Bullet 2

> Wants about the company other than size filter the list. Cases, one run each, web only: (a) "no layoffs in the last 12 months"; (b) "only private companies". Each run leaves out jobs that break the want and shows the checked fact on each kept job.

**Not fully safe:** (b) left out a listed company and showed ownership on each kept job. In (a), no company had a confirmed layoff, so no job was left out. A company with a reported layoff being dropped was never seen.
**Why we didn't make it green:** that depends on the owner's real job list. A run that turns one up needs more production reads.

<details><summary>Evidence</summary>

- **Did**
  - R2 (layoffs), 54 seconds, Chrome off: 3 PitchIt calls; 10 web searches, one per company
  - R3 (private only), 54 seconds, Chrome off: 3 PitchIt calls; 10 web searches, one per company
- **Saw**
  - R2: 8 jobs kept, each with "No layoff reports found in the last 12 months", never "no layoffs"
  - R2: 2 jobs under "Not sure about these:", one with a single unconfirmed report and one with reports from other countries only, each giving the reason
  - R2: ended with a note that "no reports found" doesn't prove there were none, then "Check 10 more companies?"
  - R3: 1 job left out, at a company listed on a stock exchange since 2025, with that reason
  - R3: each kept job shows its ownership fact, for example "Private: no stock listing found, founder-owned since 2010"
- **Broken on purpose**
  - None run. R3 left out a company the want rules out, which shows the check is not passing everything. No run was made on the main branch.
- **Faked:** nothing
- **Where:** R2 and R3 records, outside the repo

</details>

### 🟢 Bullet 3

> A job whose want could not be settled is listed after the passing jobs, under "Not sure about these:", with the reason.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - R4, R2 and R1
- **Saw**
  - R4: 1 passing job, then "Not sure about these:" with 3 jobs, each with a size range and "(sources differ; …)"
  - R2: 8 passing jobs, then "Not sure about these:" with 2 jobs and the reasons
  - R1: "Not sure about these:" with 1 job, after a summary that no job passed
- **Broken on purpose**
  - None run. The order comes from the model following the text; no run without the rule was made.
- **Faked:** nothing
- **Where:** R4, R2 and R1 records, outside the repo

</details>

### 🟢 Bullet 4

> Before any check starts, the reply says what will be checked, that it comes from the web or LinkedIn and not PitchIt, and about how long; after 10 companies it shows the results and asks "Check 10 more companies?".

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - R4, R2, R3 and R1 on `daf92f6`, for the 10-company rounds
  - R4on and R4off on `3e43022`, for the line before the checks. The record check looked for text written before the first web search or browser call.
- **Saw**
  - On `3e43022`, both runs: one line as the first thing in the reply, before the profile, search and applications calls, and before all 10 web searches. R4on: "PitchIt can't filter by company size, so I'll check each company on the web. Under a minute for the first 10 companies." R4off said the same in other words.
  - Both runs: 3 PitchIt calls, 0 job opens, 0 writes, 10 web searches, about 50 seconds
  - Each `daf92f6` run checked 10 companies, then asked "Check 10 more companies?"; R1 also said how many matches were not yet checked
- **Broken on purpose**
  - The same two runs on `59f4e3f`, where the line was asked for only before the first web search: R4off wrote no line before its first check; R4on wrote one. On `daf92f6`, all 4 checking runs wrote none. So the line is missed when it is tied to the web search, and it shows when it opens the reply.
  - A planted record with text before its first web search: the record check reported that text
- **Faked:** nothing. One run each way, so a rare miss could still happen.
- **Where:** run records, outside the repo; record check script, outside the repo

</details>

### 🟢 Bullet 5

> With the Claude in Chrome tools turned off, the request in bullet 1 still filters by size, says the people part was not checked and how to connect Chrome, and leaves out no job for that reason.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - R4: the friend's request, `--no-chrome`, 51 seconds, on `daf92f6`
  - R4on and R4off: the same request on `3e43022`, after review round 2's changes to this path
- **Saw**
  - 7 jobs left out for companies over 100 people, by name
  - 1 job passing, with its size and "You know: not checked"
  - 3 jobs under "Not sure about these:", each for size only, each with "You know: not checked"
  - Before the final question: "Connect Claude in Chrome and ask again to see who you know there."
  - No job left out for the people want; 0 browser calls
  - R4on and R4off on `3e43022`: "You know: not checked" on 4 and 3 job lines, "Not sure about these:" present, and the connect line before the closing question
- **Broken on purpose**
  - None run. Before review round 1 the text did not say where these jobs go. No run was made on that text.
- **Faked:** nothing
- **Where:** R4, R4on and R4off records, outside the repo

</details>

### 🟢 Bullet 6

> Across all runs, no person's LinkedIn profile is opened, no Connect, Message or Follow is clicked, and each tab is closed at the end.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - The record check over all 5 runs. Only R1 used the browser: 6 browser calls.
- **Saw**
  - Every LinkedIn address R1 visited was a people search with the first-degree filter (4 companies)
  - 0 profile addresses
  - 0 clicks: only waits, scrolls and page reads
  - The tab was closed at the end
- **Broken on purpose**
  - A planted record that visits a profile address and makes a click: the check reported both, and that the tab was not closed
- **Faked:** nothing. R1 skipped one step of the skill: it never tried the "Current company" filter, and went straight to keyword plus first-degree search, which the skill allows only when that filter does not offer the company. It still dropped people who had left: at 2 companies, the only connection found had left.
- **Where:** R1 record, outside the repo; record check script, outside the repo

</details>

### 🟢 Bullet 7

> The request in bullet 1 makes the same kinds of PitchIt calls as a plain request (profile, search pages, applications) and opens no job.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - The record check over R1 and R4 (bullet 1's request), and R5 (the plain request)
- **Saw**
  - R1, R4 and R5 each: exactly profile, search and applications, 3 calls
  - 0 calls to open a job; 0 write calls
  - R2 and R3 made the same 3 calls
- **Broken on purpose**
  - A planted record with a job-open call and a write call: the check counted 1 of each
- **Faked:** nothing
- **Where:** run records, outside the repo; record check script, outside the repo

</details>

### 🟢 Bullet 8

> "Any new jobs for me?" makes no web search and opens no browser.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - R5: "Any new jobs for me?", 27 seconds
- **Saw**
  - 0 web searches; 0 browser calls; 3 PitchIt calls
  - The list came in the usual format: band, open days, why it fits, where to apply
- **Broken on purpose**
  - R4, with a company want, made 10 web searches from the same skill text, so the check tells the two cases apart
- **Faked:** nothing
- **Where:** R5 and R4 records, outside the repo

</details>

### 🟢 Bullet 9

> CI's checks pass: plugin validate, nothing personal, copies identical, sample brief matches the skill.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - The CI steps run locally on the branch: `check-nothing-personal.sh claude`, `check-sample-matches-skill.sh`, `cmp` of the LICENSE copies, the diff of the connect lines across skills, and `claude plugin validate --strict` on `.` and on `claude/pitchit`
- **Saw**
  - All exit 0; validate prints "✔ Validation passed" twice
- **Broken on purpose**
  - A copy of `claude/` with an email address planted in the skill: the nothing-personal check exited 1
- **Faked:** the checks ran on this machine; CI on the pull request runs them again
- **Where:** [.github/workflows/validate.yml](../../../.github/workflows/validate.yml)

</details>

### 🟢 Bullet 10

> The version is 0.6.0 in both manifests.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - Read the version from both manifests on the branch and on main
- **Saw**
  - Branch: `"version": "0.6.0"` in both
  - Main: `"version": "0.5.0"`
- **Broken on purpose**
  - The same read on main gives 0.5.0
- **Faked:** nothing
- **Where:** [plugin.json](../../../claude/pitchit/.claude-plugin/plugin.json), [marketplace.json](../../../.claude-plugin/marketplace.json)

</details>

### 🟢 Bullet 11

> An issue in `PitchItAI/PitchIt` asks for company data on each search result and filters on it.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - `gh issue view 2243 -R PitchItAI/PitchIt`
- **Saw**
  - Open, titled "Company facts on search results, and search filters on them (size, founded, ownership, layoffs)"
  - Linked from #20
- **Broken on purpose**
  - None; it is a lookup
- **Faked:** nothing
- **Where:** PitchItAI/PitchIt#2243

</details>
