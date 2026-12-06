---
name: find-jobs
description: Use when a job seeker asks about jobs on PitchIt - new jobs for them ("any new jobs for me?", "new jobs today"), finding or searching jobs, getting started with a job search, sharing their CV or what they want in a job, or applying to a job. Not for a "what's new" that names neither jobs nor PitchIt: that may be about news or anything else.
---

# Find jobs

Finds jobs on PitchIt for the user and says why each one fits. PitchIt does the search, the scoring and the applying; this skill never ranks, scores or applies on its own. Answer what was asked: no reviews of the user's profile or pitch unless they ask.

## Before anything

Call `pitchit_get_my_profile`. If the PitchIt tools are missing or the call says the user is not signed in, say how to connect, then stop:
- Claude Code: "Run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in. PitchIt emails you a code; signing in also creates your account."
- Claude desktop or Cowork: "Open the pitchit plugin from Customize, then Plugins, go to its Connectors tab, and connect PitchIt. PitchIt emails you a code; signing in also creates your account."

## Get me started

1. **No CV on the profile** (the profile has no latest CV): say PitchIt matches jobs to your CV, and give the link to upload one: https://pitchit.co.il/app/profile. Stop there.
2. **A CV is there:** say back in two to four lines what the profile shows: titles, seniority, main skills, location, what they are looking for.
3. Ask what they want this time: deal-breakers (for example onsite, a city, company size), the kind of company, the next step they are after. The profile is the default; whatever they say in this conversation wins over it. Nothing they say is saved.

## New jobs for me

1. Call `pitchit_search_jobs` with `postedWithin: Last24Hours`, `sort: BestMatch`, `limit: 20`, plus the filters that match what the user said in this conversation (for example "no onsite" becomes `workArrangement: [Remote, Hybrid]`, "only in Haifa" becomes `city: [Haifa]`).
2. **If it returns no jobs:** say so in one line: nothing new in the last 24 hours (on PitchIt's free plan, new jobs show up a day late). Then call it again with `postedWithin: LastWeek`, `sort: BestMatch` and the same filters, and keep only the jobs whose posted date (`postedAt`, else `addedAt`) is within 48 hours of now. A job with neither date is left out. Present those as the jobs from the 24 hours before. If none are left, say so and offer the last week.
3. Leave out jobs that break a want the user stated in this conversation and that the filters could not express. Say how many were left out and why, in one line.
4. List each job, best match first, as plain lines (no table):

   ```
   <Company>: <title>
   <Band> match. <one line on why it fits, from the job and the profile>
   <job page link>
   ```

   The band is PitchIt's match band in plain words, for example "Strong match", "Good match", "Partial match". Never show the score number.
5. If more jobs exist beyond the first page, say so and offer more.

**Job page link:** use the job's `pitchitJobPageUrl` when the result has one. Otherwise build it from the job's id: `<Source>-<id>` becomes `https://pitchit.co.il/app/jobs/<source in lower case>/<id>`, so `Partner-4` becomes `https://pitchit.co.il/app/jobs/partner/4`.

## Apply

Give the job's page link and say: applying happens on PitchIt and sends your CV only. Change nothing in PitchIt.

## Words

Speak the user's words. Never show: tool names, job ids such as `Partner-4`, `jobId`, `matchScore`, score numbers, `Last24Hours`, `LastWeek`, `BestMatch`, or any other field or value name from PitchIt's tools. Say "the last 24 hours", "best match first", "Good match".
