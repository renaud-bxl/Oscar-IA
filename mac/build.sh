#!/bin/bash
# bash mac/build.sh [chemin/OSCAR-IA.app]
# macOS 13+, Node.js 22+ et outils de ligne de commande Xcode.
set -euo pipefail

src=$(cd "$(dirname "$0")/.." && pwd)
if [[ "$(basename "$(dirname "$src")")" == work && -d "$src/../../outputs" ]]; then
    default="$src/../../outputs/Oscar-IA.app"
else
    default="$src/Oscar-IA.app"
fi
dest=${1:-"$default"}
[[ "$dest" == *.app ]] || { echo "Le nom de destination doit se terminer par .app." >&2; exit 1; }
identifier=be.oscaria.desktop
if [[ -e "$dest" ]]; then
    previous=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$dest/Contents/Info.plist" 2>/dev/null || true)
    [[ ! -L "$dest" && "$previous" == "$identifier" ]] || { echo "Une autre application occupe cette destination." >&2; exit 1; }
fi
for file in bridge.mjs public/index.html; do
    [[ -s "$src/$file" ]] || { echo "Fichier source manquant : $file" >&2; exit 1; }
done
mkdir -p "$(dirname "$dest")"
tmp=$(mktemp -d "$(dirname "$dest")/.oscar.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
app="$tmp/Oscar-IA.app"
contents="$app/Contents"
resources="$contents/Resources"
mkdir -p "$resources" "$contents/MacOS"
swiftc -parse-as-library -swift-version 5 -target "$(uname -m)-apple-macosx13.0" -O \
    -module-cache-path "${TMPDIR:-/tmp}/oscar-modules" \
    "$src/mac/Main.swift" "$src/mac/Pilot.swift" "$src/mac/SecureKeys.swift" -o "$contents/MacOS/OscarIA"
export COPYFILE_DISABLE=1
cp "$src"/*.mjs "$src/ICONS-LICENSE.txt" "$resources/"
if [[ -n "${OSCAR_NODE:-}" && -x "$OSCAR_NODE" && -r "${OSCAR_NODE_LICENSE:-}" ]]; then
    mkdir -p "$resources/runtime"
    cp "$OSCAR_NODE" "$resources/runtime/node"
    cp "$OSCAR_NODE_LICENSE" "$resources/runtime/LICENSE"
    codesign --verify "$resources/runtime/node"
fi
cp -R "$src/public" "$resources/public"
cat > "$contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>fr</string>
  <key>NSRemovableVolumesUsageDescription</key><string>Lire les modèles IA ou le projet que tu choisis sur un disque externe. Read the models or project you choose on an external drive.</string>
  <key>NSMicrophoneUsageDescription</key><string>Dicter ton objectif de pilotage quand tu actives le micro.</string>
  <key>NSSpeechRecognitionUsageDescription</key><string>Transcrire ta dictée en objectif de pilotage.</string>
  <key>CFBundleName</key><string>Oscar IA</string>
  <key>CFBundleDisplayName</key><string>Oscar IA</string>
  <key>CFBundleIdentifier</key><string>be.oscaria.desktop</string>
  <key>CFBundleExecutable</key><string>OscarIA</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>CFBundleShortVersionString</key><string>0.1.0</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
  <key>NSSupportsAutomaticGraphicsSwitching</key><true/>
</dict>
</plist>
PLIST
if [[ -s "$src/mac/AppIcon.icns" ]]; then
    cp "$src/mac/AppIcon.icns" "$resources/"
    /usr/libexec/PlistBuddy -c 'Add :CFBundleIconFile string AppIcon.icns' "$contents/Info.plist"
fi
plutil -lint "$contents/Info.plist"
find "$resources" -name .DS_Store -delete
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict --verbose=2 "$app"
if [[ -e "$dest" ]]; then mv "$dest" "$tmp/old.app"; fi
mv "$app" "$dest"
echo "OSCAR IA compilé dans $dest"
