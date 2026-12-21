#!/bin/sh
set -eu
cd "$(/usr/bin/dirname "$0")"
for runtime in /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do
  if [ -x "$runtime" ]; then
    exec /usr/bin/env -i HOME="$HOME" PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin" "$runtime" bridge.mjs --web --simulation
  fi
done
echo "Node.js 22+ requis. Si Node est déjà disponible dans ton terminal, utilise dans ce dossier la commande indiquée dans CLIENTS-CLI.md."
exit 1
