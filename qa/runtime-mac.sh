#!/bin/bash
# Non-distributable fixtures: all content is temporary, no network requests.
set -euo pipefail
export PATH=/usr/bin:/bin
export COPYFILE_DISABLE=1
cd "$(dirname "$0")/.."
root=$(/usr/bin/mktemp -d "${TMPDIR:-/tmp}/oscar-runtime-test.XXXXXXXX")
trap 'rm -rf -- "$root"' EXIT
export HOME="$root/Home Test"
mkdir "$HOME"
unset OSCAR_NODE OSCAR_NODE_LICENSE OSCAR_PREVIEW OSCAR_LIGHT_PREVIEW
reject() {
    if "$@" > "$root/negative.log" 2>&1; then
        printf 'Expected refusal: %s\n' "$1" >&2
        exit 1
    fi
}
reject bash mac/build.sh "$root/Incomplete.app"
[[ ! -e "$root/Incomplete.app" ]]
echo 'Production build rejects missing runtime'
# This executable answers a version query only. It has no JavaScript engine.
release=node-v24.24.0-darwin-arm64
mkdir -p "$root/$release/bin"
cat > "$root/stub.c" <<'STUB'
#include <stdio.h>
#include <string.h>
int main(int argc, char **argv){
  if (argc != 2 || strcmp(argv[1],"--version") != 0) return 7;
  puts("v24.24.0");
  return 0;
}
STUB
clang -arch arm64 -mmacosx-version-min=13.5 "$root/stub.c" -o "$root/$release/bin/node"
codesign --force --sign - --timestamp=none "$root/$release/bin/node"
printf 'FICTITIOUS QA FIXTURE — not a Node distribution\n' > "$root/$release/LICENSE"
/usr/bin/tar -czf "$root/fixture.tar.gz" -C "$root" "$release"
digest=$(shasum -a 256 < "$root/fixture.tar.gz" | cut -d' ' -f1)
# Use an isolated copy with a fixed local data source. Never execute the
# download instruction of the production script in this fixture.
awk -v d="$digest" '
/^sha=/ {print "sha=" d;next}
/^\/usr\/bin\/curl / {print "/bin/cp \"$HOME/../fixture.tar.gz\" \"$archive\" || exit 2";getline;next}
{print}
' mac/runtime-setup.sh > "$root/local.sh"
! grep -q '/usr/bin/curl' "$root/local.sh" || exit 1
bash -n "$root/local.sh"
target="$HOME/Library/Application Support/be.oscaria.desktop.preview.v2b10/$release"
cp "$root/fixture.tar.gz" "$root/valid"
printf 'bad file' > "$root/fixture.tar.gz"
reject bash "$root/local.sh"
[[ ! -e "$target" ]]
mv "$root/valid" "$root/fixture.tar.gz"
bash "$root/local.sh"
cmp "$root/$release/bin/node" "$target/bin/node"
cmp "$root/$release/LICENSE" "$target/LICENSE"
rm "$root/fixture.tar.gz"
bash "$root/local.sh"
printf 'damage' >> "$target/LICENSE"
reject bash "$root/local.sh"
cp "$root/$release/LICENSE" "$target/LICENSE"
printf 'damage' >> "$target/bin/node"
reject bash "$root/local.sh"
cp "$root/$release/bin/node" "$target/bin/node"
mv "$target/bin/node" "$target/bin/local"
ln -s local "$target/bin/node"
reject bash "$root/local.sh"
echo 'Light setup fixture passed: first installation, offline reuse and corrupt input, license, binary and symlink rejection'
app="$root/Test only.app"
OSCAR_NODE="$root/$release/bin/node" OSCAR_NODE_LICENSE="$root/$release/LICENSE" bash mac/build.sh "$app" > /dev/null
case "${1:-}" in
  '') bash mac/installer.sh --zip-only "$app" "$root/out" >/dev/null ;;
  --with-dmg)
    bash mac/installer.sh "$app" "$root/out" >/dev/null
    /usr/bin/hdiutil verify "$root/out/Oscar-IA-macOS.dmg" >/dev/null
    echo 'DMG creation and disk image verification passed (fixture only)' ;;
  *) exit 2 ;;
esac
ditto -x -k "$root/out/Oscar-IA-macOS.zip" "$root/unzipped"
trial="$root/unzipped/Oscar IA/Oscar-IA.app"
codesign --verify --strict --deep "$trial"
[[ ! -f "$trial/Contents/Resources/runtime-setup.sh" ]]
[[ ! -L "$root/unzipped/Oscar IA/Applications" ]]
[[ "$("$trial/Contents/Resources/runtime/node" --version)" == v24.24.0 ]]
cmp "$app/Contents/Resources/runtime/node" "$trial/Contents/Resources/runtime/node"
[[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$trial/Contents/Info.plist")" == be.oscaria.desktop ]]
[[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$trial/Contents/Info.plist")" == 10 ]]
[[ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$trial/Contents/Info.plist")" == 2.0.0 ]]
[[ "$(/usr/libexec/PlistBuddy -c 'Print :OscarReleaseVersion' "$trial/Contents/Info.plist")" == 2.0.0-beta.10 ]]
for file in bridge.mjs core.mjs second-brain-personal.mjs second-brain.mjs; do
  cmp "$file" "$trial/Contents/Resources/$file"
done
for file in app.js art.js second-brain.js second-brain.css style.css; do
  cmp "$trial/Contents/Resources/public/$file" "public/$file"
done
rm "$trial/Contents/Resources/runtime/LICENSE"
reject bash mac/installer.sh --zip-only "$trial" "$root/damaged"
echo 'ZIP packaging fixture passed. The version stub is not a real Node engine. Test bundle discarded.'
