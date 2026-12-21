#!/bin/bash
# Lightweight Apple Silicon preview only. Never invoked by an installer.
# Official distribution and checksum https://nodejs.org/en/blog/release/v24.24.0
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin
export LC_ALL=C
release=node-v24.24.0-darwin-arm64
sha=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
[[ $# == 0 && "$HOME" == /* && "$HOME" != / ]] || exit 4
parent="$HOME/Library/Application Support/be.oscaria.desktop.preview.build4"
target="$parent/$release"
[[ ! -L "$parent" && ! -L "$target" ]] || exit 3
/bin/mkdir -p "$parent"
stage=$(/usr/bin/mktemp -d "$parent/.setup.XXXXXXXX")
trap '/bin/rm -rf -- "$stage"' EXIT
validate_archive(){
  [[ -f "$1" && ! -L "$1" && -s "$1" ]] || return 1
  local actual
  actual=$(/usr/bin/shasum -a 256 < "$1") || return 1
  [[ "${actual%% *}" == "$sha" ]]
}
verify(){
  local path="$1"
  [[ -d "$path" && ! -L "$path" && ! -L "$path/bin" && -s "$path/LICENSE" && ! -L "$path/LICENSE" &&
     -f "$path/bin/node" && -x "$path/bin/node" && ! -L "$path/bin/node" ]] || return 1
  /usr/bin/codesign --verify --strict "$path/bin/node" || return 1
  [[ "$(/usr/bin/env -i PATH=/usr/bin:/bin "$path/bin/node" --version)" == v24.24.0 ]]
}
if [[ -e "$target" ]]; then
  validate_archive "$target/distribution.tar.gz" || exit 3
  # The archive is pinned. Compare the installed bytes before any execution.
  [[ -f "$target/bin/node" && -f "$target/LICENSE" && ! -L "$target/bin" &&
     ! -L "$target/bin/node" && ! -L "$target/LICENSE" ]] || exit 3
  for entry in bin/node LICENSE; do
    /usr/bin/tar -xOzf "$target/distribution.tar.gz" "$release/$entry" |
      /usr/bin/cmp -s - "$target/$entry" || exit 3
  done
  verify "$target" || exit 3
  exit 0
fi
# No redirect, shell configuration, account, cookie or client-provided URL.
archive="$stage/node.tar.gz"
/usr/bin/curl -q -fsS --proto '=https' --connect-timeout 12 --max-time 180 --max-filesize 94371840 \
  --output "$archive" "https://nodejs.org/dist/v24.24.0/$release.tar.gz" || exit 2
validate_archive "$archive" || exit 3
/usr/bin/tar -xzf "$archive" -C "$stage" "$release/bin/node" "$release/LICENSE" || exit 3
verify "$stage/$release" || exit 3
/bin/mv "$archive" "$stage/$release/distribution.tar.gz"
# One winning installer only. No replacement of an existing runtime.
[[ ! -e "$target" && ! -L "$target" ]] || exit 4
/bin/mv -n "$stage/$release" "$parent/"
[[ ! -e "$stage/$release" ]] || exit 4
