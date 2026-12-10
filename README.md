<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/header-dark.png">
    <img src="docs/assets/header-light.png" alt="PitchIt plugins" width="480">
  </picture>
</p>

<p align="center">
  Your job search, inside the AI app you already use.<br>
  <sub>Available now for <b>Claude Code</b>, <b>Claude desktop</b> and <b>Cowork</b></sub>
</p>

<p align="center">
  <a href="https://github.com/PitchItAI/pitchit-plugins/actions/workflows/validate.yml"><img src="https://github.com/PitchItAI/pitchit-plugins/actions/workflows/validate.yml/badge.svg" alt="validate"></a>
  <a href="claude/pitchit/.claude-plugin/plugin.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FPitchItAI%2Fpitchit-plugins%2Fmain%2Fclaude%2Fpitchit%2F.claude-plugin%2Fplugin.json&amp;query=%24.version&amp;label=version&amp;color=cc785c" alt="version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f1e1d" alt="MIT license"></a>
</p>

<p align="center">
  <img src="docs/assets/demo.gif" alt="An animation of one job search, told in short typed lines. 'any new jobs for me?' lists three matched jobs. 'brief me on Bobby Tables' shows a company brief. 'apply to the Bobby Tables one' asks 'Send my-cv.pdf to Bobby Tables?', and nothing is sent until 'OK'. The list of applications is then kept up to date from plain speech: an HR interview, a no from another company, an offer. 'I took the offer' ends it on 'Hired'. A line at the bottom moves through Find, Research, Apply, Interview, Offer and Hired." width="860">
  <br>
  <sub>An animation, not a recording. The companies and the story are made up: PitchIt keeps your job search in order, it does not promise a job. Nothing is sent to a company until you say OK.</sub>
</p>

This repository holds PitchIt's plugins for AI apps. The first one is **PitchIt for Claude**, in [`claude/pitchit`](claude/pitchit). Everything below is about it.

