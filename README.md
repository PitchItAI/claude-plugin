<p align="center">
  <img src="docs/assets/banner.png" alt="PitchIt for Claude: jobs matched to your CV, a brief on any company, and your applications kept up to date. All by talking." width="100%">
</p>

<p align="center">
  <a href="https://github.com/PitchItAI/claude-plugin/actions/workflows/validate.yml"><img src="https://github.com/PitchItAI/claude-plugin/actions/workflows/validate.yml/badge.svg" alt="validate"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-cc785c" alt="version 0.1.0">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f1e1d" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Claude%20Code-plugin-1f1e1d" alt="Claude Code plugin">
  <img src="https://img.shields.io/badge/Claude%20desktop%20%26%20Cowork-plugin-1f1e1d" alt="Claude desktop and Cowork plugin">
  <img src="https://img.shields.io/badge/claude.ai-skills-1f1e1d" alt="claude.ai skills">
</p>

<p align="center">
  <img src="docs/assets/demo.gif" alt="A conversation: 'any new jobs for me?' lists matched jobs with why each fits and where to apply; 'brief me on Bluevine' gives a fixed-format company brief; 'apply to the Bluevine one' shows what PitchIt will send and asks OK? before anything is sent." width="860">
  <br>
  <sub>A real conversation on PitchIt's staging server with a test account and a made-up CV, trimmed and redrawn. Nothing was sent: the plugin stops at "OK?".</sub>
</p>

The `pitchit` plugin connects Claude to your [PitchIt](https://pitchit.co.il) account. It has three skills:

- **find-jobs:** the open jobs on PitchIt that best match your CV, from the last 30 days, ten at a time, each with how long it has been open, why it fits, and where to apply. For most jobs PitchIt applies to, it can send your CV there for you once you say yes to that job.
- **company-brief:** a short brief on any company, in the same sections every time, with its sources, so you can compare companies and decide. With Claude in Chrome connected, it then offers to look on your LinkedIn for people you know there.
- **my-applications:** where you stand with the jobs you applied to, and updates from plain speech, such as "I have a tech interview at X on Tuesday".

<details>
<summary><b>Sample company brief</b> (made-up company)</summary>

```
Northwind Pay: Senior Backend Engineer
Checked: 7 December 2026

FACTS
- Founded: 2017
- Job location: Tel Aviv
- Job type: hybrid, 3 office days a week; full time
- Company size: about 300 people. Offices: Tel Aviv, New York
- Glassdoor rating: 4.1 from about 120 reviews
- Funding rounds:
  - Series C: $60M, March 2025
  - Series B: $25M, 2022 (uncertain: one source says $22M)

WHAT THE COMPANY DOES
Payment infrastructure for online marketplaces: payouts, currency conversion and fraud checks in one API.

RECENT INDICATIONS
Positive:
- Hiring across backend and data teams, 14 open roles
Unclear or cautionary:
- A new CEO since June 2026 (reported by a news site, not confirmed)

THE ROLE
- Team: payouts. Go and PostgreSQL on AWS. Asks for 6+ years.

QUESTIONS FOR THE RECRUITER
1. How big is the payouts team, and who leads it?
2. What changed for R&D under the new CEO?
3. How does on-call work?

SOURCES
- [Northwind Pay careers](https://example.com)

APPLY
Job page. PitchIt can apply for you with your CV only. When you ask, I show you what is sent before anything goes.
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

- A PitchIt account. Signing in through the plugin creates one: enter your email, then the code PitchIt emails you.
- Claude Code, or the Claude desktop app (chat or Cowork).

## Install in Claude Code

1. Install the plugin:

   ```
   /plugin install pitchit --marketplace PitchItAI/claude-plugin
   ```

   Or in two steps: `/plugin marketplace add PitchItAI/claude-plugin`, then `/plugin install pitchit@pitchit`.

2. Run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in. Your browser opens PitchIt's sign-in page: enter your email, then the code PitchIt emails you.

## Install in Claude desktop or Cowork

1. In the sidebar, open **Customize**, then **Plugins** (some versions show **Plugins** directly).
2. Choose **Add**, then **Add marketplace**, and enter `PitchItAI/claude-plugin`.
3. Select **pitchit** and choose **Install**.
4. Open the pitchit plugin, go to its **Connectors** tab, select PitchIt and connect it. Sign in on PitchIt's page: enter your email, then the code PitchIt emails you.

## Use in claude.ai

claude.ai has no plugins, so there you add the connector and the skills one by one.

1. In **Settings**, then **Connectors**, add a custom connector named PitchIt with the URL `https://api.pitchit.co.il/mcp`, and connect it. Sign in on PitchIt's page: enter your email, then the code PitchIt emails you.
2. Download the three skill zips (`pitchit-find-jobs.zip`, `pitchit-company-brief.zip`, `pitchit-my-applications.zip`) from the [latest release](https://github.com/PitchItAI/claude-plugin/releases/latest).
3. In **Settings**, then **Capabilities**, under **Skills**, upload each zip and turn it on. Upload all three: applying from a company brief hands over to `find-jobs`.

## Try it

- "Any new jobs for me?" (or `/pitchit:find-jobs`)
- "Brief me on <a company>."
- "Where do I stand?"

## Privacy

- The plugin stores nothing of its own. Everything lives in your PitchIt account.
- Claude never sees your sign-in code.
- Every change to PitchIt, applying included, waits for your yes, one change at a time.
- Your name and personal details are never put into a web search.

## License

The skills, scripts and docs in this repository are under the [MIT license](LICENSE). The license covers this repository only: the PitchIt service, its connector and your PitchIt account are under [PitchIt](https://pitchit.co.il)'s own terms.

## Releasing a change

Raise `version` in `plugins/pitchit/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` and the version badge at the top of this README with every change you release. `/plugin update` compares versions only: a new commit at the same version is not installed.

After the version change is on `main`, push a tag named `v` plus the version, for example `git tag v0.1.1 && git push origin v0.1.1`. The release workflow checks that the tag matches the plugin version, builds the claude.ai skill zips with `scripts/build-skill-zips.py`, and publishes them as a GitHub release.
