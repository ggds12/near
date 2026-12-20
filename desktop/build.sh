#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."
root="$(pwd -P)"
node="$(command -v node || true)"
if [[ "$node" != /* || ! -x "$node" ]]; then
  echo "An installed Node.js executable is required on PATH." >&2
  exit 1
fi
gh="$(command -v gh || true)"
search="${node%/*}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
if [[ "$gh" == /* ]]; then search="${gh%/*}:$search"; fi

tmp="$(mktemp -d "${TMPDIR:-/tmp}/near-build.XXXXXXXX")"
trap 'rm -rf "$tmp"' EXIT
app="$tmp/NEAR.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources" "$tmp/NEAR.iconset"
cp desktop/Info.plist "$app/Info.plist"
plutil -insert NEARProject -string "$root" "$app/Info.plist"
plutil -insert NEARNode -string "$node" "$app/Info.plist"
plutil -insert NEARPath -string "$search" "$app/Info.plist"

xcrun swiftc -O -target "$(uname -m)-apple-macosx13.0" \
  desktop/App.swift desktop/LocalServer.swift desktop/WebView.swift -o "$app/MacOS/NEAR"
xcrun swift desktop/Icon.swift public/near.svg "$tmp/NEAR.iconset"
iconutil -c icns "$tmp/NEAR.iconset" -o "$app/Resources/NEAR.icns"
codesign --force --sign - "$tmp/NEAR.app"
codesign --verify --strict "$tmp/NEAR.app"

# Outside dist because the web build empties that folder.
mkdir -p desktop/build
rm -rf desktop/build/NEAR.app
mv "$tmp/NEAR.app" desktop/build/
# Finder and the Dock keep the previous icon until the app is registered again.
touch desktop/build/NEAR.app
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister \
  -f "$root/desktop/build/NEAR.app" || true
echo "Built $root/desktop/build/NEAR.app"
