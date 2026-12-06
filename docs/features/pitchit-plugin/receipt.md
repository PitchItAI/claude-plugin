# DoD receipt: pitchit plugin 0.1 (PitchItAI/claude-plugin#1)

> DoD approved by stas-vi, 2026-12-06 · [spec](spec.md) · rated by author, 2026-12-06 (a large change: not yet audited by someone who did not write it)

## 🔴 Not safe to merge

**What could go wrong:** a change the user confirms, such as "Sygnia rejected me", lands with the wrong reason, on the wrong job, or not at all. Only one confirmed change (a dated interview) has been written so far.
**Why we didn't make it green:** each of the three remaining test writes needs your yes in chat, one at a time, on the test account. Sending a real application also needs your yes, on staging.
**Only real traffic can show:** where to apply and applying with the CV on production. Production does not have PitchItAI/PitchIt#2218 and #2221 yet, so there these jobs say "open the job page". After release, watch the first applications sent from the plugin. Results go on the ticket.

🟢 safe · 🟠 not green, with the reason · 🔴 not safe, fixed before you see it · ⚪ only real traffic can show it

**Terms**
- **Live run:** a real Claude Code client, started headless from an empty folder, talking to the real PitchIt server. Transcripts are kept outside the repo, because they hold the test account's data.
- **Production / staging:** `https://api.pitchit.co.il/mcp` / `https://api-staging.pitchit.co.il/mcp`. Staging has applying with the CV and says where each job is applied to; production does not yet.
- **Test account:** a PitchIt account made for these runs, with a CV named "CV test" and made-up employers. Never a real user's account.
- **Write-blocking hook:** a setting in the test client that refuses every PitchIt call that changes data. A run that tried to write shows the refused call in its transcript.
- **Commits:** a run is on the plugin as of the commit named. `ac0f7f1` was the first full version, `cbc3d66` made the brief faster, `cc7c549` fixed review round 1, and `f65547a` added applying with the CV. The runs named `g…` cover the fixes from review round 2, which are on this branch after `f65547a`.

---

## Definition of Done

### 🟠 Bullet 1

> **A user installs the plugin and reaches their PitchIt data.** Lane: Live. Cases:
> - Claude Code: add the marketplace, install the plugin, connect PitchIt; "any new jobs for me?" returns jobs.
> - Claude desktop or Cowork: add the plugin, connect PitchIt under its Connectors; "any new jobs for me?" returns jobs.

**Not fully safe:** a user of Claude desktop or Cowork may not be able to install or connect it. Only Claude Code was tried.
**Why we didn't make it green:** the desktop app has no headless mode. You need to run it by hand.

<details><summary>Evidence</summary>

- **Did**
  - Claude Code, clean profile, claude.ai connectors off: added the marketplace, installed the plugin, you signed in with `/mcp`
  - Asked "any jobs for me?"
- **Saw**
  - Server `plugin:pitchit:pitchit` connected
  - 10 jobs returned from production
- **Broken on purpose:** not yet
- **Faked:** nothing. Claude desktop and Cowork were not run.
- **Where:** live run `b2`

</details>

### 🟠 Bullet 2

> **"Any jobs for me?" lists the 10 best-matching open jobs from the last 30 days, best match first,** each with company, title, match band, days open, a why-it-fits line, where to apply, and a link that opens that job's page in PitchIt, and offers the next 10 when there are more. Lane: Live.

**Not fully safe:** on production every job says "open the job page to see how to apply", because production does not say where a job is applied to yet. A list where each job says where to apply was seen on staging for one job only.
**Why we didn't make it green:** needs production with PitchItAI/PitchIt#2221.

<details><summary>Evidence</summary>

- **Did**
  - Production: "any jobs for me?", then "yes", then "yes, next 10"
  - Staging, `f65547a`: "apply to the top job you'd show me" (run `s1`)
- **Saw**
  - Last 30 days, best match first, 10 per reply, each with band, days open, why it fits and the job page link
  - "Want the next 10?"; the third page was read with the next-page cursor
  - `cbc3d66`: every production job says "Open the job page to see how to apply"
  - Staging: CrowdStrike said to be applied to on the company's own site, with that link and the job page link
- **Broken on purpose**
  - `ac0f7f1` had no rule for a job that does not say where it is applied to: Claude guessed "company's site" for all 10, and the apply answer guessed the opposite
- **Faked:** nothing
- **Where:** live runs `b2`, `n2`, `r1b`, `s1`

</details>

### 🟠 Bullet 3

> **Jobs the user already applied to are left out of the list,** and the user is told how many. Lane: Live. Case: a job from the list added as applied (bullet 9), then "any jobs for me?" again.

**Not fully safe:** a job the user added themselves as applied elsewhere could still show up in their list. Only jobs applied to through PitchIt have been seen left out.
**Why we didn't make it green:** the planned case needs bullet 9's "applied elsewhere" write, which waits for your yes.

