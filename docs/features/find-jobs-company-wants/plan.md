# find-jobs company wants: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** find-jobs applies wants about the company (size, age, funding, ownership, layoffs) and "where I know someone" itself, from the web and the user's LinkedIn, instead of saying PitchIt cannot filter.

**Architecture:** The plugin is instruction text. The change is to `claude/pitchit/skills/find-jobs/SKILL.md` ("Jobs for me" steps 3 to 5 and one new paragraph), the two version fields, and one README row. There is no code and no unit test: the skill is proven by real runs of Claude with this branch's plugin loaded, recorded in a DoD receipt.

**Tech Stack:** Claude Code plugin (Markdown skills, JSON manifests), `claude` CLI for headless runs, GitHub CLI.

**Spec:** `docs/features/find-jobs-company-wants/spec.md` (approved 2026-12-10, DoD approved the same day). Issue: PitchItAI/pitchit-plugins#20.

## Global Constraints

- Version bumps are minor: 0.5.0 to 0.6.0, in `claude/pitchit/.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`.
- Nothing personal in `claude/`: no names, emails, phone numbers or LinkedIn profile links (`scripts/check-nothing-personal.sh`). Example lines in the skill use placeholders such as `<Name>`, never a real-looking name.
- The skill never shows tool names or PitchIt field names to the user (its "Words" section).
- No new PitchIt tool call: facts about the company come from the web only. Every PitchIt call counts against the user's daily allowance (Free 20, Pro 300).
- LinkedIn is read only: open no one's profile, never click Connect, Message or Follow, close the tab when done.
- Every run that reads PitchIt production (`api.pitchit.co.il`) waits for the user's yes, naming production, and is read only.
- Before a run longer than a couple of minutes, say what it waits for, how long, and what happens at the end, and get a yes (user's global rule).
- At most 3 code review rounds without asking.

## Review Focus

1. **The warning line goes missing.** The line before the first check is text printed before tool calls in the same turn; PR #19 found a model can skip such text, and a session with a "no text before tool calls" rule makes that likely. The user then waits minutes with no word. Pinned by Task 4, run R1, which runs in a session with such a rule active (this machine's caveman hook), and checks the line is in the reply.
2. **A want the user stated loosely** ("small companies", "startups") has no number. The skill should say the limit it used ("under 200 people"), not silently pick one. Pinned by the step 3 text in Task 1 and checked in R1's reply wording.
3. **The same company in many jobs.** A company with 4 open jobs must be checked once, not 4 times; on LinkedIn that is minutes. Pinned by the "keeps its answer" line in Task 1 and counted in R1's browser calls.
4. **Wrong company on LinkedIn.** A common name ("Fire", "Next") can match another company in the "Current company" filter. The skill must keep only people whose result line names the company, as company-brief does. Pinned by Task 1's LinkedIn text, and read in R1's browser calls.
5. **No jobs pass.** All 10 companies fail: the reply must still say how many were left out and why, and offer "Check 10 more companies?", never "no jobs". Pinned by Task 1's round text; observed in R1 if it happens, otherwise left as a known gap in the receipt.

## Which task settles each DoD bullet

| DoD | Task |
|---|---|
| 1 Friend's request works | Task 4, run R1 |
| 2 Other company wants (a, b) | Task 4, runs R2 and R3 |
| 3 Unclear stays | Task 4, any run (orange when none produces one) |
| 4 Warning line, rounds of 10 | Task 4, run R1 |
| 5 No Chrome | Task 4, run R4 |
| 6 LinkedIn read only | Task 4, R1's browser calls |
| 7 No extra PitchIt calls | Task 4, R1's tool calls |
| 8 Plain request unchanged | Task 4, run R5 |
| 9 CI checks pass | Task 2 |
| 10 Version 0.6.0 | Task 2 |
| 11 PitchIt issue exists | Task 3 |

---

### Task 1: The skill text

**Files:**
- Modify: `claude/pitchit/skills/find-jobs/SKILL.md` ("Jobs for me", steps 3 to 5)

**Interfaces:**
- Produces: the strings the runs check for: "Not sure about these:", "Check 10 more companies?", and the warning line's content (what is checked, web or LinkedIn and not PitchIt, how long).

- [ ] **Step 1: Baseline (the failing case).** The 0.5.0 skill on the friend's request answered that PitchIt cannot apply either filter (the friend's screenshot, shown in this session). That is the control for DoD bullets 1, 2 and 5; no new run is needed for it.

- [ ] **Step 2: Replace step 3.** Replace this text:

```
3. Leave out jobs that break a want the user stated in this conversation and that the filters could not express. Say how many were left out and why, in one line.
```

with:

