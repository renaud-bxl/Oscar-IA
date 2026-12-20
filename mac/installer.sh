#!/bin/bash
# bash mac/installer.sh /chemin/Oscar-IA.app [dossier-de-sortie]
# Prépare une image DMG en lecture seule. Si hdiutil est indisponible,
# ditto crée à la place une archive ZIP avec le même raccourci Applications.
# Le script ne modifie ni l’app source ni le dossier Applications.
set -euo pipefail
fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# -ge 1 && $# -le 2 ]] || fail "Usage : bash mac/installer.sh /chemin/Oscar-IA.app [dossier-de-sortie]"
[[ $(uname -s) == Darwin ]] || fail "Cet outil nécessite macOS."
[[ -d "$1" && ! -L "$1" ]] || fail "Choisis le paquet Oscar-IA.app compilé."
app=$(cd "$1" && pwd -P)
[[ "$app" == *.app ]] || fail "Le chemin doit désigner un paquet .app."
plist="$app/Contents/Info.plist"
identifier=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$plist")
[[ "$identifier" == be.oscaria.desktop && -x "$app/Contents/MacOS/OscarIA" ]] || fail "Cette application n’est pas Oscar IA."
/usr/bin/codesign --verify --strict "$app"
out=${2:-$(dirname "$app")}
# Do not create output files or temporary directories inside the signed .app.
check="$out"
while [[ ! -d "$check" ]]; do
    [[ ! -e "$check" && ! -L "$check" ]] || fail "Dossier de sortie invalide."
    check=$(dirname "$check")
done
[[ "$(cd "$check" && pwd -P)/" != "$app/"* ]] || fail "Choisis un dossier de sortie hors de l’application."
mkdir -p "$out"
out=$(cd "$out" && pwd -P)
[[ "$out/" != "$app/"* ]] || fail "Choisis un dossier de sortie hors de l’application."
tmp=$(mktemp -d "$out/.oscar-installer.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
base="Oscar-IA-macOS"
stage="$tmp/Oscar IA"
mkdir "$stage"
/usr/bin/ditto "$app" "$stage/Oscar-IA.app"
/usr/bin/codesign --verify --strict "$stage/Oscar-IA.app"
ln -s /Applications "$stage/Applications"
readme="$stage/LIRE-MOI - README - LEESMIJ.txt"
archs=$(/usr/bin/lipo -archs "$app/Contents/MacOS/OscarIA")
minimum=$(/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$plist")
version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist")
printf 'OSCAR IA  %s\nmacOS %s+   ·   %s\n\n' "$version" "$minimum" "$archs" > "$readme"
if [[ ! -x "$app/Contents/Resources/runtime/node" && ! -x "$app/Contents/Resources/node" && ! -x "$app/Contents/MacOS/node" && ! -x "$app/Contents/Resources/bin/node" ]]; then
    printf '%s\n\n' 'Node.js 22+   ·   https://nodejs.org/' >> "$readme"
fi
cat >> "$readme" <<'TEXT'
FRANÇAIS

1. Fais glisser Oscar-IA.app sur le raccourci Applications.
   Si le raccourci manque, ouvre Applications dans le Finder avec ⇧⌘A.
2. Ouvre Oscar IA depuis Applications. Si un message indique que Node.js
   est absent, installe la version LTS depuis nodejs.org puis relance Oscar.
3. Lance la démo pour essayer l’atelier sans clé API. Pour un vrai projet,
   choisis un dossier et configure les IA auxquelles tu veux confier le travail.

Une IA distante reçoit les informations que tu lui transmets. Ne partage
pas de données confidentielles sans autorisation.


ENGLISH

1. Drag Oscar-IA.app onto the Applications shortcut.
   If the shortcut is missing, press ⇧⌘A in Finder to open Applications.
2. Open Oscar IA from Applications. If asked for Node.js, install the LTS
   version from nodejs.org and reopen Oscar.
3. Try the demo without an API key. For a real project, choose a folder
   and configure the AI services you want to work with.

Remote AI services receive the information you send them. Only share
confidential information when you have permission to do so.


NEDERLANDS

1. Sleep Oscar-IA.app naar de snelkoppeling naar de map Apps.
   Ontbreekt de snelkoppeling? Druk in de Finder op ⇧⌘A om Apps te openen.
2. Open Oscar IA vanuit de map Apps. Vraagt Oscar om Node.js? Installeer
   dan de LTS-versie via nodejs.org en open Oscar opnieuw.
3. Probeer de demo zonder API-sleutel. Kies voor een echt project een map
   en stel de AI-diensten in waarmee je wilt werken.

Externe AI-diensten ontvangen de gegevens die je doorstuurt. Deel
vertrouwelijke informatie alleen als je daarvoor toestemming hebt.
TEXT

if /usr/bin/hdiutil create -quiet -volname 'Oscar IA' -srcfolder "$stage" \
      -fs HFS+ -format UDZO "$tmp/$base.dmg" >&2 &&
   /usr/bin/hdiutil verify -quiet -nocache "$tmp/$base.dmg" >&2; then
    archive="$base.dmg"
else
    printf '%s\n' 'DMG indisponible. Création du ZIP avec le raccourci Applications.' >&2
    archive="$base.zip"
    /usr/bin/ditto -c -k --sequesterRsrc --keepParent "$stage" "$tmp/$archive"
    /usr/bin/unzip -tq "$tmp/$archive" >&2
    /usr/bin/ditto -x -k "$tmp/$archive" "$tmp/check"
    copy="$tmp/check/Oscar IA"
    [[ -L "$copy/Applications" && $(readlink "$copy/Applications") == /Applications ]] || fail "Raccourci Applications absent de l’archive."
    cmp "$readme" "$copy/$(basename "$readme")"
    /usr/bin/codesign --verify --strict "$copy/Oscar-IA.app"
fi
[[ ! -e "$out/$archive" && ! -L "$out/$archive" ]] || fail "Le fichier $archive existe déjà. Choisis un dossier de sortie vide."
mv -n "$tmp/$archive" "$out/$archive"
[[ ! -e "$tmp/$archive" ]] || fail "Le fichier de destination existe déjà."
printf '%s\n' "$out/$archive"
