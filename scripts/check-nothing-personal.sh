#!/usr/bin/env bash
# Fails when the plugin's files carry personal details: emails, phone numbers,
# LinkedIn profile links, or any word from an optional private denylist kept
# outside the repo (PERSONAL_DENYLIST=path, one word or phrase per line).
set -uo pipefail
dir="${1:-plugins}"
found=0
# grep exits 0 on a match, 1 on none; anything else means the check did not run.
run() {
  grep -rnIE "$@" "$dir"
  local rc=$?
  if (( rc > 1 )); then echo "grep failed ($rc); the check did not run" >&2; exit 2; fi
  return $rc
}
check() {
  if run "$1"; then echo "personal detail ($2) found above" >&2; found=1; fi
}
check '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' 'email'
check '(\+972|\b05[0-9])[- ]?[0-9]{3}[- ]?[0-9]{4}' 'phone'
check 'linkedin\.com/in/' 'LinkedIn profile'
if [[ -n "${PERSONAL_DENYLIST:-}" && -f "$PERSONAL_DENYLIST" ]]; then
  while IFS= read -r word || [[ -n "$word" ]]; do
    word="${word%$'\r'}"
    [[ -z "$word" ]] && continue
    # Escape regex characters: -F with -i aborts in some grep builds.
    pattern=$(printf '%s' "$word" | sed 's/[][\.*^$+?(){}|/]/\\&/g')
    [[ -z "$pattern" ]] && { echo "could not escape denylist entry; the check did not run" >&2; exit 2; }
    if run -iw -e "$pattern"; then echo "denylisted word found above" >&2; found=1; fi
  done < "$PERSONAL_DENYLIST"
fi
exit $found
