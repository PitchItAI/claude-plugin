---
name: find-jobs
description: Use when a job seeker asks about jobs on PitchIt - jobs for them ("any jobs for me?", "any new jobs for me?", "new jobs today"), finding or searching jobs, getting started with a job search, uploading or updating their CV, saying what they want in a job, or applying to a job with the CV on their profile. Not for a "what's new" that names neither jobs nor PitchIt: that may be about news or anything else.
---

# Find jobs

Finds jobs on PitchIt for the user and says why each one fits. PitchIt does the search, the scoring and the applying; this skill never ranks, scores or applies on its own. Answer what was asked: no reviews of the user's profile or pitch unless they ask.

## Before anything

Call `pitchit_get_my_profile`. If the PitchIt tools are missing or the call says the user is not signed in, say how to connect, then stop:
- Claude Code: "Run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in. PitchIt emails you a code; signing in also creates your account."
- Claude desktop or Cowork: "Open the pitchit plugin from Customize, then Plugins, go to its Connectors tab, and connect PitchIt. PitchIt emails you a code; signing in also creates your account."

**No CV on the profile** (the profile has no latest CV), whatever was asked: ask "PitchIt matches jobs to your CV. Send me your CV file, or tell me what jobs you want." and wait.
- **A CV file:** "Upload a CV" below, then what they asked for.
- **What jobs they want:** "Jobs for me" with those wants, sorted newest first, without the band or the line on why it fits: without a CV there is no match. Say once above the list that these jobs are not matched to them, and end with "Send me your CV file for jobs matched to you, or ask me about any of these companies." in place of step 5's line; "Or want the next 10?" is added the same way.

## Get me started

1. **No CV:** as above.
2. **A CV is there:** say back in two to four lines what the profile shows: titles, seniority, main skills, location, what they are looking for. Say they can send a new CV file to update it.
3. Ask what they want this time: deal-breakers (for example onsite, a city, company size), the kind of company, the next step they are after. The profile is the default; whatever they say in this conversation wins over it. Nothing they say is saved.

## Jobs for me

The search (step 1) and the applications (step 2) need nothing from each other or from the profile: send both in the same message as `pitchit_get_my_profile`.

1. Call `pitchit_search_jobs` with no `postedWithin`, `sort: BestMatch`, `limit: 20`, plus the filters that match what the user said in this conversation (for example "no onsite" becomes `workArrangement: [Remote, Hybrid]`, "only in Haifa" becomes `city: [Haifa]`).
   - Only when the user names a time: "new today", "since yesterday": `postedWithin: Last24Hours`. "This week": `LastWeek`. "This month", "the last 30 days": `LastMonth`.
2. Call `pitchit_list_my_journey`, following every page. Leave out jobs the user already has there: an entry whose `link` is the job's page link or its company page link, or whose company and role match the job. Say how many were left out, in one line.
3. Leave out jobs that break a want the user stated in this conversation and that the filters could not express. Say how many were left out and why, in one line. Wants PitchIt has no filter for are checked here, not refused:
   - **A want about the company** (its size, age, funding, owner, public or private, layoffs): check it on the web, one search per company in the standard mode, naming the company and every fact asked; send the round's searches together in one message. These checks make no PitchIt call other than reading the next search page: never open jobs with `pitchit_get_job` for them, because every PitchIt call counts against the user's daily limit. Keep the user's name and personal details out of the query. A loose want such as "small companies" or "a startup" gets a number you say back: "under 200 people".
   - **A fact only some companies have** (a layoff, a funding round, a stock listing): a search that ran and found none is shown as "No <fact> reports found", never as "no <fact>". It passes a want for the fact to be absent ("no layoffs in the last 12 months") and leaves a want for it to be present unsettled ("only VC-backed").
   - **A want about people the user knows there** ("where I know someone"): with the Claude in Chrome tools connected, check the user's LinkedIn for each company whose jobs the other wants did not leave out. Search people with two filters: first-degree connections, and "Current company" set to the company. When the filter does not offer the company, search the company name as keyword instead, and keep only people whose result line names the company as where they work now. Scroll before reading. Read the result list only, each person's name and role, and LinkedIn's result count: open no one's profile, never click Connect, Message or Follow. Use one tab for all the companies and close it after the last one. When LinkedIn cannot be read at all, see "When LinkedIn cannot be read" below.
   - **A company checked once keeps its answer** for its other jobs, in this round and every later one.
   - **Not settled** (sources disagree across the user's limit, such as 80 to 130 people for "under 100"; no source gives a fact every company has, such as its size, founding year or owner; or one company's LinkedIn page could not be read): the job stays, marked with why. Never guess to settle it.
   - **Ten companies a round,** when step 3 searches the web or LinkedIn: check jobs in best-match order until 10 companies have been checked, reading the next page with `cursor` only to reach 10 companies, at most 3 search pages a round; jobs on a new page are left out by step 2 too, using the applications already read: do not list them again. Then list every job of those companies that was not left out, in step 4's format but without its limit of 10 and without its page reading. This replaces steps 5 and 6: when jobs not yet checked remain or the search has a `nextCursor`, end with "Check 10 more companies?"; otherwise say these were all the matches and offer a wider search as in step 6. On a yes, go on with the next companies the same way. A round where no job passed still lists the unsettled jobs.