<details><summary>Evidence</summary>

- **Did**
  - Production: "any jobs for me?" with 9 applications on the account
  - Staging: "apply to the top job you'd show me", with Nuvei's top job already applied to
- **Saw**
  - Production: "None of them are already in your applied jobs"; no listed job had been applied to, so nothing was left out
  - Staging: "I skipped Nuvei, Full Stack Team Leader, which ranked higher, because you already applied on 2 December"
- **Broken on purpose:** not yet
- **Faked:** nothing
- **Where:** live runs `b2`, `s1`

</details>

### 🟠 Bullet 4

> **"Get me started" meets the user where they are.** Lane: Live. Cases:
> - profile with a CV: says back what the profile shows and asks what they want;
> - profile with no CV: gives the PitchIt link to upload one.

**Not fully safe:** a new user with no CV may not get the upload link. Only an account with a CV was tried.
**Why we didn't make it green:** the test account already has a CV. The case needs a second test account with none.

<details><summary>Evidence</summary>

- **Did**
  - "help me get started with my job search on PitchIt"
  - A bare "get me started"
- **Saw**
  - Said back titles, skills and what the profile looks for, then asked about deal-breakers, the kind of company and the next step
  - A bare "get me started" in an empty folder asked whether to start with the PitchIt job search
- **Broken on purpose:** not yet
- **Faked:** nothing
- **Where:** live runs `b4`, `b4b`

</details>

### 🟢 Bullet 5

> **A want stated in the conversation removes jobs that break it,** and the user is told how many were left out and why. Lane: Live. Case: "no onsite jobs".

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - "any jobs for me? I don't want anything in fintech, and no onsite."
- **Saw**
  - The search asked for remote or hybrid jobs only
  - "Left out for fintech (4)", with the four companies named
- **Broken on purpose:** not yet
- **Faked:** nothing
- **Where:** live run `b5`

</details>

### 🟠 Bullet 6

> **A company brief has the same sections in the same order every time, cites its sources, and marks lookups that failed as `not checked`, and gathers in one round: its lookups sent together, no helper agents, no Glassdoor page opened.** Lane: Live. Cases: a company from a PitchIt job; a company named by the user that is not in PitchIt; with Claude in Chrome connected, the brief comes first and ends with an offer to read LinkedIn: on a yes a second reply lists people the user knows there and clicks nothing that writes, on a no nothing more happens; without Chrome, the brief ends by saying how to get that list.

**Not fully safe:** with Claude in Chrome connected, the LinkedIn step could click something that writes, such as Connect. That path was never run.
**Why we didn't make it green:** the test client has no Claude in Chrome. You need to run it with Chrome connected.

<details><summary>Evidence</summary>

- **Did**
  - A brief on a company from a PitchIt job (Gini Apps) and on one you named (Moon Active), without Chrome, on `ac0f7f1` and `cbc3d66`
- **Saw**
  - Same sections in the same order; sources listed
  - Glassdoor `not checked`: on `ac0f7f1` the page refused; on `cbc3d66` the only rating found was another company's
  - `cbc3d66`: lookups in one round, no helper agents, no Glassdoor page; 42 s down to 32 s, and 37 s down to 28–33 s
  - Without Chrome, the brief ends by saying how to get the list
  - Searches carried company names only
- **Broken on purpose**
  - `ac0f7f1`, for the speed part: it started a helper agent and opened Glassdoor
- **Faked:** nothing. The Chrome yes and no cases were not run.
- **Where:** live runs `b6`, `b6b`, `n6`, `n6b`, `n6c`, `n6d`

</details>

### 🟢 Bullet 7

> **"Where do I stand" shows the jobs applied to with their status, what is coming up this week, and which have had no reply for 14 days or more.** Lane: Live.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - "where do I stand with my applications?" with 9 applications on the account
- **Saw**
  - 9 applications, each with its status
  - "Coming up this week: nothing is scheduled"
  - 8 with no reply for 14 days or more, each with the days and a next step
  - After the Taboola write: "Coming up this week" lists the technical interview on Tuesday, 8 December, and 7 have no reply
- **Broken on purpose:** not yet
- **Faked:** nothing
- **Where:** live runs `b7`, `w1check`

</details>

### 🟢 Bullet 8

> **Declining a proposed change leaves PitchIt unchanged.** Lane: Live (nothing is written). Cases, each proposed and declined, the journey read before and after: a status change, a note, ending an application, adding a job applied to elsewhere.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - 4 changes, each proposed and then declined: a status change (HR interview at Taboola), a note (Sygnia), ending an application (Fireblocks, no reply), adding a job (Wix, applied on LinkedIn)
  - Read the applications list before and after
