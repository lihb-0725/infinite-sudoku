#!/usr/bin/env bash
# Run by .github/workflows/release.yml. Publishes the highest version in apk/ unless it is already released.
# Release notes come from apk/notes/v<version>.md.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(ls apk | sed -nE 's/^InfiniteSudoku-v([0-9]+(\.[0-9]+)+)\.apk$/\1/p' | sort -V | tail -1)
[ -n "$version" ] || { echo "No APK found in apk/"; exit 1; }
tag="v$version"
notes="apk/notes/$tag.md"
[ -f "$notes" ] || { echo "Missing release notes: $notes"; exit 1; }
if gh release view "$tag" >/dev/null 2>&1; then echo "$tag is already released"; exit 0; fi
gh release create "$tag" "apk/InfiniteSudoku-$tag.apk" --target "${GITHUB_SHA:?}" --latest \
  --title "Infinite Sudoku $version" --notes-file "$notes"
echo "Released $tag"
