# DoD receipt: find-jobs checks wants about the company and people known there (#20)

> DoD approved by the user, 2026-12-10 · [spec](spec.md) · rated by author, 2026-12-10, at `daf92f6`

## 🟠 Mostly safe to merge

**What could go wrong:** the user asks for jobs at small companies, waits a minute or more, and gets no word first that Claude is checking the web and how long it will take. In every test run, the line that should come before the checks was missing.
**Why we didn't make it green:** the runs were made under a style rule that says to write nothing before tool calls. The plan chose that rule on purpose, to test exactly this line, and the line failed under it. Whether the line appears without that rule has not been run. After review round 2 the skill's wording for the line was made stronger and given a reason, and that wording has not been run yet. Each run reads PitchIt production and waits for the owner's yes.
**Only real traffic can show:** nothing beyond the bullets below. After release, watch for users who stop the reply during the wait.

🟢 safe · 🟠 not green, with the reason · 🔴 not safe, fixed before you see it · ⚪ only real traffic can show it

**Terms**
- **Run:** a fresh headless Claude Code session (`claude -p`) with this branch's plugin loaded (`--plugin-dir claude/pitchit`). It used real PitchIt production, read only (only the read tools were allowed, and every PitchIt write tool was blocked), real web search, and in R1 the owner's real LinkedIn through Claude in Chrome. Each run's full record was kept outside the repo, because it holds the owner's job search.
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

### 🟠 Bullet 4

> Before any check starts, the reply says what will be checked, that it comes from the web or LinkedIn and not PitchIt, and about how long; after 10 companies it shows the results and asks "Check 10 more companies?".

**Not fully safe:** the second half holds. Every checking run stopped after 10 companies and asked "Check 10 more companies?". The first half failed: no run wrote the line before its first check. Each run said only in its final answer that the facts came from the web.
**Why we didn't make it green:** the line was missing under the condition the plan chose to test it: a style rule that says to write nothing before tool calls. The skill text may be too weak. Its wording was made stronger and given a reason after review round 2, but that has not been run. Neither has a run without the style rule.

<details><summary>Evidence</summary>

- **Did**
  - R4, R2, R3 and R1. The record check looked for any text written before the first web search or browser call.
- **Saw**
  - Text before the first check: none, in all 4 runs
  - Each run checked 10 companies, then asked "Check 10 more companies?" at the end
  - R1 also said how many matches were not yet checked: "47 more team lead matches"
- **Broken on purpose**
  - A planted record with text before its first web search: the record check reported that text. So an empty result in the runs is a real miss, not a blind check.
- **Faked:** nothing
- **Where:** run records, outside the repo; record check script, outside the repo

</details>

### 🟢 Bullet 5

> With the Claude in Chrome tools turned off, the request in bullet 1 still filters by size, says the people part was not checked and how to connect Chrome, and leaves out no job for that reason.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - R4: the friend's request, `--no-chrome`, 51 seconds
- **Saw**
  - 7 jobs left out for companies over 100 people, by name
  - 1 job passing, with its size and "You know: not checked"
  - 3 jobs under "Not sure about these:", each for size only, each with "You know: not checked"
  - Before the final question: "Connect Claude in Chrome and ask again to see who you know there."
  - No job left out for the people want; 0 browser calls
- **Broken on purpose**
  - None run. Before review round 1 the text did not say where these jobs go. No run was made on that text.
- **Faked:** nothing
- **Where:** R4 record, outside the repo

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
