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
- claude.ai, with these skills uploaded rather than the plugin: "In Settings, then Connectors, add a custom connector named PitchIt with the URL https://api.pitchit.co.il/mcp, and connect it. PitchIt emails you a code; signing in also creates your account."

**No CV on the profile** (the profile has no latest CV), whatever was asked: say PitchIt matches jobs to your CV, and give the link to upload one: https://pitchit.co.il/app/profile. Stop there. If the user then asks for jobs anyway, search, and leave out the band and the line on why it fits: without a CV there is no match.

## Get me started

1. **No CV:** as above.
2. **A CV is there:** say back in two to four lines what the profile shows: titles, seniority, main skills, location, what they are looking for.
3. Ask what they want this time: deal-breakers (for example onsite, a city, company size), the kind of company, the next step they are after. The profile is the default; whatever they say in this conversation wins over it. Nothing they say is saved.

## Jobs for me

The search (step 1) and the applications (step 2) need nothing from each other or from the profile: send both in the same message as `pitchit_get_my_profile`.

1. Call `pitchit_search_jobs` with `postedWithin: LastMonth`, `sort: BestMatch`, `limit: 20`, plus the filters that match what the user said in this conversation (for example "no onsite" becomes `workArrangement: [Remote, Hybrid]`, "only in Haifa" becomes `city: [Haifa]`).
   - "New today", "since yesterday": `postedWithin: Last24Hours`. "This week": `LastWeek`. "Everything", "any date": no `postedWithin`.
2. Call `pitchit_list_my_journey`, following every page. Leave out jobs the user already has there: an entry whose `link` is the job's page link or its company page link, or whose company and role match the job. Say how many were left out, in one line.
3. Leave out jobs that break a want the user stated in this conversation and that the filters could not express. Say how many were left out and why, in one line.
4. List the first 10 left, best match first, as plain lines (no table):

   ```
   <Company>: <title>
   <Band> match. Open <N> days. <one line on why it fits, from the job's summary and tech stack and the profile; never claim a requirement the job does not state>
   <Where to apply>
   <job page link>
   ```

   - **Band:** PitchIt's match band in plain words, for example "Strong match", "Good match", "Partial match". Never show the score number.
   - **Open N days:** days from the job's posted date (`postedAt`, else `addedAt`) to today; "Open today" for 0 days, "Open 1 day" for 1. A job with neither date gets no "Open" part.
   - **Where to apply:** when `applyOn` is PitchIt, "Apply through PitchIt". When it is CompanySite, "Apply on the company's site (you need your own account there)" and give `companyJobPageUrl` after the job page link. When the job has no `applyOn`, "Open the job page to see how to apply", and give no other link: never guess where to apply.
   - **Fewer than 10 left and the search has a `nextCursor`:** read the next page with `cursor`, leave jobs out the same way, and repeat, at most 3 pages in all.
5. If there are more jobs (more than 10 left, or a `nextCursor`), end with one line: "There are more matches. Want the next 10?" On a yes, show the next 10, reading the next page with `cursor` when needed.
6. If no jobs are left and there is no `nextCursor`, say so in one line and offer a wider search: a longer period, or fewer filters. If you stopped after 3 pages with a `nextCursor` left, never say there are none: say none of the first matches fit and offer to look further.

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
