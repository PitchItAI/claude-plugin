---
name: find-jobs
description: Use when a job seeker asks about jobs on PitchIt - jobs for them ("any jobs for me?", "any new jobs for me?", "new jobs today"), finding or searching jobs, getting started with a job search, sharing their CV or what they want in a job, or applying to a job. Not for a "what's new" that names neither jobs nor PitchIt: that may be about news or anything else.
---

# Find jobs

Finds jobs on PitchIt for the user and says why each one fits. PitchIt does the search, the scoring and the applying; this skill never ranks, scores or applies on its own. Answer what was asked: no reviews of the user's profile or pitch unless they ask.

## Before anything

Call `pitchit_get_my_profile`. If the PitchIt tools are missing or the call says the user is not signed in, say how to connect, then stop:
- Claude Code: "Run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in. PitchIt emails you a code; signing in also creates your account."
- Claude desktop or Cowork: "Open the pitchit plugin from Customize, then Plugins, go to its Connectors tab, and connect PitchIt. PitchIt emails you a code; signing in also creates your account."

**No CV on the profile** (the profile has no latest CV), whatever was asked: say PitchIt matches jobs to your CV, and give the link to upload one: https://pitchit.co.il/app/profile. Stop there. If the user then asks for jobs anyway, search, and leave out the band and the line on why it fits: without a CV there is no match.

## Get me started

1. **No CV:** as above.
2. **A CV is there:** say back in two to four lines what the profile shows: titles, seniority, main skills, location, what they are looking for.
3. Ask what they want this time: deal-breakers (for example onsite, a city, company size), the kind of company, the next step they are after. The profile is the default; whatever they say in this conversation wins over it. Nothing they say is saved.

## Jobs for me

The search (step 1) and the applications (step 2) need nothing from each other or from the profile: send both in the same message as `pitchit_get_my_profile`. When the request has a want step 3 will check on the web or LinkedIn, that first message starts with step 3's warning line, written as text before the three calls.

1. Call `pitchit_search_jobs` with `postedWithin: LastMonth`, `sort: BestMatch`, `limit: 20`, plus the filters that match what the user said in this conversation (for example "no onsite" becomes `workArrangement: [Remote, Hybrid]`, "only in Haifa" becomes `city: [Haifa]`).
   - "New today", "since yesterday": `postedWithin: Last24Hours`. "This week": `LastWeek`. "Everything", "any date": no `postedWithin`.
