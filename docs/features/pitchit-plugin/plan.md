# pitchit plugin 0.1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the `pitchit` Claude plugin 0.1: a marketplace with one plugin that bundles the PitchIt connector and three skills, `find-jobs`, `company-brief` and `my-applications`.

**Architecture:** No code runs in the plugin. It is a manifest, an MCP config pointing at PitchIt's hosted MCP, and three `SKILL.md` files that tell Claude how to use PitchIt's tools and how to talk about the results. Correctness is settled by a static check in CI and by a live run in a real Claude client against the real MCP, recorded in a receipt.

**Tech Stack:** Claude Code plugin format (`.claude-plugin/marketplace.json`, `plugin.json`, `.mcp.json`, `skills/*/SKILL.md`), `claude plugin validate --strict`, GitHub Actions, bash.

**Spec:** `docs/features/pitchit-plugin/spec.md` (DoD approved by stas-vi, 2026-12-06). Ticket: PitchItAI/claude-plugin#1.

## Global Constraints

- Plugin name `pitchit`, version `0.1.0`. Marketplace name `pitchit`.
- MCP server name `pitchit`, type `http`, URL `https://api.pitchit.co.il/mcp`.
- Skills name tools without a server prefix (`pitchit_search_jobs`, never `mcp__pitchit__pitchit_search_jobs`).
- Job page links: `https://pitchit.co.il/app/jobs/<source>/<id>`, built from `jobId` (`Partner-4` becomes `https://pitchit.co.il/app/jobs/partner/4`) until PitchIt returns `pitchitUrl` (PitchItAI/PitchIt#2213); when a result has `pitchitUrl`, use it.
- Four rules every skill keeps: every write waits for a yes, one write per yes; the user's words out, PitchIt's terms in; nothing stored outside PitchIt; nothing personal built in.
- Never shown to the user: `applicationId`, `jobId`, `via_pitchit`, `added`, `NoReply`, `HrInterview`, `TechnicalInterview`, `HomeAssignment`, `FinalInterview`, `OfferReceived`, `Last24Hours`, `LastWeek`, `BestMatch`, `matchScore`, raw ids such as `Partner-4`, tool names.
- No name, email, phone, LinkedIn profile or company list of any one person anywhere in the plugin's files.
- Live writes run on a PitchIt test account only, one yes per write.

## Review Focus

1. **A search returning more than one page.** The user expects the best matches, not only page one's order; `find-jobs` takes the first page only (limit 20) and says more exist, never silently claims "these are all".
2. **A job with no posted date and no added date in the 48-hour fallback.** Expected: left out of the fallback list, not assumed recent.
3. **"Tuesday" said on a Tuesday.** Expected: the skill asks "today or next Tuesday?" rather than picking; any weekday name is resolved against today's date and said back with the full date before the write.
4. **An ended application the user wants to move to a new status.** The tool refuses ended entries; expected: the skill proposes reopening first, as its own write with its own yes, then the status change.
5. **The connector not connected or the sign-in expired.** Expected: every skill says how to connect in the client the user is in, instead of an error dump.

Each line is pinned by a live-run case in Task 6 (cases R1 to R5).

---

## File structure

```
.claude-plugin/marketplace.json                 marketplace listing the one plugin
plugins/pitchit/.claude-plugin/plugin.json      plugin manifest, version 0.1.0
plugins/pitchit/.mcp.json                       the PitchIt connector
plugins/pitchit/skills/find-jobs/SKILL.md       Finding: get started, what's new, apply link
plugins/pitchit/skills/company-brief/SKILL.md   Judging: fixed-format company brief
plugins/pitchit/skills/my-applications/SKILL.md Tracking: where I stand, updates by speech
plugins/pitchit/README.md                       short plugin readme (validator's directory profile wants one)
README.md                                       install and connect, both clients
scripts/check-nothing-personal.sh               static check for DoD bullet 13
.github/workflows/validate.yml                  validate --strict + nothing-personal check
docs/features/pitchit-plugin/receipt.md         live-run receipt, one row per DoD bullet
```

## Which task settles each DoD bullet

| DoD bullet | Settled by |
|---|---|
| 1 install and reach data | Task 5 (README), proven in Task 6 |
| 2 what's new | Task 2, proven in Task 6 |
| 3 48-hour fallback | Task 2, proven in Task 6 |
| 4 get me started (CV / no CV) | Task 2, proven in Task 6 |
| 5 want removes jobs | Task 2, proven in Task 6 |
| 6 company brief format | Task 3, proven in Task 6 |
| 7 where do I stand | Task 4, proven in Task 6 |
| 8 declining leaves PitchIt unchanged | Task 4, proven in Task 6 |
| 9 confirmed change lands | Task 4, proven in Task 6 (Live write, test account) |
| 10 unclear request asks | Task 4, proven in Task 6 |
| 11 no internal terms | Tasks 2 to 4 (the ban list in each skill), proven in Task 6 across every reply |
| 12 apply gives link, changes nothing | Tasks 2 and 3, proven in Task 6 |
| 13 nothing personal | Task 1 (script + CI), run again in Task 7 |
| 14 README alone, both clients | Task 5, proven in Task 6 |

---

### Task 1: Plugin skeleton, connector, CI

**Files:**
- Create: `.claude-plugin/marketplace.json`, `plugins/pitchit/.claude-plugin/plugin.json`, `plugins/pitchit/.mcp.json`, `plugins/pitchit/README.md`, `scripts/check-nothing-personal.sh`, `.github/workflows/validate.yml`

**Interfaces:**
- Produces: plugin `pitchit` loadable with `claude --plugin-dir plugins/pitchit`; MCP server `pitchit`; `scripts/check-nothing-personal.sh [dir]` exits 1 on a finding.

- [ ] **Step 1: Write the static check first and prove it can fail**

`scripts/check-nothing-personal.sh`:

```bash
#!/usr/bin/env bash
# Fails when the plugin's files carry personal details: emails, phone numbers,
# LinkedIn profile links, or any word from an optional private denylist kept
# outside the repo (PERSONAL_DENYLIST=path, one word per line).
set -euo pipefail
dir="${1:-plugins}"
found=0
check() {
  if grep -rnIE "$1" "$dir"; then echo "personal detail ($2) found above" >&2; found=1; fi
}
check '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' 'email'
check '(\+972|\b05[0-9])[- ]?[0-9]{3}[- ]?[0-9]{4}' 'phone'
check 'linkedin\.com/in/' 'LinkedIn profile'
if [[ -n "${PERSONAL_DENYLIST:-}" && -f "$PERSONAL_DENYLIST" ]]; then
  if grep -rnIiwF -f "$PERSONAL_DENYLIST" "$dir"; then echo "denylisted word found above" >&2; found=1; fi
fi
exit $found
```

Run: `mkdir -p /tmp/np && echo "mail me at someone@example.com" > /tmp/np/x.md && bash scripts/check-nothing-personal.sh /tmp/np; echo "exit $?"`
Expected: the line is printed and `exit 1`. Then `rm -r /tmp/np`.

- [ ] **Step 2: Write the manifests**

`.claude-plugin/marketplace.json`:

```json
{
  "name": "pitchit",
  "owner": { "name": "PitchIt" },
  "description": "PitchIt for Claude: find what's new for you, judge whether it's worth it, and keep your applications up to date, all by talking.",
  "plugins": [
    {
      "name": "pitchit",
      "source": "./plugins/pitchit",
      "description": "Your PitchIt job search in Claude: new jobs matched to your CV, a fixed-format brief on any company, and your applications kept up to date by talking. Bundles the PitchIt connector.",
      "version": "0.1.0",
      "author": { "name": "PitchIt" },
      "category": "productivity"
    }
  ]
}
```

`plugins/pitchit/.claude-plugin/plugin.json`:

```json
{
  "name": "pitchit",
  "description": "Your PitchIt job search in Claude: new jobs matched to your CV, a fixed-format brief on any company, and your applications kept up to date by talking. Bundles the PitchIt connector.",
  "version": "0.1.0",
  "author": { "name": "PitchIt" },
  "homepage": "https://pitchit.co.il",
  "keywords": ["jobs", "job-search", "career", "applications", "pitchit"]
}
```

`plugins/pitchit/.mcp.json`:

```json
{
  "mcpServers": {
    "pitchit": { "type": "http", "url": "https://api.pitchit.co.il/mcp" }
  }
}
```

`plugins/pitchit/README.md`: three lines: what the plugin does, that it needs a PitchIt account (signing in creates one), and a pointer to the repo README for install steps.

- [ ] **Step 3: Validate**

Run: `claude plugin validate --strict . && claude plugin validate --strict plugins/pitchit`
Expected: both exit 0. A warning fails `--strict`; fix the field it names (do not drop `--strict`).

- [ ] **Step 4: CI**

`.github/workflows/validate.yml`:

```yaml
name: validate
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm install -g @anthropic-ai/claude-code
      - name: Marketplace and plugin are valid
        run: claude plugin validate --strict . && claude plugin validate --strict plugins/pitchit
      - name: Nothing personal in the plugin
        run: bash scripts/check-nothing-personal.sh plugins
```

Run locally: `bash scripts/check-nothing-personal.sh plugins; echo "exit $?"` Expected: `exit 0`.

- [ ] **Step 5: Commit**

```bash
git add .claude-plugin plugins scripts .github
git commit -m "Add the pitchit plugin skeleton, connector and CI checks"
```

---

### Task 2: `find-jobs` skill

**Files:**
- Create: `plugins/pitchit/skills/find-jobs/SKILL.md`

**Interfaces:**
- Consumes: tools `pitchit_get_my_profile`, `pitchit_search_jobs` (`postedWithin`, `sort`, `limit`, filters), `pitchit_get_job`.
- Produces: the job link rule and the "connect PitchIt" text that Tasks 3 and 4 repeat verbatim.

- [ ] **Step 1: Baseline (the failing test)**

Run in Claude Code with the connector but without the skill (`claude` in an empty folder, PitchIt connected): ask "what's new for me". Write down in the receipt draft what goes wrong against DoD bullets 2, 3, 5 and 11 (expected: raw ids or `Last24Hours` leak, no links, no why-it-fits line, no fallback). These are the failures the skill must fix.

- [ ] **Step 2: Write the skill**

`plugins/pitchit/skills/find-jobs/SKILL.md`:

````markdown
---
name: find-jobs
description: Use when a job seeker asks what jobs are new for them, wants to find or search jobs, says "get me started", "what's new for me", "anything for me today", shares their CV or says what they want in a job, or asks to apply to a job, on PitchIt.
---

# Find jobs

Finds jobs on PitchIt for the user and says why each one fits. PitchIt does the search, the scoring and the applying; this skill never ranks, scores or applies on its own.

## Before anything

Call `pitchit_get_my_profile`. If the PitchIt tools are missing or the call says the user is not signed in:
- Claude Code: "Run `/mcp`, choose pitchit, and sign in. PitchIt emails you a code; signing in also creates your account."
- Claude desktop or Cowork: "Open Settings, Connectors, find PitchIt and choose Connect. PitchIt emails you a code; signing in also creates your account."
Then stop.

## Get me started

1. **No CV on the profile** (no latest CV in the profile): say PitchIt matches jobs to your CV, and give the link to upload one: https://pitchit.co.il/app/profile. Stop there.
2. **A CV is there:** say back in two to four lines what the profile shows: titles, seniority, main skills, location, what they are looking for.
3. Ask what they want this time: deal-breakers (for example onsite, a city, company size), the kind of company, the next step they are after. The profile is the default; whatever they say in this conversation wins over it. Nothing they say is saved.

## What's new for me

1. Call `pitchit_search_jobs` with `postedWithin: Last24Hours`, `sort: BestMatch`, `limit: 20`, plus the filters that match what the user said (for example "no onsite" becomes `workArrangement: [Remote, Hybrid]`).
2. **If it returns no jobs:** say so in one line ("Nothing new in the last 24 hours"; on PitchIt's free plan new jobs show up a day late). Then call it again with `postedWithin: LastWeek` and the same filters, and keep only the jobs whose posted date (`postedAt`, else `addedAt`) is within 48 hours of now. A job with neither date is left out. Present those as "from the 24 hours before". If that is empty too, say so and offer the last week.
3. Leave out jobs that break a want the user stated in this conversation and the filters could not express. Say how many were left out and why, in one line.
4. List each job, best match first:

   ```
   <Company>: <title>
   <match band> match. <one line on why it fits, from the job and the profile>
   <job page link>
   ```

   The match band is PitchIt's band in plain words (for example "Strong match", "Good match"). Never show the number, the band's field name or the job's id.
5. If more jobs exist beyond the first page, say so and offer more.

**Job page link:** use the job's `pitchitUrl` when the result has one. Otherwise build it from the job's id: `<Source>-<id>` becomes `https://pitchit.co.il/app/jobs/<source in lower case>/<id>`, so `Partner-4` becomes `https://pitchit.co.il/app/jobs/partner/4`.

## Apply

Give the job's page link and say: applying happens on PitchIt and sends your CV only. Change nothing in PitchIt.

## Words

Speak the user's words. Never show: tool names, `jobId` or ids such as `Partner-4`, `matchScore`, `Last24Hours`, `LastWeek`, `BestMatch`, or any other field or value name from PitchIt's tools. Say "the last 24 hours", "best match first", "Strong match".
````

- [ ] **Step 3: Re-run the baseline with the skill**

Run: `claude --plugin-dir plugins/pitchit` in an empty folder, sign in the plugin's connector, ask "what's new for me", then "get me started", then "no onsite jobs", then "apply to the first one".
Expected: bullets 2, 4 (CV case), 5, 11 and 12 hold for the user's view. Bullet 3 and the no-CV case are proven in Task 6. Fix wording in the skill until they hold.

- [ ] **Step 4: Validate and commit**

```bash
claude plugin validate --strict plugins/pitchit
git add plugins/pitchit/skills/find-jobs
git commit -m "Add the find-jobs skill"
```

---

### Task 3: `company-brief` skill

**Files:**
- Create: `plugins/pitchit/skills/company-brief/SKILL.md` (from `stas-vi/claude-plugins` `plugins/hr/skills/company-brief/SKILL.md`, read only; that copy is not changed)

**Interfaces:**
- Consumes: `pitchit_get_job`; web search and page fetch; the job link rule from Task 2.

- [ ] **Step 1: Port and make generic**

Copy the `hr` skill and change only this:
- `description`: drop "who do I know there"; add "or a PitchIt job the user is looking at".
- **Remove the whole "Option: top 10 people you know" section** (spec: not in 0.1; it reads the user's LinkedIn).
- **Gather, step 1:** "The job posting. When the brief starts from a PitchIt job, call `pitchit_get_job` with its id and use that listing; otherwise read the real posting page." Keep the Ashby line.
- Keep: fixed sections in the same order, `not checked`, "Give no verdict, score or recommendation", "Keep the user's name and personal details out of every search query", all Rules.
- Add after SOURCES in the output block: `APPLY` with the job's page link (Task 2's link rule, copied verbatim) and "Applying happens on PitchIt and sends your CV only." Only when the brief started from a PitchIt job.
- Add the "Before anything" connect text from Task 2 for the PitchIt-job case only; a brief on a company not in PitchIt needs no connector.
- Add the Words section from Task 2.

- [ ] **Step 2: Check nothing personal**

Run: `bash scripts/check-nothing-personal.sh plugins; echo "exit $?"` Expected: `exit 0`. Read the file once for names, employers or preferences of any one person; there must be none.

- [ ] **Step 3: Try it**

Run: `claude --plugin-dir plugins/pitchit`, "brief me on <company of a job from Task 2's run>" then "brief me on <a company not in PitchIt>".
Expected: same section headings in the same order both times, sources listed, `not checked` where a page failed, APPLY only in the first.

- [ ] **Step 4: Validate and commit**

```bash
claude plugin validate --strict plugins/pitchit
git add plugins/pitchit/skills/company-brief
git commit -m "Move company-brief into the pitchit plugin, made generic"
```

---

### Task 4: `my-applications` skill

**Files:**
- Create: `plugins/pitchit/skills/my-applications/SKILL.md`

**Interfaces:**
- Consumes: `pitchit_list_my_journey`, `pitchit_set_journey_stage`, `pitchit_save_journey_note`, `pitchit_end_journey_application`, `pitchit_reopen_journey_application`, `pitchit_add_journey_job`; the connect text from Task 2.

- [ ] **Step 1: Baseline**

Without the skill, ask "where do I stand" and "I have an interview at <company> on Tuesday". Record what goes wrong (expected: `HrInterview`-style terms, a write with no yes or a guessed interview kind).

- [ ] **Step 2: Write the skill**

`plugins/pitchit/skills/my-applications/SKILL.md`:

````markdown
---
name: my-applications
description: Use when a job seeker asks where they stand with the jobs they applied to, "my applied jobs", "jobs I applied to", or tells news about one: an interview, a home assignment, an offer, a rejection, no reply, a note or next step, or a job they applied to elsewhere such as LinkedIn, on PitchIt.
---

# My applications

Shows where the user stands with the jobs they applied to, and keeps PitchIt up to date from what they say. PitchIt stores everything; this skill keeps nothing of its own.

## Before anything

[Task 2's "Before anything" text, verbatim, with `pitchit_list_my_journey` as the first call.]

## Where do I stand

Call `pitchit_list_my_journey` (all pages). Then, in this order:
1. **Coming up this week:** stages dated from today to 7 days ahead: company, role, what it is, the day.
2. **No reply for 14 days or more:** active jobs still at the sent stage whose applied date is 14 or more days ago. For each, suggest one follow-up (for example a short note to the recruiter).
3. **Everything active:** company, role, status in plain words, since when.
Ended jobs only when the user asks.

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

Dates: resolve weekday names against today's date and say the full date back ("Tuesday, 8 December"). If the weekday is today, ask "today or next week?". A stage may not be dated before the applied date.

## Finding the job

Match the company (and role, when given) against the list. One match: use it. Several: ask which, naming each by role and applied date. None: offer to add it as applied elsewhere.

## Never guess

- "An interview" with no kind: ask which kind (HR, technical, final, other).
- An ended job that needs a new status: propose reopening first, as its own change with its own yes, then the status.
- Ending always passes the reason the user gave; if they gave none, ask.

## Every write waits for a yes

Before each call that changes PitchIt, show in plain words what changes on which job, and wait:

```
Change on <Company>, <role>:
<status from> -> <status to>, <date>
OK?
```

One change per yes. If the user says no or changes the subject, change nothing. After a change, say what PitchIt now shows.

## Words

Never show: tool names, `applicationId`, `via_pitchit`, `added`, `NoReply`, `HrInterview`, `TechnicalInterview`, `HomeAssignment`, `FinalInterview`, `OfferReceived`, `Sent` as a code. Say "sent", "HR interview", "technical interview", "no reply", "applied through PitchIt", "applied elsewhere".
````

Replace the bracketed line with Task 2's connect text, verbatim.

- [ ] **Step 3: Re-run, reads and declines only (no writes on any account)**

Run: `claude --plugin-dir plugins/pitchit`: "where do I stand"; "I have an interview at <company>" (expect a question); "I have a tech interview at <company> on Tuesday" then answer "no" (expect no change; list before and after equal).
Expected: bullets 7, 8, 10, 11 hold.

- [ ] **Step 4: Validate and commit**

```bash
claude plugin validate --strict plugins/pitchit
git add plugins/pitchit/skills/my-applications
git commit -m "Add the my-applications skill"
```

---

### Task 5: README, install and connect

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Write the README**

Sections, in order: what it does (the promise line and the three skills, one line each); what you need (a PitchIt account; signing in creates one); **Install in Claude Code** (`/plugin marketplace add PitchItAI/claude-plugin`, `/plugin install pitchit@pitchit`, `/mcp` then pitchit, sign in with the emailed code); **Install in Claude desktop or Cowork** (add the marketplace from the repo, install pitchit, Settings, Connectors, PitchIt, Connect); try it (three sample requests: "what's new for me", "brief me on <company>", "where do I stand"); privacy (nothing is stored outside PitchIt; every change to PitchIt waits for your yes). While the repo is private, a note that installing needs access to the repo.

- [ ] **Step 2: Check the desktop steps against the client**

Open Claude desktop and follow the desktop section word for word; correct any menu name that differs. Do not finish the connector sign-in here (that is Task 6's clean-profile run).

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "README: install and connect in Claude Code and Claude desktop or Cowork"
```

---

### Task 6: Live run and receipt

**Files:**
- Create: `docs/features/pitchit-plugin/receipt.md`

**Needs from the user before it starts:** a PitchIt test account signed in through the plugin's connector (the user enters the email code; Claude never sees it). Its CV is uploaded only after the no-CV case. Every write in this task waits for the user's yes, one write per yes.

- [ ] **Step 1: Receipt skeleton**

One row per DoD bullet (1 to 14) with columns: bullet, lane, what was driven, what was observed, what was broken on purpose to prove the check can fail, what was faked, verdict (PROVEN / NO EVIDENCE / PENDING). Header line: client and version, plugin commit, date, account (the test account, named only as "test account").

- [ ] **Step 2: Run, in this order**

1. Bullet 14 and 1: clean Claude Code profile (`CLAUDE_CONFIG_DIR` set to an empty folder), follow the README word for word, then "what's new for me". Same in Claude desktop or Cowork.
2. Bullet 4, no-CV case (before any CV is on the test account). Then the user uploads a CV in PitchIt; then the CV case.
3. Bullets 2, 5, 12, then 3 (narrow the search, for example a city with few jobs, until the last 24 hours return nothing; check every listed job's date is within 48 hours).
4. Bullet 6, both cases.
5. Bullets 7, 8 (four declines, journey listed before and after each), 10.
6. Bullet 9, four writes, each with the user's yes; the journey read after each.
7. Review Focus cases R1 to R5: R1 a search with more than 20 results; R2 checked in step 3's list; R3 "on <today's weekday>"; R4 a status change on an ended test entry; R5 the connector signed out.
8. Bullet 11: read every reply from steps 1 to 7 against the Global Constraints ban list.

- [ ] **Step 3: Break on purpose**

For bullet 11, temporarily delete the Words section from `find-jobs`, re-run "what's new for me", and record that a banned term appears (the check can fail); restore the section. For bullet 8, confirm the journey listing before and after is compared field by field, not by count.

- [ ] **Step 4: Commit the receipt**

```bash
git add docs/features/pitchit-plugin/receipt.md
git commit -m "Receipt: live run of the pitchit plugin 0.1"
```

Headline count in the commit body, for example `13 proven · 1 pending`.

---

### Task 7: Review and PR

- [ ] **Step 1: Prove the review reads this branch**

Run: `pwd` (the worktree) and `git diff origin/main...HEAD --stat` (lists the plugin files). Run `bash scripts/check-nothing-personal.sh plugins` once more with a local `PERSONAL_DENYLIST` file kept outside the repo; expect exit 0.

- [ ] **Step 2: One review round**

`superpowers:requesting-code-review`, then fix what it finds. One round, as agreed for this work.

- [ ] **Step 3: Push and open the PR**

```bash
git push -u origin feat/pitchit-plugin
gh pr create -R PitchItAI/claude-plugin --title "pitchit plugin 0.1" --body-file <body.md>
```

Body: what it does, the receipt path and headline count, the assumptions list, `Fixes #1`. Do not merge.
