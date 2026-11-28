#!/bin/sh
set -eu
project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
target=${1:-"$project_dir/upstream"}
commit=$(cat "$project_dir/UPSTREAM_COMMIT")
# Refuse to replace a working tree or silently build a different upstream revision.
if [ -e "$target" ]; then
  echo "Target already exists: $target" >&2
  exit 1
fi
git init -q "$target"
git -C "$target" remote add origin https://github.com/fhm84/sam.git
git -C "$target" fetch --depth=1 origin "$commit"
git -C "$target" checkout --detach -q FETCH_HEAD
test "$(git -C "$target" rev-parse HEAD)" = "$commit"
if [ -s "$project_dir/patches/five-levels.patch" ]; then
  git -C "$target" apply --check "$project_dir/patches/five-levels.patch"
  git -C "$target" apply "$project_dir/patches/five-levels.patch"
fi
