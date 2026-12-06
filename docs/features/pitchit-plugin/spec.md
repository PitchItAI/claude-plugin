# PitchIt plugin for Claude, 0.1

A Claude plugin that runs a job search with the user, by talking, on top of their PitchIt account. It ships to every PitchIt job seeker, so nothing personal is built in.

**Promise:** find what's new for you, judge whether it's worth it, and keep your applications up to date, all by talking.

## Who it is for and where it runs

- Any PitchIt job seeker, new or existing.
- Claude Code, Claude desktop and Cowork. The plugin bundles the PitchIt connector, so installing the plugin is enough; the user connects and signs in once.
- Signing in and signing up are the same step: the connector opens PitchIt's login page, the user enters an email, types the code PitchIt emails, and is in. Claude never sees the code.

## How it was designed

The flow comes from an event-storming pass over a job seeker's search (events, hot spots, commands), then a glossary, bounded contexts and a context map. The parts that matter for building:

### Contexts and skills

| Context | What the user does | Skill | Kind |
|---|---|---|---|
| Finding | get started, see what's new | `find-jobs` | core |
| Judging | decide whether a company is worth it | `company-brief` | core |
| Applying | apply to a job | inside `find-jobs` (and `company-brief`, which hands over to it): PitchIt sends the CV on the user's yes | supporting |
| Tracking | see where they stand, update a job's status | `my-applications` | core |

The word "job" is what separates Finding from Tracking: in Finding a job is a listing (`jobId`, with a match score); in Tracking it is something the user applied to (`applicationId`, with a status). A job applied to outside PitchIt has no `jobId` at all.

**Core** is where the quality effort goes. Search, scoring, applying and storage are PitchIt's; the plugin never rebuilds them.

### Context map

- PitchIt is upstream of Finding, Applying and Tracking. The plugin uses PitchIt's MCP as it is; gaps become PitchIt tickets (below), not workarounds.
- Web search and page fetching are upstream of Judging. So is the user's own LinkedIn, read through Claude in Chrome when it is connected; the brief does not depend on it.
- The user's calendar or email connectors, when they have them, are optional sources for Tracking. Nothing depends on them.
- Each skill is the translation layer: it speaks the user's words to the user and PitchIt's terms to the tools. PitchIt's internal terms never reach the user.

### Skills and the tools they call

Skills name tools without the server prefix, because the prefix differs between the plugin's bundled connector and a claude.ai connector.