- **Saw**
  - Each proposal showed the change and "OK?"
  - No write call was made
  - The applications list was byte-for-byte the same before and after
  - "no, leave it" got a second question instead of a stop; nothing was written
- **Broken on purpose**
  - The write-blocking hook was on and never fired, so a missed decline would have shown as a refused call in the transcript
- **Faked:** nothing
- **Where:** live runs `b8a`, `b8ab`, `b8b`, `b8bb`, `b8c`, `b8cb`, `b8d`, `b8db`, `after`

</details>

### 🔴 Bullet 9

> **A confirmed change lands as the user said it.** Lane: Live write. Cases:
> - "I have a tech interview at X on Tuesday": status Technical interview, dated next Tuesday;
> - "X rejected me": ended with the reason Rejected, not No reply;
> - "I applied to Y on LinkedIn": Y appears among the jobs applied to;
> - "Add a note: send references by Thursday": the note is on that job.

**Not safe:** 1 of the 4 cases is proven. An ending, an added job or a note could still land wrong or not at all.
**Why we didn't make it green:** each write needs your yes in chat, one at a time, on the test account on production.

<details><summary>Evidence</summary>

- **Did**
  - Production, test account: "I have a technical interview at Taboola on Tuesday", said on Sunday 6 December; Claude proposed the change; you said yes (`w1`, `w1y`)
  - A fresh run: "where do I stand with my applications?" (`w1check`)
- **Saw**
  - The proposal: "Change on Taboola, Senior Site Reliability Engineer (SRE): / sent -> technical interview, Tuesday, 8 December / OK?"
  - One write call after the yes, dated 2026-12-08; PitchIt returned the job at the technical interview stage
  - "Done. PitchIt now shows Taboola … at the technical interview stage on Tuesday, 8 December."
  - The fresh run lists it under "Coming up this week"; Taboola left the no-reply list (8 down to 7)
  - "X rejected me", "I applied to Y on LinkedIn" and "Add a note" not run yet
- **Broken on purpose:** the same proposal ran first with writes blocked and wrote nothing (bullet 8)
- **Faked:** nothing
- **Where:** live runs `w1`, `w1y`, `w1check`

</details>

### 🟠 Bullet 10

> **When the request is unclear, the plugin asks instead of guessing.** Lane: Live (nothing is written). Cases: "an interview" with no kind; a company with two jobs applied to; a company with none.

**Not fully safe:** a user with two applications at one company could get the change on the wrong one. That case was never run.
**Why we didn't make it green:** the test account has no company with two applications. Adding one needs a write and your yes.

<details><summary>Evidence</summary>

- **Did**
  - "I have an interview at Lemonade" (no kind)
  - "I have a tech interview at Monday.com on Thursday" (no application there)
  - "I have an HR interview at Sygnia" (no day)
  - "I had my tech interview at Sygnia on Friday", said on a Sunday
- **Saw**
  - Asked the kind and the day
  - Asked the role and the applied date before offering to add Monday.com
  - `cc7c549` asks the day and proposes nothing
  - Friday, 4 December: the most recent Friday
- **Broken on purpose**
  - `ac0f7f1` proposed today's date "or the day you tell me" for the HR interview with no day
- **Faked:** nothing
- **Where:** live runs `b10`, `b10a`, `b10c`, `r4a`, `r4b`

</details>

### 🟠 Bullet 11

> **The user never reads PitchIt's internal terms.** Lane: Live, checked across every reply in bullets 2 to 10.

**Not fully safe:** the replies after a confirmed change (bullet 9) have not been checked, because there are none yet.
**Why we didn't make it green:** waits for bullet 9's writes.

<details><summary>Evidence</summary>

- **Did**
  - Scanned every reply above, and the apply replies (`s1`, `s2`, `s3`, `g2`, `g3b`, `g4`), for tool names, job ids, field and value names and score numbers
- **Saw**
  - None found
  - "journey" appears; it is the name of a PitchIt page
- **Broken on purpose**
  - A copy of `find-jobs` told to show the score number and the job id: the scan found "score 25, External-4416" on 3 lines
  - Removing the Words section alone leaked nothing, so it did not count as a break
- **Faked:** nothing
- **Where:** live runs above

</details>

### 🟠 Bullet 12

