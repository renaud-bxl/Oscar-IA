#!/bin/bash
# Build time only. Never executed on a user's first run.
set -euo pipefail
export PATH=/usr/bin:/bin
fail(){ printf 'Oscar IA · %s\n' "$*" >&2; exit 1; }
[[ $# == 1 && -d "$1" && ! -L "$1" ]] || fail "Runtime intégré absent."
bin="$1/node"
lic="$1/LICENSE"
[[ -f "$bin" && -x "$bin" && ! -L "$bin" && -f "$lic" && -s "$lic" && ! -L "$lic" ]] || fail "Exécutable ou licence Node.js absent."
/usr/bin/lipo "$bin" -verify_arch arm64
/usr/bin/codesign --verify --strict "$bin"
links=$(/usr/bin/otool -arch arm64 -L "$bin")
if ! printf '%s\n' "$links" | /usr/bin/awk 'NR>1 && NF && $1 !~ /^\/(System\/Library|usr\/lib)\// {exit 1}'; then
  fail "Node.js dépend de bibliothèques externes. Utiliser la distribution officielle autonome arm64."
fi
version=$(/usr/bin/env -i PATH=/usr/bin:/bin "$bin" --version)
[[ "$version" == v24.24.0 ]] || fail "Version du moteur inattendue."
