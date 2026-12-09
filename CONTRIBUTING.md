# Contributing

## Releasing a change

Raise `version` in `claude/pitchit/.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` with every change you release. The version badge at the top of the README reads it from `plugin.json`. Claude Code decides whether to update by `version` alone: a new commit at the same version is not installed.

## Checks

CI runs `.github/workflows/validate.yml` on every pull request. It pins the Claude Code version it validates with; raise that pin when a newer Claude Code changes what `claude plugin validate` accepts.