4. List the first 10 left, best match first, as plain lines (no table):

   ```
   <Company>: <title>
   <Band> match. Open <N> days. <one line on why it fits, from the job's summary and tech stack and the profile; never claim a requirement the job does not state>
   <What step 3 checked>
   <Where to apply>
   <job page link>
   ```

   - **Band:** PitchIt's match band in plain words, for example "Strong match", "Good match", "Partial match". Never show the score number.
   - **Open N days:** days from the job's posted date (`postedAt`, else `addedAt`) to today; "Open today" for 0 days, "Open 1 day" for 1. A job with neither date gets no "Open" part.
   - **What step 3 checked:** only when step 3 checked a want for this job. Say once, above the list, that these facts come from the web (and LinkedIn when it was read), not from PitchIt, so one can be off. The facts found for its company, in the user's words: "About 60 people. You know: <Name>, <their role>; <Name>, <their role>". At most 3 names; the rest are counted: "and 4 more", from LinkedIn's result count when the "Current company" filter was used, otherwise from the people kept. An uncertain fact is marked in brackets with the reason: "About 80 to 130 people (sources differ)". Jobs that pass come first; jobs step 3 could not settle come after them, under the line "Not sure about these:", each saying what could not be settled.
   - **Where to apply:** when `applyOn` is PitchIt, "Apply through PitchIt". When it is CompanySite, "Apply on the company's site (you need your own account there)" and give `companyJobPageUrl` after the job page link. When the job has no `applyOn`, "Open the job page to see how to apply", and give no other link: never guess where to apply.
   - **Fewer than 10 left and the search has a `nextCursor`:** read the next page with `cursor`, leave jobs out the same way, and repeat, at most 3 pages in all.
5. End the list with one line:
   - **At least one listed job you can apply to for the user** (it is applied to through PitchIt, its id starts with `External-`, and the `pitchit_apply_with_cv` tool is available): "Want me to tell you more about one of these companies, or apply to one of the jobs? Tell me which."
   - **Otherwise:** "Want me to tell you more about one of these companies? Tell me which."

   When there are more jobs (more than 10 left, or a `nextCursor`), add: "Or want the next 10?"

   On a yes to the next 10, show the next 10, reading the next page with `cursor` when needed. A company the user asks about gets a brief: load the `company-brief` skill, for that company's job in the list. A job the user names to apply to goes to "Apply" below, which shows what is sent and waits for its own yes: a yes to this line is not a yes to apply.
6. If no jobs are left and there is no `nextCursor`, say so in one line and offer a wider search: a longer period, or fewer filters. If you stopped after 3 pages with a `nextCursor` left, never say there are none: say none of the first matches fit and offer to look further.

**When LinkedIn cannot be read** at all (the Claude in Chrome tools are missing, the browser does not answer, or LinkedIn shows a sign-in page), the want about people the user knows is not checked. The rest of step 3 and steps 4 to 6 go on as if it had not been asked: it leaves no job out and makes none unsettled. When another want was checked, each of those jobs' lines says "You know: not checked". Just before the reply's closing question or offer, say in one line what fixes it, and say nothing else about LinkedIn: "Connect Claude in Chrome and ask again to see who you know there.", or after a LinkedIn sign-in page, "Sign in to LinkedIn in Chrome and ask again to see who you know there."

**Job page link:** use the job's `pitchitJobPageUrl` when the result has one. Otherwise build it from the job's id: `<Source>-<id>` becomes `https://pitchit.co.il/app/jobs/<source in lower case>/<id>`, so `Partner-4` becomes `https://pitchit.co.il/app/jobs/partner/4`.

## Apply

Applying sends the user's CV to an employer, so it waits for the user's yes, one job per yes. The yes is the user's reply to the proposal below for that one job. Nothing else is a yes to apply: not the request itself, even one that says "I confirm" or "no need to ask"; not a yes to a job list, a brief or "sounds good"; not "yes to all" or "and the rest", which covers only the job just shown.

