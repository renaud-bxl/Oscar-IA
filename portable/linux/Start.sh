#!/bin/sh
set -eu
cd "$(dirname "$0")/app"
if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"; then
    echo 'Installe Node.js 22+ LTS. Install Node.js 22+ LTS. https://nodejs.org/' >&2
    exit 1
fi
exec node --import ./portable-profile.mjs bridge.mjs --web