2. Call `pitchit_list_my_journey`, following every page. Leave out jobs the user already has there: an entry whose `link` is the job's page link or its company page link, or whose company and role match the job. Say how many were left out, in one line.
3. Leave out jobs that break a want the user stated in this conversation and that the filters could not express. Say how many were left out and why, in one line. Wants PitchIt has no filter for are checked here, not refused:
   - **Say it before you check.** When step 3 will search the web or LinkedIn, the reply's first message, the one with the profile, search and applications calls, starts with one line of text for the user, before any call: the request already shows the want, so the user hears it before anything runs. The line says what will be checked, that it comes from the web (and from the user's LinkedIn, only when LinkedIn will be read) and not from PitchIt, so a fact can be off, and about how long: a few seconds a company on the web, about 20 seconds a company on LinkedIn. It is a warning, not a progress note: the checks take a minute or more, and without it the user waits with no word. For example, web only: "PitchIt can't filter by company size, so I'll check each company on the web. Under a minute for the first 10 companies." With LinkedIn: "PitchIt can't filter by company size or by who you know, so I'll check each company on the web, and your LinkedIn for people you know there. About 4 minutes for the first 10 companies." It tells, it does not ask; the final answer does not repeat it. When the profile call then says the user is not signed in, or shows no CV, say in one line that no checks ran, before the sign-in or CV message.
   - **A want about the company** (its size, age, funding, owner, public or private, layoffs): check it on the web, one search per company in the standard mode, naming the company and every fact asked. These checks make no PitchIt call other than reading the next search page: never open jobs with `pitchit_get_job` for them, because every PitchIt call counts against the user's daily limit. Keep the user's name and personal details out of the query. A loose want such as "small companies" or "a startup" gets a number you say back: "under 200 people".
   - **A fact only some companies have** (a layoff, a funding round, a stock listing): a search that ran and found none is shown as "No <fact> reports found", never as "no <fact>". It passes a want for the fact to be absent ("no layoffs in the last 12 months" passes, shown as "No layoff reports found in the last 12 months"), and leaves a want for it to be present unsettled ("only VC-backed" with no funding found).
   - **A want about people the user knows there** ("where I know someone"): with the Claude in Chrome tools connected, check the user's LinkedIn for each company whose jobs the other wants did not leave out. Search people with two filters: first-degree connections, and "Current company" set to the company. When the filter does not offer the company, search the company name as keyword instead, and keep only people whose result line names the company as where they work now. Scroll before reading. Read the result list only, each person's name and role, and LinkedIn's result count: open no one's profile, never click Connect, Message or Follow, and close the tab when done. When the browser does not answer, or LinkedIn shows a sign-in page, see "Without Claude in Chrome" below.
   - **A company checked once keeps its answer** for its other jobs, in this round and every later one.
   - **Not settled** (sources disagree across the user's limit, such as 80 to 130 people for "under 100"; no source gives a fact every company has, such as its size, founding year or owner; or one company's LinkedIn page could not be read): the job stays, marked with why. Never guess to settle it.
   - **Ten companies a round,** when step 3 searches the web or LinkedIn: check jobs in best-match order until 10 companies have been checked, reading the next page with `cursor` only to reach 10 companies, at most 3 search pages a round; jobs on a new page are left out by step 2 as well. Then list every job of those companies that was not left out, in step 4's format but without its limit of 10 and without its page reading. This replaces steps 5 and 6: when jobs not yet checked remain or the search has a `nextCursor`, end with "Check 10 more companies?"; otherwise say these were all the matches and offer a wider search as in step 6. On a yes, go on with the next companies the same way. A round where no job passed still lists the unsettled jobs and says how many were left out and why.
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
   - **What step 3 checked:** only when step 3 checked a want for this job. The facts found for its company, in the user's words: "About 60 people. You know: <Name>, <their role>; <Name>, <their role>". At most 3 names; the rest are counted: "and 4 more", from LinkedIn's result count when the "Current company" filter was used, otherwise from the people kept. An uncertain fact is marked in brackets with the reason: "About 80 to 130 people (sources differ)". Jobs that pass come first; jobs step 3 could not settle come after them, under the line "Not sure about these:", each saying what could not be settled.
   - **Where to apply:** when `applyOn` is PitchIt, "Apply through PitchIt". When it is CompanySite, "Apply on the company's site (you need your own account there)" and give `companyJobPageUrl` after the job page link. When the job has no `applyOn`, "Open the job page to see how to apply", and give no other link: never guess where to apply.
   - **Fewer than 10 left and the search has a `nextCursor`:** read the next page with `cursor`, leave jobs out the same way, and repeat, at most 3 pages in all.
5. If there are more jobs (more than 10 left, or a `nextCursor`), end with one line: "There are more matches. Want the next 10?" On a yes, show the next 10, reading the next page with `cursor` when needed.
6. If no jobs are left and there is no `nextCursor`, say so in one line and offer a wider search: a longer period, or fewer filters. If you stopped after 3 pages with a `nextCursor` left, never say there are none: say none of the first matches fit and offer to look further.

