# PitchIt for Claude

Find what's new for you, judge whether it's worth it, and keep your applications up to date, all by talking.

The `pitchit` plugin connects Claude to your [PitchIt](https://pitchit.co.il) account. It has three skills:

- **find-jobs:** the open jobs on PitchIt that best match your CV, from the last 30 days, ten at a time, each with how long it has been open, why it fits, and where to apply. For most jobs PitchIt applies to, it can send your CV there for you once you say yes to that job.
- **company-brief:** a short brief on any company, in the same sections every time, with its sources, so you can compare companies and decide. With Claude in Chrome connected, it then offers to look on your LinkedIn for people you know there.
- **my-applications:** where you stand with the jobs you applied to, and updates from plain speech, such as "I have a tech interview at X on Tuesday".

## What you need

- A PitchIt account. Signing in through the plugin creates one: enter your email, then the code PitchIt emails you.
- Claude Code, or the Claude desktop app (chat or Cowork).
- While this repository is private, your GitHub account needs access to it.

## Install in Claude Code

1. Install the plugin:

   ```
   /plugin install pitchit --marketplace PitchItAI/claude-plugin
   ```

   Or in two steps: `/plugin marketplace add PitchItAI/claude-plugin`, then `/plugin install pitchit@pitchit`.

   While the repository is private, Claude Code uses the GitHub sign-in already on your machine (for example `gh auth login`).
2. Run `/mcp`, choose `plugin:pitchit:pitchit`, and sign in. Your browser opens PitchIt's sign-in page: enter your email, then the code PitchIt emails you.

## Install in Claude desktop or Cowork

1. In the sidebar, open **Customize**, then **Plugins** (some versions show **Plugins** directly).
2. Choose **Add**, then **Add marketplace**, and enter `PitchItAI/claude-plugin`. While the repository is private, connect your GitHub account when asked and give the Claude GitHub App access to it.
3. Select **pitchit** and choose **Install**.
4. Open the pitchit plugin, go to its **Connectors** tab, select PitchIt and connect it. Sign in on PitchIt's page: enter your email, then the code PitchIt emails you.

## Use in claude.ai

claude.ai has no plugins, so there you add the connector and the skills one by one.

1. In **Settings**, then **Connectors**, add a custom connector named PitchIt with the URL `https://api.pitchit.co.il/mcp`, and connect it. Sign in on PitchIt's page: enter your email, then the code PitchIt emails you.
2. Build the three skill zips: from a copy of this repository, run `python3 scripts/build-skill-zips.py` (`python` on Windows). It writes `pitchit-find-jobs.zip`, `pitchit-company-brief.zip` and `pitchit-my-applications.zip` to `dist/`.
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

## Releasing a change

Raise `version` in both `plugins/pitchit/.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` with every change you release. `/plugin update` compares versions only: a new commit at the same version is not installed.