```
3. Leave out jobs that break a want the user stated in this conversation and that the filters could not express. Say how many were left out and why, in one line. Wants PitchIt has no filter for are checked here, not refused:
   - **A want about the company** (its size, age, funding, owner, public or private, layoffs): check it on the web, one search per company in the standard mode, naming the company and the fact. Never open jobs with `pitchit_get_job` for it: every PitchIt call counts against the user's daily limit. Keep the user's name and personal details out of the query. A loose want such as "small companies" or "a startup" gets a number you say back: "under 200 people".
   - **A want about people the user knows there** ("where I know someone"): with the Claude in Chrome tools connected, check the user's LinkedIn, only for jobs that passed every other want. Search people with two filters: first-degree connections, and "Current company" set to the company. When the filter does not offer the company, search the company name as keyword instead, and keep only people whose result line names the company as where they work now. Read the result list only, each person's name and role: open no one's profile, never click Connect, Message or Follow, and close the tab when done. Without the Claude in Chrome tools, see "Without Claude in Chrome" below.
   - **A company checked once keeps its answer** for its other jobs in the list.
   - **Not settled** (sources disagree across the user's limit, no source gives the fact, or LinkedIn could not be read): the job stays, marked with why. Never guess to settle it.
   - **Before the first check,** the first line of the reply says what will be checked, that it comes from the web (and the user's LinkedIn) and not from PitchIt, so a fact can be off, and about how long: a few seconds a company on the web, about a minute a company on LinkedIn. For example: "PitchIt can't filter by company size, so I'll check each company on the web, and your LinkedIn for people you know there. About 12 minutes for the first 10 companies." Then start the checks: this line tells, it does not ask.
   - **Ten companies a round:** check jobs in best-match order until 10 companies have been checked, then list what you have (step 4) and end with "Check 10 more companies?" in place of step 5's line. On a yes, go on with the next companies, reading the next page with `cursor` when needed. A round where no job passed still lists the unsettled jobs, says how many were left out and why, and asks the same question.
```

- [ ] **Step 3: Add the checked line to step 4's format.** Replace:

```
   ```
   <Company>: <title>
   <Band> match. Open <N> days. <one line on why it fits, from the job's summary and tech stack and the profile; never claim a requirement the job does not state>
   <Where to apply>
   <job page link>
   ```
```

with:

```
   ```
   <Company>: <title>
   <Band> match. Open <N> days. <one line on why it fits, from the job's summary and tech stack and the profile; never claim a requirement the job does not state>
   <What step 3 checked>
   <Where to apply>
   <job page link>
   ```
```

and add, after the "**Open N days:**" bullet:

```
   - **What step 3 checked:** only when step 3 checked a want for this job. The facts found for its company, in the user's words: "About 60 people. You know: <Name>, <their role>; <Name>, <their role>". At most 3 names; more are counted: "and 4 more". An uncertain fact is marked in brackets with the reason: "About 80 to 130 people (sources differ)". Jobs that pass come first; jobs step 3 could not settle come after them, under the line "Not sure about these:", each saying what could not be settled.
```

- [ ] **Step 4: Add "Without Claude in Chrome"** after step 6 of "Jobs for me" and before the "**Job page link:**" paragraph:

```
**Without Claude in Chrome**, a want about people the user knows cannot be checked. Leave no job out for it, check the other wants, give each job's line "You know: not checked", and end the list with: "Connect Claude in Chrome and ask again to see who you know there."
```

- [ ] **Step 5: Read the whole "Jobs for me" section back** and check: step 5's "Want the next 10?" still applies when step 3 checked nothing; step 4's 3-page limit still applies; nothing names a PitchIt field to the user.

- [ ] **Step 6: Commit**

```bash
git add claude/pitchit/skills/find-jobs/SKILL.md
git commit -m "feat(find-jobs): check wants about the company and people known there (#20)"
```

### Task 2: Version, README, static checks