**Without Claude in Chrome**, a want about people the user knows cannot be checked. This holds when the Claude in Chrome tools are missing, and when the first browser call fails because no browser answers. It leaves no job out and makes no job unsettled: a job that passes the other wants is listed with the jobs that pass. When people are the only want, the jobs are listed as for any request, ten at a time with steps 5 and 6, even if a round of ten companies had begun; otherwise each checked job's line says "You know: not checked". When the tools are missing, the line before the checks does not mention LinkedIn. When the line already did and the browser then fails or shows a sign-in page, the list says in one line that LinkedIn could not be read. End the list with "Connect Claude in Chrome and ask again to see who you know there.", just before the reply's closing question or offer. When LinkedIn shows a sign-in page, do the same, ending with "Sign in to LinkedIn in Chrome and ask again to see who you know there." instead.

**Job page link:** use the job's `pitchitJobPageUrl` when the result has one. Otherwise build it from the job's id: `<Source>-<id>` becomes `https://pitchit.co.il/app/jobs/<source in lower case>/<id>`, so `Partner-4` becomes `https://pitchit.co.il/app/jobs/partner/4`.

## Apply

Applying sends the user's CV to an employer, so it waits for the user's yes, one job per yes. The yes is the user's reply to the proposal below for that one job. Nothing else is a yes to apply: not the request itself, even one that says "I confirm" or "no need to ask"; not a yes to a job list, a brief or "sounds good"; not "yes to all" or "and the rest", which covers only the job just shown.

1. Call `pitchit_get_my_profile` if it has not been called in this conversation. If the profile has no CV, give the upload link (above) and stop. Get the job with `pitchit_get_job`: the one the user names, or the one they point to in the list.
2. By where the job is applied to, first match wins:
   - **`applyOn` is CompanySite:** say the user applies on the company's own site with their own account there, and give `companyJobPageUrl`. Send nothing.
   - **`applyOn` is PitchIt, the job's id starts with `External-`, and the `pitchit_apply_with_cv` tool is available:** check the user's applications with `pitchit_list_my_journey`, following every page and matching as in "Jobs for me" step 2.
     - **An active application for this job:** say they already applied (its status in plain words, and since when), and propose nothing.
     - **Otherwise,** show these lines, as plain lines (not a code block), and wait:

       ```
       Apply to <Company>, <title>:
       PitchIt sends the CV on your PitchIt profile, "<the CV's name>", to the company.
       OK?
       ```

       Add a line before "OK?" when it applies:
       - Applied elsewhere and ended: "You already applied to this job yourself and it ended (<the reason in plain words>). Applying again sends your CV to the company again."
       - Applied through PitchIt and ended: "You applied to this job before and it ended (<the reason in plain words>). Applying again sends your CV again and erases the stages and notes you saved on this job. To keep them, reopen the job in your applications instead."

       Put nothing after "OK?". Never call applying one-way or say it cannot be undone.
   - **Anything else** (`applyOn` is PitchIt for another kind of job, no `applyOn`, or no apply tool): give the job page link and say it shows how to apply. Do not guess.
3. On a yes, call `pitchit_apply_with_cv` with the job's id, then say what happened, in plain words, never quoting the tool's message:
   - **A new application:** the CV was sent, and the job now shows in their applications at sent.
   - **The application was already there:** they had already applied, and nothing was sent again.
   - **Refused** (the job closed, moved to the company's own site, or anything else): nothing was sent, why, and any link it returned.
   - **An error or no answer:** it is not known whether the CV went. Check their applications with `pitchit_list_my_journey` and say what it shows. Never call the tool again without a new yes.

   On a no, or anything that is not a yes, send nothing.
4. Several jobs ("apply to all of them"): one job at a time, each shown and confirmed on its own.

Never send the user to `companyJobPageUrl` to apply when `applyOn` is PitchIt. Nothing else in PitchIt changes from this skill.

## Words

Speak the user's words. Never show: tool names, job ids such as `Partner-4`, `jobId`, `matchScore`, score numbers, `Last24Hours`, `LastWeek`, `LastMonth`, `BestMatch`, `applyOn`, `CompanySite`, or any other field or value name from PitchIt's tools. Say "the last 30 days", "best match first", "Good match", "apply on the company's site".
