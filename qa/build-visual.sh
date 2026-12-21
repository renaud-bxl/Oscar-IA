#!/bin/bash
# Compile only the synthetic visual fixture in a new folder. No app is opened.
set -eu
cd "$(dirname "$0")/.."
app="$1/Oscar-IA-Controle.app"
[ ! -e "$app" ] || exit 1
export COPYFILE_DISABLE=1
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp -R public "$app/Contents/Resources"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Oscar IA Contrôle V2 bêta 10</string>
<key>CFBundleIdentifier</key><string>be.oscaria.qa.visual.v2b10</string>
<key>CFBundleVersion</key><string>10</string>
<key>CFBundleShortVersionString</key><string>2.0.0</string>
<key>OscarReleaseVersion</key><string>2.0.0-beta.10</string>
<key>CFBundleExecutable</key><string>OscarControle</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
</dict></plist>
PLIST
swiftc -parse-as-library -swift-version 5 -target "$(uname -m)-apple-macosx13.0" -module-cache-path "${TMPDIR:-/tmp}/oscar-modules" qa/VisualCheck.swift -o "$app/Contents/MacOS/OscarControle"
codesign --sign - --timestamp=none "$app"
codesign --verify --strict "$app"
printf '%s\n' "$app"