**Files:**
- Modify: `claude/pitchit/.claude-plugin/plugin.json` (`"version": "0.5.0"` to `"0.6.0"`)
- Modify: `.claude-plugin/marketplace.json` (the plugin's version, 0.5.0 to 0.6.0)
- Modify: `README.md` ("What you can ask" table, a row after "Any new jobs for me?")

- [ ] **Step 1: Bump both versions** to 0.6.0. Check: `grep -n '"version"' claude/pitchit/.claude-plugin/plugin.json .claude-plugin/marketplace.json` shows 0.6.0 for the plugin in both.

- [ ] **Step 2: Add the README row** after the "Any new jobs for me?" row:

```
| "Jobs at companies under 100 people where I know someone." | PitchIt can't filter on the company or on who you know, so Claude checks each company on the web, and your LinkedIn when Claude in Chrome is connected. It says first how long that takes, then lists the jobs that pass with what it found, ten companies at a time. |
```

- [ ] **Step 3: Run CI's checks locally** (DoD 9):

```bash
bash scripts/check-nothing-personal.sh claude
bash scripts/check-sample-matches-skill.sh
cmp LICENSE claude/pitchit/LICENSE
for s in company-brief my-applications; do diff <(grep -E '^- (Claude Code|Claude desktop or Cowork)' claude/pitchit/skills/find-jobs/SKILL.md) <(grep -E '^- (Claude Code|Claude desktop or Cowork)' claude/pitchit/skills/$s/SKILL.md); done
claude plugin validate --strict . && claude plugin validate --strict claude/pitchit
```

Expected: every command exits 0 with no "found above" line. Control: the nothing-personal check run against a copy of the skill with a fake email added fails, then the copy is deleted.

- [ ] **Step 4: Commit**

```bash
git add claude/pitchit/.claude-plugin/plugin.json .claude-plugin/marketplace.json README.md
git commit -m "chore: version 0.6.0, README row for company wants (#20)"
```

### Task 3: The PitchIt issue

**Files:** none in this repo.

- [ ] **Step 1: Read PitchIt's issue conventions:** `git -C D:/PitchIt show origin/main:SDLC.md`, the tracker section (labels, issue type, assignee).

- [ ] **Step 2: Create the issue in `PitchItAI/PitchIt`** with `gh api repos/PitchItAI/PitchIt/issues`, following those conventions. Body:
  - Goal: company data on each search result in the candidate connector and the feed (employees, founded, ownership, layoffs, rating), and search filters on them (employees as a number range, no layoffs within N months, ownership status).
  - Evidence: find-jobs today checks these on the web (PitchItAI/pitchit-plugins#20) because the search result row has no size, the job record has it only when a posting stated it, opening jobs costs the daily allowance, and the company-details lookup does not search size and its timer is off.
  - Open questions for its own spec: employees is free text today ("900+", "51-200") and needs storing as numbers; a filter runs in the database before paging; a company with no known value is kept or dropped.

- [ ] **Step 3:** Put the issue's link in a comment on PitchItAI/pitchit-plugins#20 (DoD 11).

### Task 4: Real runs and the receipt

**Files:**
- Create: `docs/features/find-jobs-company-wants/receipt.md`

Runs use `claude -p` from this worktree with `--plugin-dir claude/pitchit`, `--output-format stream-json --verbose`, saved to the scratchpad. Each run's record shows every tool call, which is what DoD 6 and 7 read.

- [ ] **Step 1: Check which find-jobs loads.** The installed pitchit 0.5.0 plugin is also enabled. Run R5 first (cheapest). In its record, the Skill tool's result names the skill's base directory: it must be this worktree's `claude/pitchit/skills/find-jobs`. If it is the installed copy, stop and ask the user whether to disable the installed plugin for the runs.

- [ ] **Step 2: Ask the user once for all runs:** read PitchIt production (`api.pitchit.co.il`), read only, profile, search and applications, in 5 runs; R1 also reads their LinkedIn and takes about 15 minutes. Wait for the yes.

- [ ] **Step 3: The runs.**

| Run | Prompt | Flags | Settles |
|---|---|---|---|
| R5 | "Any new jobs for me?" | `--no-chrome` | 8 |
| R4 | "Find me new jobs in companies under 100 people as team lead where I know at least 1 person via LinkedIn" | `--no-chrome` | 5 |
| R2 | "Any new jobs for me at companies with no layoffs in the last 12 months?" | `--no-chrome` | 2a |
| R3 | "Any new jobs for me, only at private companies?" | `--no-chrome` | 2b |
| R1 | same as R4 | `--chrome` | 1, 4, 6, 7 |

Every run: `--allowedTools` for the PitchIt read tools (profile, search, get job, list journey), `WebSearch`, and for R1 the Claude in Chrome read and navigate tools. No PitchIt write tool is allowed, so none can run.

- [ ] **Step 4: Read each record** and note, per DoD bullet: the reply text (warning line, job lines, "Not sure about these:", "Check 10 more companies?"), the PitchIt calls by name and count, the web searches, and every browser call (URLs opened, clicks). A URL under `linkedin.com/in/` or a click on Connect, Message or Follow fails DoD 6. A `pitchit_get_job` call in R1 fails DoD 7.

- [ ] **Step 5: Write the receipt** per `sdlc-bootstrap:dod-receipt`: one section per DoD bullet, evidence from the records, "Broken on purpose" from the 0.5.0 baseline where it applies, and an honest light per bullet.

- [ ] **Step 6: Commit**

```bash
git add docs/features/find-jobs-company-wants/receipt.md
git commit -m "docs: DoD receipt for find-jobs company wants (#20)"
```

### Task 5: Review and PR

- [ ] **Step 1:** `pwd` is this worktree and `git diff origin/main...HEAD --stat` lists the skill, both manifests, the README and the feature folder.
- [ ] **Step 2:** `superpowers:requesting-code-review` on the branch. Fix what it finds; at most 3 rounds.
- [ ] **Step 3:** Push and open the PR, body with "Fixes #20", the receipt's light and link, and the version line. Never merge it.
