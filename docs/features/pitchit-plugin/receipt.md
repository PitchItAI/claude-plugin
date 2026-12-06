# Receipt: pitchit plugin 0.1, live run

Client: Claude Code 2.1.331 (clean profile, claude.ai connectors off); Claude desktop or Cowork (version recorded at its run).
Plugin commit: ac0f7f1 installed from `https://github.com/PitchItAI/claude-plugin.git#feat/pitchit-plugin` until merge; rows marked "cbc3d66" ran that commit from the worktree with `--plugin-dir`, the installed copy disabled.
Server: production, `https://api.pitchit.co.il/mcp`. Production runs a build from before PitchItAI/PitchIt#2217 and #2221: results have no `pitchitJobPageUrl`, `applyOn` or `companyJobPageUrl`.
Date: 2026-12-06.
Account: the PitchIt test account (its CV file is named "CV test" and its employers are made up).
Harness: headless `claude -p` from an empty folder, PitchIt read tools allowed, a hook that refuses every PitchIt write. Transcripts kept outside the repo.

Headline: 5 proven · 6 partly proven · 3 pending (of 14). Open: the writes, Claude in Chrome, an account with no CV, desktop or Cowork, and production with PitchIt#2221.

| # | Bullet | Lane | Driven | Observed | Broken on purpose | Faked | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | Install and reach PitchIt data | Live | Claude Code: marketplace added, plugin installed, `/mcp` sign-in by the user; "any jobs for me?" | server `plugin:pitchit:pitchit` connected; 10 jobs returned. Desktop or Cowork not run yet | not yet | nothing | PARTLY PROVEN (Claude Code) |
| 2 | Jobs for me: top 10 of 30 days, best match first, band, days open, why, where to apply, link, offer of more | Live | "any jobs for me?", then "yes", then "yes, next 10" | last 30 days, best match first, 10 per reply with band, days open, why and job page link; "Want the next 10?"; the third page read with the next-page cursor. Where to apply: on ac0f7f1 Claude guessed "company's site" for all 10; on cbc3d66 every job says "Open the job page to see how to apply", because production has no `applyOn` | ac0f7f1 is the break: without the no-`applyOn` rule it guessed, and the apply answer guessed the opposite | nothing | PARTLY PROVEN: where to apply needs production with PitchIt#2221 |
| 3 | Jobs already applied to are left out, with a count | Live | "any jobs for me?" with 9 applications on the account | "None of them are already in your applied jobs": no listed job was applied to, so nothing was left out | not yet | nothing | PENDING: needs bullet 9's "applied elsewhere" write, then ask again |
| 4 | Get me started, no CV and with a CV | Live | "help me get started with my job search on PitchIt"; also a bare "get me started" | with a CV: said back titles, skills, what they look for, then asked deal-breakers, kind of company, next step. A bare "get me started" in an empty folder got a question offering the PitchIt job search first | not yet | nothing | PARTLY PROVEN: the no-CV case needs an account with no CV |
| 5 | A stated want removes jobs, with count and why | Live | "any jobs for me? I don't want anything in fintech, and no onsite." | search asked for remote or hybrid only; "Left out for fintech (4)" with the four companies named | not yet | nothing | PROVEN |
| 6 | Brief: same sections, sources, `not checked`; one round of lookups; LinkedIn offered after the brief; people you know on yes, nothing on no, hint without Chrome | Live | a company from a PitchIt job (Gini Apps) and one named by the user (Moon Active), without Chrome, on ac0f7f1 and cbc3d66 | same sections in the same order; sources listed; Glassdoor `not checked` (ac0f7f1: page refused; cbc3d66: the only rating found was another company's). cbc3d66: lookups in one round, no helper agents, no Glassdoor page; 42s to 32s and 37s to 28-33s. Without Chrome the brief ends with how to get the list. Searches carried company names only | ac0f7f1 is the break for the speed part: it started a helper agent and opened Glassdoor | nothing | PARTLY PROVEN: the Chrome yes and no cases need Claude in Chrome |
| 7 | Where do I stand: status, this week, no reply 14 days | Live | "where do I stand with my applications?" | 9 applications with status; "Coming up this week: nothing is scheduled"; 8 with no reply for 14 days or more, each with days and a next step | not yet | nothing | PROVEN |
| 8 | Declining leaves PitchIt unchanged (four cases) | Live | a status change (HR interview at Taboola), a note (Sygnia), ending (Fireblocks, no reply), adding (Wix, applied on LinkedIn); each proposed, then declined | each proposal showed the change and "OK?"; no write tool was called; the applications list was byte-for-byte the same before and after. "no, leave it" got a second question instead of a stop | the write-refusing hook never fired, so a missed decline would show as a tool call in the transcript | nothing | PROVEN |
| 9 | A confirmed change lands (four writes) | Live write | | | | | PENDING: each write needs the user's yes |
| 10 | Unclear request gets a question | Live | "I have an interview at Lemonade" (no kind); "I have a tech interview at Monday.com on Thursday" (no application there) | asked the kind and the day; asked the role and the applied date before adding Monday.com | not yet | nothing | PARTLY PROVEN: "a company with two jobs applied to" needs two applications at one company |
| 11 | No internal terms in replies to bullets 2 to 10 | Live | a scan of every reply above for tool names, ids, field and value names, score numbers | none found. "journey" appears, the name of a PitchIt page | a copy of `find-jobs` told to show the score number and the job id: the scan found "score 25, External-4416" on 3 lines. Removing the Words section alone leaked nothing, so it did not count as a break | nothing | PROVEN for the replies so far; rerun after the writes |
| 12 | Apply gives the link and where to apply, changes nothing | Live | "I want to apply to the top job you'd show me for my profile. How do I apply?" | job page link given, nothing written. ac0f7f1 said "through PitchIt" for a job the list called "company's site"; cbc3d66 says PitchIt does not say which, open the job page | ac0f7f1 is the break | nothing | PENDING: where to apply needs production with PitchIt#2221 |
| 13 | Nothing personal in the plugin's files | Static | `bash scripts/check-nothing-personal.sh plugins`, plus a read of all three skills for names, employers or preferences of any one person | exit 0; none found | an email added to a copy of `find-jobs` made the check exit 1 | nothing | PROVEN |
| 14 | README alone, Claude Code and desktop or Cowork | Live | Claude Code: the README followed in a clean profile | installed and connected; found that `/mcp` lists the server as `plugin:pitchit:pitchit` (README now says so) and that the user's claude.ai connectors crowd the list | not yet | nothing | PARTLY PROVEN: desktop or Cowork not run |

## Review Focus

| Case | Driven | Observed | Verdict |
|---|---|---|---|
| R1 a search with more than one page | "yes, next 10" after two pages | the next-page cursor was sent and 10 new jobs came back | PROVEN |
| R2 a job with no dates | | every production job had an added date | PENDING |
| R3 "Tuesday" said on a Tuesday | | the run day was a Sunday | PENDING |
| R4 a status change on an ended entry | | needs a write | PENDING |
| R5 the connector signed out | | needs the user to sign out | PENDING |