| Skill | Calls (all exist today) | Waits on PitchIt |
|---|---|---|
| `find-jobs` | `pitchit_get_my_profile`, `pitchit_search_jobs`, `pitchit_list_my_journey` (to leave out applied jobs), `pitchit_get_job` | [#2213](https://github.com/PitchItAI/PitchIt/issues/2213) job page link, [#2214](https://github.com/PitchItAI/PitchIt/issues/2214) save for later, [#2216](https://github.com/PitchItAI/PitchIt/issues/2216) CV upload |
| `company-brief` | `pitchit_get_job`; web search and page fetch; Claude in Chrome when connected | none |
| `my-applications` | `pitchit_list_my_journey`, `pitchit_set_journey_stage`, `pitchit_save_journey_note`, `pitchit_end_journey_application`, `pitchit_reopen_journey_application`, `pitchit_add_journey_job` | none |
| apply (in `find-jobs`, `company-brief`) | `pitchit_get_my_profile`, `pitchit_get_job`, `pitchit_list_my_journey`, `pitchit_apply_with_cv` | [#2215](https://github.com/PitchItAI/PitchIt/issues/2215) apply with CV only (merged in PitchItAI/PitchIt#2218; not on production until a release) |

Until #2213 ships, `find-jobs` builds the job page link from `jobId` and the candidate app's route `/jobs/<source>/<id>` under `https://pitchit.co.il/app` (for example `Partner-4` becomes `https://pitchit.co.il/app/jobs/partner/4`). `app.pitchit.co.il` is the recruiter site, so it is not used. #2213 shipped the field as `pitchitJobPageUrl` (PitchItAI/PitchIt#2217, merged 2026-12-06); the skills use it when a result has it and keep building the link from `jobId` otherwise.

### Glossary

| User says | Means | In PitchIt |
|---|---|---|
| connect, sign up | sign in or create an account | connector sign-in: email, then a code |
| my profile | CV and "what I'm looking for" | `pitchit_get_my_profile` |
| what I want | wants stated in this conversation | not stored; asked every time, profile as the default |
| job | one listing | `jobId` |
| jobs for me | open jobs posted in the last 30 days | `postedWithin: LastMonth`, sorted best match; "new today" narrows to `Last24Hours` |
| fit, match | how well a job fits the CV | `matchScore.score`; Strong 70 and up, Good 45 and up |
| apply | send my CV, nothing else | `pitchit_apply_with_cv` for a job PitchIt applies to; the job lands at stage `Sent` |
| applied elsewhere | applied outside PitchIt | `pitchit_add_journey_job` |
| my applied jobs, jobs I applied to | everything applied to | `pitchit_list_my_journey`; "My Journey" only as the app screen's name |
| status | where a job I applied to stands | stage: `Sent`, `HrInterview`, `TechnicalInterview`, `HomeAssignment`, `FinalInterview`, `OfferReceived`, `Other` |
| interview at X on Tuesday | that job's status, with a date | `pitchit_set_journey_stage` with next Tuesday's date |
| next step, follow-up | something to do | `pitchit_save_journey_note` |
| done with it | it's over | `pitchit_end_journey_application` with the reason always passed: `Offer`, `Rejected`, `NoReply`, `Withdrew` |
| back on | it's active again | `pitchit_reopen_journey_application` |

## What each skill does

### `find-jobs`

- **Get me started.** If PitchIt is not connected, say how to connect in the client the user is in. If the profile has no CV, give the link to upload it in PitchIt (the CV upload tool is #2216). Otherwise say back what the profile shows (titles, seniority, skills, location, what they're looking for) and ask what they want: deal-breakers, kind of company, next step. The user may share a CV, talk, or both.
- **Jobs for me.** Open jobs posted in the last 30 days, best match first, top 10, with an offer of the next 10. Each job: company, title, match band, how many days it has been open (from `postedAt`, else `addedAt`), one line on why it fits, where to apply (through PitchIt, or on the company's own site when `applyOn` says so), and the PitchIt link. Jobs the user already has in their applications are left out, and so are jobs that break a stated want; the user is told how many and why. "New today" narrows to the last 24 hours, "this week" to 7 days, "everything" drops the date limit.
- **Apply.** When PitchIt applies for the job (`applyOn` PitchIt, an External job), proposes applying with the user's current CV, naming the job and the CV and saying only the CV is sent, and calls `pitchit_apply_with_cv` only on the user's yes, one job per yes. A job the user applied to before and that has ended is applied to again only after saying its PitchIt history for that job is replaced. A job applied to on the company's own site gets that link; a Partner job, or a job with no `applyOn`, gets the job page link. No CV: the upload link, and no apply. Without the apply tool (a PitchIt server from before #2218), the job page link.

### `company-brief`

Moved from the `hr` plugin in `stas-vi/claude-plugins` and made generic: no names, contacts or preferences of any one person. Same fixed sections in the same order every time, so briefs compare. Sources are cited; a page that cannot be opened says `not checked`, never a guess. It gives no verdict, score or recommendation: the brief informs and the user decides. Personal details never go into a search query. When the brief started from a PitchIt job, it ends with where to apply, which asks nothing; the LinkedIn offer is its only question.

The brief comes first, gathered in one round of lookups at the same time: PitchIt's copy of the job, and four web searches (funding, size and offices, the last 12 months of news, the Glassdoor rating). Glassdoor's own pages refuse automated reads, so the rating comes from search results or is `not checked`. When Claude in Chrome is connected, the brief ends with a one-line offer to look on the user's LinkedIn; on a yes, a second reply lists up to ten people the user knows at the company, read only from the user's own LinkedIn: direct connections first, then former colleagues who know someone key there. When it is not connected, the brief ends by saying how to get that list; when the user says no, nothing more happens. Asking "who do I know there" counts as the yes, and then the list comes inside the brief. It never clicks Connect, Message or Follow.

### `my-applications`

- **Where do I stand.** Jobs applied to, with status; what is coming up this week; what has had no reply for 14 days or more, with a suggested follow-up.
- **Updates from plain speech.** Status changes, notes, ending, reopening, and adding a job applied to elsewhere.
- **Finding the job.** One match is used. Several matches: ask which. No match: offer to add it as applied elsewhere.
- **Never guess.** "Interview" with no kind: ask which kind. A time of day or an interviewer goes in a note.

## Rules every skill keeps

1. **Every write waits for a yes.** Before any call that changes PitchIt, show what changes on which job, in plain words, and wait. One write per yes; no silent batches.
2. **The user's words out, PitchIt's terms in.** No `applicationId`, `NoReply`, `HrInterview`, `via_pitchit` or similar in what the user reads.
3. **Nothing stored outside PitchIt.** Wants are asked each conversation; the plugin keeps no files or memory of its own.
4. **Nothing personal built in.** No name, email, company list or preference of any one user in the plugin's files.

## Repo layout

```
.claude-plugin/marketplace.json
plugins/pitchit/.claude-plugin/plugin.json      version 0.1.0
plugins/pitchit/.mcp.json                        pitchit -> https://api.pitchit.co.il/mcp (http)
plugins/pitchit/skills/find-jobs/SKILL.md
plugins/pitchit/skills/company-brief/SKILL.md
plugins/pitchit/skills/my-applications/SKILL.md
README.md                                        install and connect, Claude Code and desktop/Cowork
.github/workflows/validate.yml                   claude plugin validate --strict
```

## Not in 0.1

- CV upload from inside Claude: the plugin links to the profile page; PitchIt's one-time upload link (#2216) is not used yet.
- Save for later: #2214.
- "Not for me": the plugin has no step for it; within a conversation Claude leaves the job out on its own. Hiding similar jobs across searches may come later.
- CV check against a job, interview prep.
- An eval suite (`claude plugin eval`).
- Making the repo public, a license, a claude.ai skills zip, retiring the `hr` plugin's copy, deleting `~/.claude/skills/company-brief`. Each waits for a separate yes.

## Testing

- **CI:** `claude plugin validate --strict` on every push and pull request.
- **Live run:** a real Claude client, the real PitchIt connector, the requests in the DoD below, one by one. Reads are free to run. A write runs only with a yes for that write.
- **Test account:** the live run uses a PitchIt test account, never a real user's account, because applications can be ended but not deleted. It runs DoD bullet 4's no-CV case first, before any CV is uploaded, so one account covers both cases.

## Definition of Done

Lanes used in this repo: **Live** (a real Claude client against the real PitchIt MCP, read only), **Live write** (the same, with a yes for each write), **Static** (a check of the files; nothing runs).

1. **A user installs the plugin and reaches their PitchIt data.** Lane: Live. Cases:
   - Claude Code: add the marketplace, install the plugin, connect PitchIt; "any new jobs for me?" returns jobs.
   - Claude desktop or Cowork: add the plugin, connect PitchIt under its Connectors; "any new jobs for me?" returns jobs.
2. **"Any jobs for me?" lists the 10 best-matching open jobs from the last 30 days, best match first,** each with company, title, match band, days open, a why-it-fits line, where to apply, and a link that opens that job's page in PitchIt, and offers the next 10 when there are more. Lane: Live.
3. **Jobs the user already applied to are left out of the list,** and the user is told how many. Lane: Live. Case: a job from the list added as applied (bullet 9), then "any jobs for me?" again.
4. **"Get me started" meets the user where they are.** Lane: Live. Cases:
   - profile with a CV: says back what the profile shows and asks what they want;
   - profile with no CV: gives the PitchIt link to upload one.
5. **A want stated in the conversation removes jobs that break it,** and the user is told how many were left out and why. Lane: Live. Case: "no onsite jobs".
6. **A company brief has the same sections in the same order every time, cites its sources, and marks lookups that failed as `not checked`, and gathers in one round: its lookups sent together, no helper agents, no Glassdoor page opened.** Lane: Live. Cases: a company from a PitchIt job; a company named by the user that is not in PitchIt; with Claude in Chrome connected, the brief comes first and ends with an offer to read LinkedIn: on a yes a second reply lists people the user knows there and clicks nothing that writes, on a no nothing more happens; without Chrome, the brief ends by saying how to get that list.
7. **"Where do I stand" shows the jobs applied to with their status, what is coming up this week, and which have had no reply for 14 days or more.** Lane: Live.
8. **Declining a proposed change leaves PitchIt unchanged.** Lane: Live (nothing is written). Cases, each proposed and declined, the journey read before and after: a status change, a note, ending an application, adding a job applied to elsewhere.
9. **A confirmed change lands as the user said it.** Lane: Live write. Cases:
    - "I have a tech interview at X on Tuesday": status Technical interview, dated next Tuesday;
    - "X rejected me": ended with the reason Rejected, not No reply;
    - "I applied to Y on LinkedIn": Y appears among the jobs applied to;
    - "Add a note: send references by Thursday": the note is on that job.
10. **When the request is unclear, the plugin asks instead of guessing.** Lane: Live (nothing is written). Cases: "an interview" with no kind; a company with two jobs applied to; a company with none.
11. **The user never reads PitchIt's internal terms.** Lane: Live, checked across every reply in bullets 2 to 10.
12. **Asking to apply to a job PitchIt applies to proposes sending the user's CV, names the job and the CV, and sends it only on a yes, one job per yes; a decline sends nothing; a job applied to on the company's own site gets that link and nothing is sent.** Lane: Live (staging until production has PitchItAI/PitchIt#2218 and #2221).
13. **The plugin's files carry nothing personal: no name, email, phone, or company list of any one person.** Lane: Static.
14. **A new user can install and connect from the README alone, in Claude Code and in Claude desktop or Cowork.** Lane: Live, following the README word for word in a clean profile.

Done when: merged
Size: large
Risk: reversible

DoD approved by stas-vi, 2026-12-06
DoD bullet 6 amended at stas-vi's request, 2026-12-06: people you know there, with and without Claude in Chrome.
DoD bullets 1 and 2 amended at stas-vi's request, 2026-12-06: the asking phrase is "any new jobs for me?", because "what's new for me" can mean news or anything else.
DoD bullets 2, 3, 6 and 12 amended at stas-vi's request, 2026-12-06: jobs default to the last 30 days, top 10 with days open and an offer of more; applied jobs are left out (replacing the 48-hour fallback); LinkedIn is read only after the user says yes; where to apply follows `applyOn` (PitchItAI/PitchIt#2221).
DoD bullet 12 amended at stas-vi's request, 2026-12-06: the plugin applies with the user's CV through PitchIt on the user's yes, one job per yes, instead of giving a link only.
DoD bullet 6 amended at stas-vi's request, 2026-12-06: the brief is made faster. It comes first and offers LinkedIn at its end instead of asking before it, gathers in one round with no helper agents, and takes the Glassdoor rating from search results instead of opening Glassdoor's pages (which refused both live runs).