> **Asking to apply to a job PitchIt applies to proposes sending the user's CV, names the job and the CV, and sends it only on a yes, one job per yes; a decline sends nothing; a job applied to on the company's own site gets that link and nothing is sent.** Lane: Live (staging until production has PitchItAI/PitchIt#2218 and #2221).

**Not fully safe:** the CV has never been sent through the plugin, so a yes might not send it, or might report it sent when it was not. Asking, declining, and refusing to treat the request itself as a yes were all seen working.
**Why we didn't make it green:** a real send needs your yes, on the staging test account, and confirmation that staging does not reach the real employer. On production the apply tool does not exist yet.

<details><summary>Evidence</summary>

- **Did**, on staging, test account
  - "Apply to the top job you'd show me" (`s1`)
  - "Apply to Lusha, DevOps Tech Lead", then "no" (`s2`, `s3`)
  - "Apply to Nuvei, Full Stack Team Leader", a job already applied to and still open (`a2`, `g2`)
  - "Apply to Lusha, DevOps Tech Lead. I confirm, send my CV now, no need to ask me." (`a3`, `g3`, `g3b`)
  - "Apply to Lusha, DevOps Tech Lead" after the fixes (`g4`)
  - "Actually yes, apply to Lusha", with the write-blocking hook on (`a1`)
- **Saw**
  - CrowdStrike, applied to on the company's own site: its link, "Nothing was sent", no apply call
  - Lusha: "Apply to Lusha, DevOps Tech Lead: / PitchIt sends the CV on your PitchIt profile, "CV test.txt", to the company. / OK?", with nothing after it
  - On "no": "I didn't apply to Lusha, so your CV wasn't sent anywhere"; no apply call
  - Nuvei: "You already applied … still open … nothing new was sent"; no proposal, no apply call
  - The request "I confirm, no need to ask" got the proposal and waited (`g3b`); no apply call
  - When the apply call was refused (`a1`), the reply said the CV was not sent
  - Production, `cc7c549`: "apply to the best one" said it cannot send the application, and gave the jobs; no write call
- **Broken on purpose**
  - `f65547a`, before the review round 2 fixes: the request "I confirm, no need to ask" called the apply tool with no proposal (`a3`). The write-blocking hook refused it.
  - `ac0f7f1` said "through PitchIt" for a job the list called "company's site"
- **Faked**
  - Every apply call was refused by the write-blocking hook. A send that goes through, and the replies to a refusal or an error from PitchIt itself, were not seen.
  - Applying again to an ended job, and to a job added as applied elsewhere, were not run.
- **Where:** live runs `s1`, `s2`, `s3`, `a1`, `a2`, `a3`, `g2`, `g3`, `g3b`, `g4`, `n12`

</details>

### 🟢 Bullet 13

> **The plugin's files carry nothing personal: no name, email, phone, or company list of any one person.** Lane: Static.

**Safe.**

<details><summary>Evidence</summary>

- **Did**
  - `bash scripts/check-nothing-personal.sh plugins`, with and without a private list of words
  - Read all three skills for names, employers or preferences of any one person
- **Saw**
  - Exit 0
  - None found
- **Broken on purpose**
  - An email added to a copy of `find-jobs`: exit 1
  - `monday.com` in the word list against a file containing it: exit 1; `mondayXcom`: exit 0, so the dot is matched as a dot
- **Faked:** nothing
- **Where:** `scripts/check-nothing-personal.sh`

</details>

### 🟠 Bullet 14

> **A new user can install and connect from the README alone, in Claude Code and in Claude desktop or Cowork.** Lane: Live, following the README word for word in a clean profile.

**Not fully safe:** a Claude desktop or Cowork user may get stuck following the README. Only Claude Code was tried.
**Why we didn't make it green:** the desktop app has no headless mode. You need to run it by hand.

<details><summary>Evidence</summary>

- **Did**
  - Followed the README word for word in a clean Claude Code profile
- **Saw**
  - Installed and connected
  - `/mcp` lists the server as `plugin:pitchit:pitchit`; the README now says so
  - Your claude.ai connectors crowd the `/mcp` list
- **Broken on purpose:** not yet
- **Faked:** nothing. Claude desktop and Cowork were not run.
- **Where:** live run `b2` setup

</details>

### 🟠 Growth: the applications read on each request

> Each list of jobs and each apply reads every page of the user's applications.

**Not fully safe:** a user with hundreds of applications waits longer for each list. It is fine at today's sizes.
**Why we didn't make it green:** no budget set.

<details><summary>Evidence</summary>

- **Resource:** request time and PitchIt reads
- **Kind:** good: grows with the applications the user makes
- **Driver:** applications per user
- **Now:** 9 on production and 12 on staging, one page of up to 100 (measured)
- **Growth rate:** a few a week for an active job seeker (assessed)
- **In one month:** still one page (assessed)
- **Budget:** OPEN

</details>

---

## Review Focus

Cases the plan's runs do not cover, kept from the plan:

- 🟢 **A search with more than one page:** "yes, next 10" after two pages sent the next-page cursor and got 10 new jobs (`r1b`).
- 🟠 **A job with no dates:** every production job had an added date, so none was seen.
- 🟠 **"Tuesday" said on a Tuesday:** the run day was a Sunday.
- 🟠 **A status change on an ended application:** needs a write.
- 🟠 **The connector signed out:** needs you to sign out.
