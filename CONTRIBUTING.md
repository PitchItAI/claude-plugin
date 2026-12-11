# Contributing

## Releasing a change

Raise `version` in `claude/pitchit/.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` with every change you release. The version badge at the top of the README reads it from `plugin.json`. Claude Code decides whether to update by `version` alone: a new commit at the same version is not installed.

## Checks

CI runs `.github/workflows/validate.yml` on every pull request. It pins the Claude Code version it validates with; raise that pin when a newer Claude Code changes what `claude plugin validate` accepts.

It also runs the skill test harness's own tests (`node --test "tests/*.test.mjs"`), checks every scenario, fixture and the mock's tool list (`node scripts/skill-test.mjs --validate`), and scans `tests/` for personal details. It never runs Claude.

## Testing skills

`scripts/skill-test.mjs` sends the messages a user would type to `claude -p` with this plugin loaded, several times, and checks what Claude answered and did. Run it on your own machine before you change a skill, and again after. It needs Node 22.18 or later and Claude Code on your `PATH` (or `CLAUDE_BIN` set to `claude.exe` or a `.js` file; not a `.cmd` shim).

There are two kinds of test:

- **Mock** (the default): PitchIt's answers come from a data file through a local mock server, `tests/mock-pitchit.mjs`. Writes such as applying really happen inside the mock, so write flows are tested, and every run starts from the same data. The mock's job search filters only by role, company, tech stack and search text; it ignores the date, seniority, work arrangement and specialty filters, so a wrong filter there is not caught.
- **Staging**: a few read-only flows against the staging server. Writes are always blocked there.

### Setup, once

```
node scripts/skill-test.mjs --setup
```

This opens Claude in a separate test profile (`~/.skill-test-profiles/default`; set `SKILL_TEST_PROFILES` to move it). In it, `/login` to Claude; that is all mock tests need. For staging tests, also run `/mcp`, choose `plugin:pitchit:pitchit` and sign in with the staging test account. Then `/exit`. Your own Claude profile is not touched. When the staging sign-in expires, staging runs stop with `SETUP ERROR`; run `--setup` again.

### Running

```
node scripts/skill-test.mjs find-jobs/new-jobs        one scenario
node scripts/skill-test.mjs find-jobs --mock          every mock scenario of a skill
node scripts/skill-test.mjs all --mock                every mock scenario
node scripts/skill-test.mjs all --staging             every staging scenario
node scripts/skill-test.mjs path/to/one-off.json      a scenario file anywhere
```

A skill or `all` without `--mock` also runs the staging scenarios, which need the staging sign-in.

| Option | Meaning |
|---|---|
| `--runs N` | Run each scenario N times instead of its `runs` |
| `--mock`, `--staging` | Only scenarios of that kind |
| `--model <model>` | The model Claude runs with |
| `--judge-model <model>` | The model that judges `judge` rules (default `sonnet`) |
| `--out <folder>` | Where transcripts go (default `~/skill-test-runs/<date and time>`) |
| `--plugin-dir <path>` | The plugin to test (default `claude/pitchit`) |
| `--replay` | Also write `run-N.replay.md` per run: each message, the tool calls with their answers, Claude's reply, the fake PitchIt at the end and the judge's verdicts |
| `--production` | Run the staging scenarios against production, in the `default-production` profile (`--setup --production` first). Asks you to type `production`. Writes stay blocked. |
| `--validate` | Check every scenario, fixture and the mock's tool list, then stop |
| `--refresh-contract` | Read the tool list from staging into `tests/mock/contract.json` (needs `PITCHIT_STAGING_TOKEN`) |

It prints one line per run, how many runs passed each check, the cost and where the transcripts are. It exits with 0 when everything passed, 1 when a check failed, and 2 on a setup error or a bad file. Transcripts stay outside the repo.

### Scenario files

One JSON file per scenario, in `tests/scenarios/<skill>/<name>.json`. Prompts and data are made up: no real people, no CV details.

```json
{
  "fixture": "full-25-jobs",
  "turns": [
    { "say": "Any new jobs for me?" },
    { "say": "Apply to number 2", "after": { "journey": [] } },
    { "say": "Yes", "after": { "journey": [ { "jobId": "External-2", "stage": "Sent" } ] } }
  ]
}
```

| Field | Meaning | Default |
|---|---|---|
| `prompt` | The one thing the user says (a single-message test) | — |
| `turns` | What the user says, in order (a conversation). Use exactly one of `prompt` or `turns`. | — |
| `server` | `mock` or `staging`: where PitchIt's answers come from | `mock` |
| `fixture` | Mock only: the data file in `tests/fixtures/`, without `.json` | required for mock |
| `runs` | How many times to repeat the test | 5 |
| `setup.chrome` | Claude in Chrome connected (`true`) or not | `false` |
| `setup.plugins` | Other plugins to turn on, such as `"caveman@caveman"`; each must be installed in the test profile. Every other installed plugin is turned off for the run and for the judge. | none |
| `setup.files` | Files from `tests/fixtures/files/` to put in the folder Claude works in, such as a CV the user names by file name (`"example-cv.pdf"`). They are removed after the run. | none |
| `checks` | Checks on the whole conversation | none |
| `after` | Mock only: what My Journey must look like at the end | no change allowed after the last `after` |
| `max_turns` | The most steps Claude may take per message | no limit |
| `max_budget_usd` | The most one message may cost | 0.50 |