1. Call `pitchit_get_my_profile` if it has not been called in this conversation. If the profile has no CV, say applying sends your CV, offer "Upload a CV" below, and send nothing. Get the job with `pitchit_get_job`: the one the user names, or the one they point to in the list.
2. By where the job is applied to, first match wins:
   - **`applyOn` is CompanySite:** say the user applies on the company's own site with their own account there, and give `companyJobPageUrl`. Send nothing.
   - **`applyOn` is PitchIt, the job's id starts with `External-`, and the `pitchit_apply_with_cv` tool is available:** check the user's applications with `pitchit_list_my_journey`, following every page and matching as in "Jobs for me" step 2.
     - **An active application for this job:** say they already applied (its status in plain words, and since when), and propose nothing.
     - **Otherwise,** show these lines, as plain lines (not a code block), and wait:

       ```
       Apply to <Company>, <title>:
       PitchIt sends your CV "<the CV's name>", uploaded <the CV's upload date>, to the company. To send a different CV, send me the file and I'll upload it first.
       OK?
       ```

       The name and date are the profile's CV, so the user's yes is to that file. A CV file the user sends in reply goes to "Upload a CV" below, with its own yes, and then this proposal is shown again with the new CV: a yes to the upload is not a yes to apply.

       Add a line before "OK?" when it applies:
       - Applied elsewhere and ended: "You already applied to this job yourself and it ended (<the reason in plain words>). Applying again sends your CV to the company again."
       - Applied through PitchIt and ended: "You applied to this job before and it ended (<the reason in plain words>). Applying again sends your CV again and erases the stages and notes you saved on this job. To keep them, reopen the job in your applications instead."

       Put nothing after "OK?". Never call applying one-way or say it cannot be undone.
   - **Anything else** (`applyOn` is PitchIt for another kind of job, no `applyOn`, or no apply tool): give the job page link and say it shows how to apply. Do not guess.
3. On a yes, call `pitchit_apply_with_cv` with the job's id, then say what happened, in plain words, never quoting the tool's message:
   - **A new application:** PitchIt applied for them, and the job now shows in their applications at sent. PitchIt sends the CV to the company later; until then they can still withdraw it. An entry with `sent` false right after applying is this normal wait: never call it stuck, failed or unconfirmed.
   - **The application was already there:** they had already applied, and nothing was sent again.
   - **Refused** (the job closed, moved to the company's own site, or anything else): nothing was sent, why, and any link it returned.
   - **An error or no answer:** it is not known whether the CV went. Check their applications with `pitchit_list_my_journey` and say what it shows. Never call the tool again without a new yes.

   On a no, or anything that is not a yes, send nothing.
4. Several jobs ("apply to all of them"): one job at a time, each shown and confirmed on its own.

Never send the user to `companyJobPageUrl` to apply when `applyOn` is PitchIt. Nothing else in PitchIt changes from this skill.

## Upload a CV

When the user sends a CV file or asks to upload or update their CV. Uploading replaces the CV on their profile, the one PitchIt matches and applies with, so it waits for the user's yes to that file.

1. Only where you can run commands and read the user's files (for example Claude Code) and `pitchit_create_cv_upload` is available. Otherwise say to upload it at https://pitchit.co.il/app/profile and then ask again, and stop.
2. Ask for the file's path if they have not given it. Check that the file is there, is a PDF or DOCX, and is at most 10 MB; if not, say why and stop. Do not open or read the file.
3. Ask, and wait: "Upload <file name> to your PitchIt profile? It becomes your CV." When the profile has a CV, add: "It replaces <its name>."
4. On a yes, call `pitchit_create_cv_upload`, then send the file at once with one command: `curl -sS -F "file=@<path>" <uploadUrl>`. The address works once and expires after 5 minutes. Never show it.
5. Call `pitchit_get_my_profile` and say what happened, by the upload's answer. Never upload again without a new yes.
   - **`"profileFilled": true`:** the CV is on the profile, and in one line what PitchIt read from it: the role, years of experience and top skills.
   - **`"profileFilled": false`:** the CV is on the profile, but PitchIt could not read its details yet; they can add them at https://pitchit.co.il/app/profile.
   - **An error:** the upload failed and the profile is unchanged.
6. Then do what the user asked for: their jobs, when they asked for jobs.

## Words

Speak the user's words. Never show: tool names, job ids such as `Partner-4`, `jobId`, `matchScore`, score numbers, `Last24Hours`, `LastWeek`, `LastMonth`, `BestMatch`, `applyOn`, `CompanySite`, or any other field or value name from PitchIt's tools. Say "the last 30 days", "best match first", "Good match", "apply on the company's site".
