#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

collect_table() {
  local now=$1
  shift
  local manifest module sources source pin latest dates published state
  printf '%s\n' '| Module | Source | Pin | Latest | State |' '|---|---|---|---|---|'

  for manifest in "$@"; do
    module=${manifest%/package.json}
    module=${module##*/}
    sources=$(jq -r '
      select(.scripts.generate != null)
      | (.devDependencies // {})
      | to_entries[]
      | select(.key != "eslint" and .key != "@eslint/js" and (.key | startswith("@superloomdev/") | not))
      | select(.value | test("^[0-9]"))
      | [.key, .value] | @tsv
    ' "$manifest") || return 1
    if [[ -z "$sources" ]]; then
      continue
    fi

    while IFS=$'\t' read -r source pin; do
      latest=$(npm view "$source" version) || return 1
      dates=$(npm view "$source" time --json) || return 1
      # Remove fractional seconds for jq versions that require whole seconds.
      if ! published=$(jq -er --arg latest "$latest" '
        if type == "array" then .[0] else . end
        | .[$latest] | sub("\\.[0-9]+Z$"; "Z") | fromdateiso8601
      ' <<< "$dates"); then
        printf 'Cannot find a publication date for %s@%s\n' "$source" "$latest" >&2
        return 1
      fi

      if [[ "$latest" == "$pin" ]]; then
        state=current
      elif (( now - published > 7 * 24 * 60 * 60 )); then
        state=behind
      else
        state='too new'
      fi
      printf '| %s | %s | %s | %s | %s |\n' "$module" "$source" "$pin" "$latest" "$state"
    done <<< "$sources"
  done
}

selftest() (
  local temp table
  temp=$(mktemp -d) || return 1
  trap 'rm -r -- "$temp"' EXIT
  mkdir "$temp/first" "$temp/second" || return 1
  cat > "$temp/first/package.json" <<'JSON' || return 1
{"scripts":{"generate":"fixture"},"devDependencies":{"fixture-old":"1.0.0","fixture-range":"^1.0.0","eslint":"1.0.0","@eslint/js":"1.0.0","@superloomdev/fixture":"1.0.0"}}
JSON
  cat > "$temp/second/package.json" <<'JSON' || return 1
{"scripts":{"generate":"fixture"},"devDependencies":{"fixture-current":"2.0.0","fixture-new":"1.0.0"}}
JSON

  # Stub only the expected registry calls. All other lookups fail offline.
  npm() {
    case "$*" in
      'view fixture-old version'|'view fixture-current version'|'view fixture-new version')
        printf '%s\n' '2.0.0' ;;
      'view fixture-old time --json'|'view fixture-current time --json')
        printf '%s\n' '{"2.0.0":"2025-01-01T00:00:00.123Z"}' ;;
      'view fixture-new time --json')
        printf '%s\n' '[{"2.0.0":"2025-01-02T00:00:00.000Z"}]' ;;
      *) return 1 ;;
    esac
  }

  # 2025-01-09 UTC: the newest fixture is exactly seven days old.
  table=$(collect_table 1736380800 "$temp/first/package.json" "$temp/second/package.json") || return 1
  [[ "$table" == '| Module | Source | Pin | Latest | State |
|---|---|---|---|---|
| first | fixture-old | 1.0.0 | 2.0.0 | behind |
| second | fixture-current | 2.0.0 | 2.0.0 | current |
| second | fixture-new | 1.0.0 | 2.0.0 | too new |' ]]
)

if [[ ${1-} == selftest ]]; then
  if selftest; then
    printf '%s\n' 'SELFTEST: PASS'
    exit 0
  fi
  printf '%s\n' 'SELFTEST: FAIL' >&2
  exit 1
fi

table=$(collect_table "$(jq -n 'now | floor')" src/helper-modules-*/js-*/package.json) || exit 1
printf '%s\n' "$table"
if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
  printf '%s\n' "$table" >> "$GITHUB_STEP_SUMMARY"
fi

if [[ ${1-} == --issue && $table == *'| behind |'* ]]; then
  title='Data sources: a newer version is available'
  issue=$(gh issue list --state open --search "$title in:title" --json number,title \
    | jq -r --arg title "$title" 'map(select(.title == $title)) | .[0].number // empty')
  if [[ -n "$issue" ]]; then
    gh issue comment "$issue" --body "$table"
  else
    gh issue create --title "$title" --body "$table"
  fi
fi
