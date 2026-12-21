#!/bin/bash
# bash mac/installer.sh [--zip-only] /chemin/Oscar-IA.app [dossier-de-sortie]
# Prépare un ZIP autonome et une image DMG en lecture seule.
# Le ZIP fonctionne aussi sur les machines de développement sans hdiutil.
# Le script ne modifie ni l’app source ni le dossier Applications.
set -euo pipefail
fail() { printf '%s\n' "$*" >&2; exit 1; }
zip_only=0
if [[ "${1:-}" == --zip-only ]]; then
    zip_only=1
    shift
fi
[[ $# -ge 1 && $# -le 2 ]] || fail "Usage : bash mac/installer.sh [--zip-only] /chemin/Oscar-IA.app [dossier-de-sortie]"
[[ $(uname -s) == Darwin ]] || fail "Cet outil nécessite macOS."
[[ -d "$1" && ! -L "$1" ]] || fail "Choisis le paquet Oscar-IA.app compilé."
app=$(cd "$1" && pwd -P)
[[ "$app" == *.app ]] || fail "Le chemin doit désigner un paquet .app."
plist="$app/Contents/Info.plist"
identifier=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$plist")
[[ "$identifier" == be.oscaria.desktop ]] || fail "L’installateur accepte uniquement la version de distribution d’Oscar IA."
[[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist")" == 2.0.0 &&
   "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$plist")" == 10 &&
   "$(/usr/libexec/PlistBuddy -c 'Print :OscarReleaseVersion' "$plist")" == 2.0.0-beta.10 ]] || fail "Version du paquet Oscar IA inattendue."
verify_application() {
    local package=$1 runtime="$1/Contents/Resources/runtime" entry
    for entry in "$package" "$package/Contents" "$package/Contents/MacOS" "$package/Contents/Resources" "$runtime"; do
        [[ -d "$entry" && ! -L "$entry" ]] || fail "Paquet incomplet ou dossier lié."
    done
    entry="$package/Contents/MacOS/OscarIA"
    [[ -f "$entry" && -x "$entry" && ! -L "$entry" ]] || fail "Exécutable Oscar IA manquant."
    /usr/bin/lipo "$entry" -verify_arch arm64
    /usr/bin/codesign --verify --strict --deep "$package"
    if [[ "$app" != "$package" ]]; then
        /usr/bin/cmp "$app/Contents/Resources/runtime/node" "$runtime/node"
        /usr/bin/cmp "$app/Contents/Resources/runtime/LICENSE" "$runtime/LICENSE"
        /usr/bin/cmp "$app/Contents/MacOS/OscarIA" "$entry"
    fi
    bash "$(dirname "$0")/check-runtime.sh" "$runtime"
}
verify_application "$app"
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
verify_application "$stage/Oscar-IA.app"
readme="$stage/LIRE-MOI - README - LEESMIJ.txt"
archs=$(/usr/bin/lipo -archs "$app/Contents/MacOS/OscarIA")
minimum=$(/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$plist")
version=$(/usr/libexec/PlistBuddy -c 'Print :OscarReleaseVersion' "$plist")
printf 'OSCAR IA  %s\nmacOS %s+   ·   %s\n\n' "$version" "$minimum" "$archs" > "$readme"
cat >> "$readme" <<'TEXT'
FRANÇAIS

1. Dans le Finder, ouvre Applications avec ⇧⌘A et glisse Oscar-IA.app
   dans ce dossier. Le DMG contient également un raccourci Applications.
2. Ouvre Oscar IA depuis Applications. Node.js est inclus dans Oscar.
3. Lance la démo pour essayer l’atelier sans clé API. Pour un vrai projet,
   choisis un dossier et configure les IA auxquelles tu veux confier le travail.

Les deux formats contiennent la même application avec une signature locale
et sans notarisation Apple. GitHub héberge les fichiers. Si macOS bloque
l’ouverture, arrête l’installation. Respecte les protections du système.

Une IA distante reçoit les informations que tu lui transmets. Ne partage
pas de données confidentielles sans autorisation.


ENGLISH

1. In Finder, press ⇧⌘A to open Applications. Drag Oscar-IA.app into it.
   The DMG also contains an Applications shortcut.
2. Open Oscar IA from Applications. Oscar includes its own Node.js runtime.
3. Try the demo without an API key. For a real project, choose a folder
   and configure the AI services you want to work with.

Both formats contain the same locally signed app without Apple notarization.
GitHub hosts the files. If macOS blocks launch, stop installation and
respect the system protections.

Remote AI services receive the information you send them. Only share
confidential information when you have permission to do so.


NEDERLANDS

1. Open de map Apps met ⇧⌘A in de Finder. Sleep Oscar-IA.app naar die map.
   De DMG bevat ook een snelkoppeling naar Apps.
2. Open Oscar IA vanuit de map Apps. Node.js is in Oscar inbegrepen.
3. Probeer de demo zonder API-sleutel. Kies voor een echt project een map
   en stel de AI-diensten in waarmee je wilt werken.

Beide bestanden bevatten dezelfde lokaal ondertekende app zonder notarisatie
door Apple. GitHub host de bestanden. Als macOS de app blokkeert, stop dan
de installatie en respecteer de systeembeveiliging.

Externe AI-diensten ontvangen de gegevens die je doorstuurt. Deel
vertrouwelijke informatie alleen als je daarvoor toestemming hebt.
TEXT

# The ZIP is a regular Finder folder. Keep the Applications shortcut only on
# the read-only disk image. Never run or re-sign the supplied application.
archives=("$base.zip")
if [[ "$zip_only" == 0 ]]; then archives+=("$base.dmg"); fi
for archive in "${archives[@]}"; do
    [[ ! -e "$out/$archive" && ! -L "$out/$archive" ]] || fail "Le fichier $archive existe déjà. Choisis un dossier de sortie vide."
done
/usr/bin/ditto -c -k --sequesterRsrc --keepParent "$stage" "$tmp/$base.zip"
/usr/bin/unzip -tq "$tmp/$base.zip" >&2
/usr/bin/ditto -x -k "$tmp/$base.zip" "$tmp/check"
copy="$tmp/check/Oscar IA"
/usr/bin/cmp "$readme" "$copy/$(basename "$readme")"
verify_application "$copy/Oscar-IA.app"
/usr/bin/codesign --display --verbose=2 "$copy/Oscar-IA.app" >&2

if [[ "$zip_only" == 0 ]]; then
    ln -s /Applications "$stage/Applications"
    /usr/bin/hdiutil create -volname 'Oscar IA' -srcfolder "$stage" \
        -fs HFS+ -format UDZO "$tmp/$base.dmg" >&2
    /usr/bin/hdiutil verify -nocache "$tmp/$base.dmg" >&2
fi
for archive in "${archives[@]}"; do
    mv -n "$tmp/$archive" "$out/$archive"
    [[ ! -e "$tmp/$archive" ]] || fail "Le fichier de destination existe déjà."
    printf '%s\n' "$out/$archive"
done
