#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"; then
    echo 'Installe Node.js 22+ LTS et relance le script. Install Node.js 22+ LTS and retry. https://nodejs.org/' >&2
    exit 1
fi
: "${HOME:?HOME required}"
dest="$HOME/.local/share/oscar-ia"
link="$HOME/.local/share/applications/oscar-ia.desktop"
if [ -e "$dest" ] || [ -L "$dest" ] || [ -e "$link" ] || [ -L "$link" ]; then
    echo 'Dossier ou raccourci existant. Aucun remplacement. Existing folder or shortcut left untouched.' >&2
    exit 1
fi
node --input-type=module - "$dest" "$link" <<'JS'
import fs from 'node:fs'
import path from 'node:path'
const [dest, link] = process.argv.slice(2)
if (!path.isAbsolute(dest) || /[\x00-\x1f"\x60$%\\]/.test(dest + process.execPath)) {
  console.error('Chemin incompatible avec le lanceur. Unsupported launcher path.')
  process.exit(1)
}
// The installer verifies the payload and creates a new, private application folder.
await import('./copy.mjs')
fs.mkdirSync(path.dirname(link), {recursive:true})
const desktop = [
  '[Desktop Entry]', 'Type=Application', 'Name=Oscar IA',
  'Comment=Local AI project workspace', 'Comment[fr]=Atelier local de projets IA',
  'Exec="' + process.execPath + '" --import ./portable-profile.mjs bridge.mjs --web',
  'Path=' + dest + '/app', 'Terminal=true', 'Categories=Development;',
  'Icon=' + dest + '/app/public/logo.svg', ''
].join('\n')
fs.writeFileSync(link, desktop, {flag:'wx',mode:0o700})
JS
printf '%s\n' 'Ouvre Oscar IA dans le menu des applications.' 'Open Oscar IA from the applications menu.' "$dest"
