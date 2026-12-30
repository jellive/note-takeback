#!/usr/bin/env bash
# Looks for things that must not be published: in every version of every file, and in every commit message and author line.
# More patterns, one per line, can come from a file that stays outside this repository: SCAN_EXTRA=/path/to/patterns
set -euo pipefail
cd "$(dirname "$0")/.."

patterns=$(mktemp "${TMPDIR:-/tmp}/scan.XXXXXX")
hits=$(mktemp "${TMPDIR:-/tmp}/scan.XXXXXX")
list=$(mktemp "${TMPDIR:-/tmp}/scan.XXXXXX")
trap 'rm -f "$patterns" "$hits" "$list"' EXIT
cat > "$patterns" <<'LIST'
/(Users|home)/[a-z]
[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}
AKIA[0-9A-Z]{16}
gh[pousr]_[A-Za-z0-9]{36}
github_pat_[A-Za-z0-9_]{20,}
sk-[A-Za-z0-9_-]{20,}
AIza[0-9A-Za-z_-]{35}
xox[baprs]-[A-Za-z0-9-]{10,}
-----BEGIN [A-Z ]*PRIVATE KEY
LIST
if [ -n "${SCAN_EXTRA:-}" ]; then grep -v '^$' "$SCAN_EXTRA" >> "$patterns"; fi

# Addresses that belong in a public commit.
allowed='^(noreply@(anthropic|github)\.com|[0-9]+\+[A-Za-z0-9-]+@users\.noreply\.github\.com)$'

look() { # name: reads bytes from stdin
  { LC_ALL=C grep -aoiE -f "$patterns" || [ $? -eq 1 ]; } | { LC_ALL=C grep -avE "$allowed" || [ $? -eq 1 ]; } | sort -u | cut -c1-120 | sed "s|^|$1: |" >> "$hits"
}

# Lists go to a file first: a list that cannot be read must stop the scan, not shorten it.
git ls-files -z --cached --others --exclude-standard > "$list"
files=0
while IFS= read -r -d '' file; do
  look "$file" < "$file"
  files=$((files + 1))
done < "$list"

git rev-list --all --objects > "$list"
blobs=0
while read -r id path; do
  kind=$(git cat-file -t "$id") || { echo "scan: cannot read $id" >&2; exit 2; }
  [ "$kind" = blob ] || continue
  git cat-file blob "$id" | look "history ${id:0:8} $path"
  blobs=$((blobs + 1))
done < "$list"
git ls-files --cached --others --exclude-standard | look 'file name'
git log --all --name-only --format= | look 'file name in history'
git log --all --format='%an <%ae> %cn <%ce>%n%B' | look 'commit text'

if [ "$files" -eq 0 ]; then echo 'scan: no files were read' >&2; exit 2; fi
if [ -s "$hits" ]; then sort -u "$hits" >&2; exit 1; fi
echo "scan: clean ($files files, $blobs stored versions, $(git rev-list --all --count) commits)"