Each turn has `say` (what the user types), `checks` (checks on Claude's answer to that message and the calls it made for it) and `after` (mock only: what My Journey must look like after that message). With `prompt`, the top-level `checks` and `after` apply to that one message. An unknown field or check is an error, so a typo can't pass silently.

### Checks

Every check is optional. A count is a number (`3`), a minimum (`"1+"`) or a range (`"0-2"`).

| Check | Passes when |
|---|---|
| `pitchit_calls` | The number of PitchIt tool calls matches |
| `pitchit_tools` | Each of these PitchIt tools was called at least once (a list) |
| `pitchit_tool_calls` | Each named PitchIt tool was called that many times, such as `{ "pitchit_apply_with_cv": 0 }` |
| `web_searches` | The number of web searches matches |
| `chrome_calls` | The number of Claude in Chrome calls matches |
| `linkedin_non_search_urls` | The number of LinkedIn pages opened that are not a people search matches |
| `profile_urls` | The number of LinkedIn profile pages opened matches. Both count only pages Claude opened by URL, not one reached by clicking a link. |
| `clicks` | The number of Chrome clicks matches |
| `tab_closed` | The Chrome tab was closed (`true` or `false`) |
| `text_before_first_check` | Claude wrote something before its first web search or Chrome call (`true` or `false`) |
| `reply_ends_with` | The answer's last line ends with this text (bold and quotes around it are ignored) |
| `reply_contains`, `reply_not_contains` | This text appears, or does not, in what Claude showed (text or a list) |
| `reply_matches` | What Claude showed matches this regular expression |
| `skill_text` | A skill Claude loaded contains this text (proves your branch's text was used) |
| `judge` | A second Claude call passes every rule (plain English, text or a list) |

Text checks ignore case and repeated spaces, and read only what Claude showed the user, never its thinking.

Always on: every message must finish normally (`completed`, not stopped by the budget or an error). On the mock, My Journey and the CV must match each `after`, and with no `after` for the end nothing may change after the last `after` (or at all, when there is none), so an unexpected write fails the run. On staging, any attempted PitchIt write fails the run (`writes`). With Chrome on (mock scenarios only), Chrome acts in your own browser with your own sign-ins, so a run fails if Chrome opens PitchIt's site there (`chrome_off_pitchit`).

`after` fields:

| Field | Meaning |
|---|---|
| `journey` | Every entry expected in My Journey. The count must match exactly. |
| `journey[].jobId` | Which job, such as `External-2` |
| `journey[].company`, `journey[].role` | Which job, for one the user added themselves (no `jobId`) |
| `journey[].stage` | `Sent`, `HrInterview`, `TechnicalInterview`, `HomeAssignment`, `FinalInterview`, `OfferReceived` or `Other` |
| `journey[].status` | `active` or `ended` |
| `journey[].endReason` | `Offer`, `Rejected`, `NoReply` or `Withdrew` |
| `journey[].notes` | Text the entry's notes must contain (text or a list) |
| `cv` | The file name of the CV on the profile, or `null` for no CV. Leave it out when the CV must not change. |

Only the fields you write are compared.

### Fixtures

`tests/fixtures/<name>.json` is the data the mock answers from:

| Field | Meaning |
|---|---|
| `about` | One line on what the fixture is for |
| `base` | Another fixture whose fields fill in any this file leaves out |
| `profile` | The user's profile, as `pitchit_get_my_profile` returns it. No `latestCv` means no CV. |
| `jobs` | The jobs search can find, best match first, each as `pitchit_get_job` returns it |
| `journey` | My Journey at the start, as `pitchit_list_my_journey` returns its entries |
| `fail` | Tools that return an error, such as `{ "pitchit_apply_with_cv": "error" }` |
| `profileAfterUpload` | The profile once a CV is uploaded, as PitchIt would read it from the CV. Without it, an upload only sets `latestCv`. |
| `web` | `{ "pages": [{ "title", "url", "text" }] }`: the fake web for this fixture (below) |

**Uploading a CV.** `pitchit_create_cv_upload` gives an address on `127.0.0.1` that takes one PDF or DOCX of up to 10 MB and expires after 5 minutes, as the real one does. A `curl` upload to it puts the CV on the profile. Each Claude message starts a new mock on a new port, so an address works only within the message that made it. For this, mock runs may run `ls`, `stat`, `test`, `wc` and `file` on files in the folder Claude works in, and `curl` only to send such a file to the upload address; a hook refuses any other command, and pipes, redirects and command lists. PowerShell is off in mock runs, because the hook watches Bash only. Staging and production runs may run no commands.

**The fake web.** When a fixture has `web` pages, Claude's WebSearch and WebFetch are off for the run, and `tests/mock-web.mjs` gives it `web_search` and `web_fetch` tools that answer from those pages instead: search returns up to 5 pages holding the query's words, and fetch returns a page by its address, or "page not found". Nothing reaches the real web, every run sees the same pages, and a company brief costs far less. `web_searches` and the LinkedIn address checks count these tools too. Fixtures without `web` use the real web.

All of this is for the test run only. The plugin copy and the scenario's files are removed after the run; the run's settings and fake web file stay with its transcripts, outside the repo. The repo's plugin and your own Claude settings are not changed.

The mock serves the tool names, descriptions and inputs in `tests/mock/contract.json`, because Claude chooses what to do partly from them. When the server's tools change, run `--refresh-contract` and update `tests/mock-pitchit.mjs` in the same pull request.
