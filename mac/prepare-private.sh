#!/bin/bash
# Local Mac preview. No install, download, account, global changes or publication.
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
unset OSCAR_NODE OSCAR_NODE_LICENSE OSCAR_LIGHT_PREVIEW OSCAR_PREVIEW NODE_OPTIONS NODE_PATH
fail(){ printf 'ARRÊT · %s\n' "$*" >&2; exit 1; }
[[ "$(uname -sm)" == 'Darwin arm64' ]] || fail 'Mac Apple Silicon requis.'
mode=--diagnostic
case "${1:-}" in
    --diagnostic|--test-node|--build) mode=$1; shift ;;
    -*) fail 'Option inconnue. Utilise --diagnostic, --test-node ou --build.' ;;
esac
[[ $# -le 1 && ${1:-} != -* ]] || fail 'Indique un seul mode puis une seule archive Node.js facultative.'
src=$(cd "$(dirname "$0")/.." && pwd -P)
release=node-v24.24.0-darwin-arm64
file=${1:-"$HOME/Documents/Skydive/$release.tar.xz"}
[[ -f "$file" && ! -L "$file" ]] || fail "Archive locale absente ou liée. Fichier attendu : $release.tar.xz"
# https://nodejs.org/en/blog/release/v24.24.0
sha=b44dda7ea8b483f634fc68905757ce3f75f20a52467d748a12dfc364eb605960
# Keep the temporary archive, extracted code and isolated profiles out of
# Documents, iCloud Drive and any caller-supplied working directory.
stage=$(/usr/bin/mktemp -d /tmp/.oscar-local.XXXXXXXX 2>/dev/null) || fail 'Création du dossier de test impossible.'
trap '/bin/rm -rf -- "$stage" 2>/dev/null || echo "Nettoyage temporaire incomplet." >&2' EXIT
/bin/cp "$file" "$stage/archive.tar.xz" 2>/dev/null || fail 'Lecture ou copie de l’archive impossible.'
cd "$stage"
printf 'macOS %s (%s) · %s · vérification locale sans Node système\n' "$(/usr/bin/sw_vers -productVersion)" "$(/usr/bin/sw_vers -buildVersion)" "$(uname -sm)"
printf '%s  archive.tar.xz\n' "$sha" | /usr/bin/shasum -a 256 -c - || fail 'SHA-256 différent. Aucune extraction.'
echo '1/5 · Archive officielle vérifiée. Extraction privée du moteur et de sa licence.'
/usr/bin/tar -xf archive.tar.xz "$release/bin/node" "$release/LICENSE"
export OSCAR_NODE="$stage/$release/bin/node" OSCAR_NODE_LICENSE="$stage/$release/LICENSE"
[[ -s "$OSCAR_NODE" && -x "$OSCAR_NODE" && ! -L "$OSCAR_NODE" && -s "$OSCAR_NODE_LICENSE" && ! -L "$OSCAR_NODE_LICENSE" ]] || fail 'Archive incomplète.'
# Keep the tool's error separate from its exit status. Never print the caller's archive path.
redact_paths(){ /usr/bin/sed -E 's#/(Users|Volumes|private|var|tmp)/[^:]*#<chemin local>#g'; }
check_signature(){
    local detail status
    printf 'Commande · /usr/bin/codesign --verify --strict --verbose=2'
    printf ' %q' "$@"
    printf '\n'
    if detail=$(/usr/bin/codesign --verify --strict --verbose=2 "$@" 2>&1); then
        printf 'codesign · sortie 0\n'
    else
        status=$?
        printf 'codesign · sortie %s\n' "$status" >&2
        printf '%s\n' "$detail" | redact_paths >&2
        return "$status"
    fi
}
apple_control(){
    if check_signature /usr/bin/true; then
        echo 'Témoin Apple accepté. La validation de Node reste indépendante.'
    else
        echo 'Le témoin Apple échoue aussi. Ce contexte ne permet pas de conclure sur l’origine du refus de Node.' >&2
        echo 'Rejouer --diagnostic dans Terminal sur le Mac. Si le refus persiste, conserver les deux erreurs pour le support Apple.' >&2
        return 1
    fi
}
echo '2/5 · Signature du moteur, avant toute exécution de Node.js.'
if ! check_signature "$release/bin/node"; then
    apple_control || fail 'Les deux contrôles échouent. Node.js n’a pas été lancé.'
    fail 'Signature du moteur non validée. Node.js n’a pas été lancé.'
fi
if ! check_signature -R='anchor apple generic and identifier "node" and certificate leaf[subject.OU] = "HX7739G8FX"' "$release/bin/node"; then
    apple_control || fail 'Identité et témoin non validés. Node.js n’a pas été lancé.'
    fail 'Identité du signataire non validée. Node.js n’a pas été lancé.'
fi
apple_control || fail 'Témoin non validé. Node.js n’a pas été lancé.'
if [[ $mode == --diagnostic ]]; then
    echo 'Diagnostic des signatures réussi. Aucun lancement de Node.js ni compilation.'
    exit 0
fi
if [[ $mode == --test-node ]]; then
    echo 'Test limité à la version du moteur vérifié. Aucun script JavaScript.'
    export PATH=/usr/bin:/bin
    if command -v node > /dev/null; then fail 'Node est encore accessible dans le PATH de test.'; fi
    /bin/mkdir "$stage/version-home" "$stage/version-tmp" 2>/dev/null || fail 'Profil temporaire indisponible.'
    version=$(/usr/bin/env -i HOME="$stage/version-home" TMPDIR="$stage/version-tmp" PATH=/usr/bin:/bin \
      "$OSCAR_NODE" --version </dev/null 2>/dev/null) || fail "Échec de node --version (sortie $?)."
    [[ $version == v24.24.0 ]] || fail 'Version du moteur inattendue.'
    echo 'Node.js v24.24.0 vérifié. Aucun lancement d’Oscar ni compilation.'
    exit 0
fi
[[ $mode == --build ]] || fail 'Compilation non demandée.'
(
echo '3/5 · Compilation du paquet privé. Aucun accès au trousseau de production.'
app="$stage/Oscar-IA-Apercu-v2b10.app"
OSCAR_PREVIEW=1 /bin/bash "$src/mac/build.sh" "$app"
archive="$stage/Oscar-IA-Prive-v2b10-macOS-arm64.zip"
/usr/bin/ditto -c -k --sequesterRsrc --keepParent "$app" "$archive"
/usr/bin/ditto -x -k "$archive" "$stage/extrait"
app="$stage/extrait/Oscar-IA-Apercu-v2b10.app"
bin="$app/Contents/Resources/runtime/node"
echo '4/5 · Contrôle de la copie décompressée.'
/usr/bin/codesign --verify --strict --deep --verbose=2 "$app"
/usr/bin/cmp "$OSCAR_NODE" "$bin"
/usr/bin/cmp "$OSCAR_NODE_LICENSE" "$app/Contents/Resources/runtime/LICENSE"
for file in bridge.mjs core.mjs second-brain-personal.mjs second-brain.mjs public/second-brain.js public/second-brain.css; do
    /usr/bin/cmp "$src/$file" "$app/Contents/Resources/$file"
done
/bin/bash "$src/mac/check-runtime.sh" "$app/Contents/Resources/runtime"
[[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Contents/Info.plist")" == be.oscaria.desktop.preview.v2b10 ]] || fail 'Identifiant inattendu.'
[[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$app/Contents/Info.plist")" == 10 ]] || fail 'Numéro de build inattendu.'
[[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")" == 2.0.0 ]] || fail 'Version macOS inattendue.'
[[ "$(/usr/libexec/PlistBuddy -c 'Print :OscarReleaseVersion' "$app/Contents/Info.plist")" == 2.0.0-beta.10 ]] || fail 'Version Oscar inattendue.'
echo '5/5 · Démarrage réel du pont puis tests des interfaces simulées.'
mkdir "$stage/home"
(
  export PATH=/usr/bin:/bin
  if command -v node > /dev/null; then fail 'Node est encore accessible dans le PATH de test.'; fi
  for test in embedded-start preview; do
    /usr/bin/env -i HOME="$stage/home" TMPDIR="$stage/home" PATH=/usr/bin:/bin "$bin" "$src/qa/$test.mjs" "$app" preview
  done
)
result=$(/usr/bin/mktemp -d "${src%/*}/Oscar-IA-Prive-v2b10.XXXXXXXX")
/bin/mv "$archive" "$result/"
(cd "$result" && /usr/bin/shasum -a 256 Oscar-IA-Prive-v2b10-macOS-arm64.zip > SHA256SUMS.txt)
printf 'Aperçu privé créé et testé à côté des sources dans %s\n' "${result##*/}"
echo 'Signature locale ad hoc. Aucune notarisation ni validation de Gatekeeper. Aucune publication.'
) 2>&1 | redact_paths
