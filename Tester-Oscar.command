#!/bin/bash
set -eu
# Finder and a plain invocation are diagnostic only. Only --build may package.
cd "$(/usr/bin/dirname "$0")"
if [[ $# == 0 ]]; then set -- --diagnostic; fi
exec /usr/bin/env -i HOME="$HOME" TMPDIR="${TMPDIR:-/tmp}" PATH=/usr/bin:/bin:/usr/sbin:/sbin /bin/bash mac/prepare-private.sh "$@"
