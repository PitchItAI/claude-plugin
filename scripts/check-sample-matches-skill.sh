#!/usr/bin/env bash
# Fails when the sample company brief in the README has drifted from the brief
# template in the company-brief skill: different section headings, or different
# labels on the FACTS lines. The sample is a private company, so it is compared
# with the template as written (a Funding line, not the public-company line).
set -uo pipefail
skill="${1:-claude/pitchit/skills/company-brief/SKILL.md}"
readme="${2:-README.md}"
for f in "$skill" "$readme"; do
  [[ -f "$f" ]] || { echo "missing $f; the check did not run" >&2; exit 2; }
done
# Print the first fenced block that follows the first line matching $2 in file $1.
block() {
  awk -v start="$2" '
    !seen && $0 ~ start { seen = 1; next }
    seen && /^```/ { if (inblock) exit; inblock = 1; next }
    inblock { print }
  ' "$1"
}
# From a brief on stdin: its section headings (lines in capitals) and the label
# of each FACTS line.
outline() {
  awk '
    /^[A-Z][A-Z ]+$/ { section = $0; print "section: " $0; next }
    section == "FACTS" && /^- [^:]+:/ { label = $0; sub(/^- /, "", label); sub(/:.*/, "", label); print "fact: " label }
  '
}
want=$(block "$skill" '^## Output' | outline)
got=$(block "$readme" 'Sample company brief' | outline)
[[ -n "$want" ]] || { echo "no brief template found in $skill; the check did not run" >&2; exit 2; }
[[ -n "$got" ]] || { echo "no sample brief found in $readme; the check did not run" >&2; exit 2; }
if ! diff <(printf '%s\n' "$want") <(printf '%s\n' "$got"); then
  echo "the README sample brief (>) does not match the skill's template (<)" >&2
  exit 1
fi