PitchIt for Claude brings your [PitchIt](https://pitchit.co.il) job search into Claude. You ask in plain words. Claude finds the jobs that match your CV, briefs you on a company, applies for you when you say yes, and keeps every application up to date until you take an offer.

Free for candidates, with a daily limit on requests; a Pro plan raises the limit. Jobs in Israel, for now. Applying sends your CV only, for now.

## Quick start

In Claude Code:

1. Install the plugin:

   ```
   /plugin install pitchit --marketplace PitchItAI/pitchit-plugins
   ```

2. Sign in: run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in with your email and the code PitchIt emails you. Signing in creates your account if you have none.
3. Ask: "Any new jobs for me?"

In the Claude desktop app or Cowork, follow [Install in Claude desktop or Cowork](#install-in-claude-desktop-or-cowork). If a step does not work, see [If something goes wrong](#if-something-goes-wrong).

## What you can ask

| You say | What happens |
|---|---|
| "Any new jobs for me?" | You get the open jobs on PitchIt that best match your CV, from the last 30 days, ten at a time. Each comes with how long it has been open, why it fits, and where to apply, and Claude offers to tell you more about a company or apply for you. |
| "Jobs at companies under 100 people where I know someone." | PitchIt can't filter on the company or on who you know, so Claude checks each company on the web for facts about it, and on your LinkedIn for people you know when Claude in Chrome is connected. It lists the jobs that pass with what it found, ten companies at a time. |
| "Brief me on *company name*." | You get a short brief in the same sections every time: what the company does, how it is doing, and what that means for someone joining, so you can compare companies and decide. When PitchIt can apply for you, Claude offers to. With Claude in Chrome connected, Claude also offers to look on your LinkedIn for people you know there. |
| "Apply to the *company name* one." | For most jobs PitchIt applies to, Claude shows what will be sent and asks "OK?". Your CV goes only after you say yes to that job. For the other jobs you get the link to apply on the company's site. |
| "Where do I stand?" | You see what is coming up this week, which applications have had no reply for 14 days or more, and everything still active. |
| "I have a tech interview at X on Tuesday." | Your applications are updated from plain speech: an interview, a home assignment, a rejection, an offer, a note. Say you pulled out, and an application PitchIt has not sent yet is stopped. Each change waits for your yes. |

These come from the plugin's three skills: `find-jobs`, `company-brief` and `my-applications`. You can also call a skill by name, for example `/pitchit:find-jobs`.

<details>
<summary><b>Sample company brief</b> (made-up company)</summary>

```
Northwind Pay: Senior Backend Engineer
Checked: 7 December 2026

IN SHORT
Northwind Pay sells payment infrastructure to online marketplaces: payouts, currency conversion and fraud checks in one API. It raised a large round in 2025 and is hiring, and a news site reports a new CEO this year. Joining now means a funded, growing company whose direction may be changing.

FACTS
- Founded: 2017
- Size: about 300 people
- Office: 12 Example Street, Tel Aviv. Hybrid, 3 office days a week; full time
- Glassdoor: 4.1, about 120 reviews
- Funding: about $85M raised (uncertain: sources differ on an earlier round). Last round: Series C, $60M, March 2025
- Layoffs, last 12 months: no layoff reports found

SIGNALS
Good:
- 14 open roles, 9 of them in R&D (December 2026): the team is growing.
- Series C of $60M in March 2025: it has money to keep hiring.
Watch:
- A new CEO since June 2026 (reported by a news site, not confirmed): priorities and teams can change.

THE ROLE
- Team: payouts. Go and PostgreSQL on AWS. Asks for 6+ years.

APPLY
Job page. PitchIt can apply for you with your CV only.

Want me to check your LinkedIn for people you know at Northwind Pay (it only reads and can take a few minutes), or apply to this job? I'll show you what is sent before anything goes.
```

</details>

<details>
<summary><b>Sample "where do I stand?"</b> (made-up jobs)</summary>

```
Coming up this week
- Northwind Pay, Senior Backend Engineer: technical interview, Tuesday

No reply for 14 days or more
- Contoso Data, Platform Engineer: applied 18 days ago. A short note to the
  recruiter asking where things stand is worth sending.

Everything active
- Northwind Pay, Senior Backend Engineer: technical interview, since 2 December
- Contoso Data, Platform Engineer: sent, since 19 November
- Fabrikam Cloud, Team Lead: HR interview, since 28 November
```

</details>

## What you need

- Claude Code, or the Claude desktop app (chat or Cowork). The plugin does not run on claude.ai in a browser or in the Claude mobile apps yet.
- A PitchIt account. Signing in through the plugin creates one: enter your email, then the code PitchIt emails you.
- Your CV on your PitchIt profile, because PitchIt matches jobs to it. In Claude Code, send Claude the file and it uploads it after you say yes. Anywhere, you can upload it at https://pitchit.co.il/app/profile.

## Install in Claude Code

1. Install the plugin:

   ```
   /plugin install pitchit --marketplace PitchItAI/pitchit-plugins
   ```

   Claude Code confirms that the plugin is installed. If it tells you to run `/reload-plugins`, run it.

   This one-line form needs Claude Code 2.1.275 or later. On an older version, use two steps: `/plugin marketplace add PitchItAI/pitchit-plugins`, then `/plugin install pitchit@pitchit`.

   From a terminal, outside a Claude Code session, the same two steps are `claude plugin marketplace add PitchItAI/pitchit-plugins`, then `claude plugin install pitchit@pitchit`.

2. Sign in: run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in. Your browser opens PitchIt's sign-in page: enter your email, then the code PitchIt emails you.
3. Check that it works: ask "Any new jobs for me?". You get a list of matched jobs, or, if your profile has no CV, a question: send your CV file, or say what jobs you want.

## Install in Claude desktop or Cowork

1. In the sidebar, open **Customize**, then **Plugins** (some versions show **Plugins** directly).
2. Choose **Add**, then **Add marketplace**, and enter `PitchItAI/pitchit-plugins`.
3. Select **pitchit** and choose **Install**.
4. Open the pitchit plugin, go to its **Connectors** tab, select PitchIt and connect it. Sign in on PitchIt's page: enter your email, then the code PitchIt emails you.
5. Check that it works: ask "Any new jobs for me?". You get a list of matched jobs, or, if your profile has no CV, a question: upload it at https://pitchit.co.il/app/profile, or say what jobs you want.

## If something goes wrong

| What you see | What to do |
|---|---|
| Claude Code does not accept the install command | Your Claude Code is older than 2.1.275. Update it, or use the two steps under [Install in Claude Code](#install-in-claude-code). |
| The plugin is installed but Claude does not seem to know PitchIt, or `/pitchit:find-jobs` is not offered | Run `/reload-plugins`, or start a new session. |
| Claude tells you to connect or sign in | Do the sign-in step again. In Claude Code: `/mcp`, then `plugin:pitchit:pitchit`. In Claude desktop or Cowork: the plugin's **Connectors** tab. |
| The code from PitchIt does not arrive | Look in your spam folder, then start the sign-in again to get a new code. |
| Claude asks for your CV instead of listing jobs | Your PitchIt profile has no CV. In Claude Code, send Claude the file. Anywhere, upload it at https://pitchit.co.il/app/profile, then ask again. Or say what jobs you want, for a list that is not matched to you. |

## Uninstall

- Claude Code: from a terminal, run `claude plugin uninstall pitchit@pitchit`.
- Claude desktop or Cowork: open **Customize**, then **Plugins**, select **pitchit** and uninstall it.

Uninstalling removes the plugin and its PitchIt connector from Claude. Your PitchIt account and applications stay. To delete your account, see PitchIt's [privacy policy](https://app.pitchit.co.il/privacy-policy).

## For Claude: helping someone set this up

If someone gives you this README and asks for help, guide them like this:

1. Ask which app they use: Claude Code, or the Claude desktop app (chat or Cowork). Follow only the install section for that app.
2. Give one step at a time. Wait until they tell you what they see before you give the next step.
3. The user types the `/plugin` and `/mcp` commands themselves. You cannot run them for the user.
4. Sign-in happens in the user's browser, on PitchIt's page. Never ask for the code PitchIt emails them, and never ask them to paste it to you.
5. Setup is done when "Any new jobs for me?" returns a list of jobs, or asks for a CV.
6. When a step fails, use [If something goes wrong](#if-something-goes-wrong). If nothing there fits, say so plainly. Do not guess at a fix.
7. After setup, the plugin's skills decide what you do. Nothing is sent to a company, and nothing in PitchIt changes, without the user's yes to that one change.

## Privacy

- The plugin stores nothing of its own. Everything lives in your PitchIt account.
- Claude never sees your sign-in code.
- Every change to PitchIt, applying included, waits for your yes, one change at a time.
- Your name and personal details are never put into a web search.
- PitchIt's [privacy policy](https://app.pitchit.co.il/privacy-policy) and [terms of use](https://app.pitchit.co.il/terms-of-use) cover your PitchIt account.

## License

The skills, scripts and docs in this repository are under the [MIT license](LICENSE). The license covers this repository only: the PitchIt service, its connector and your PitchIt account are under [PitchIt](https://pitchit.co.il)'s own terms.

Changing this repository? See [CONTRIBUTING.md](CONTRIBUTING.md).
