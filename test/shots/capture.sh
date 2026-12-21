#!/bin/sh
# Render the plugin in headless Chrome and save screenshots.
#   test/shots/capture.sh [scenario[:theme[:lang]] ...]
# The first run downloads React 18.3.1 UMD from npm and copies DSH's theme CSS from the installed
# app into test/shots/work/ (ignored by git). Output goes to test/shots/out/. A throwaway Chrome
# profile is used. Motion is reduced so no screenshot lands in the middle of a fade.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
work="$here/work"
out="$here/out"
theme_dir="/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/src/styles"
electron="/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$work" "$out"
for pkg in react react-dom; do
  if [ ! -d "$work/$pkg" ]; then
    curl -sfL "https://registry.npmjs.org/$pkg/-/$pkg-18.3.1.tgz" -o "$work/$pkg.tgz"
    mkdir "$work/$pkg" && tar -xzf "$work/$pkg.tgz" -C "$work/$pkg" --strip-components=1 && rm "$work/$pkg.tgz"
  fi
done
# The theme CSS sits inside app.asar, which only the app's own runtime can read.
ELECTRON_RUN_AS_NODE=1 "$electron" -e "
const fs = require('fs')
for (const f of ['base.css', 'design-platform.css', 'gradient-shadow-text.css', 'scrollbar.css', 'corner-shape.css']) fs.writeFileSync(process.argv[2] + '/' + f, fs.readFileSync(process.argv[1] + '/' + f))
" "$theme_dir" "$work"
cp "$here/harness.html" "$here/scenarios.js" "$here/../../client.js" "$work/"
[ $# -gt 0 ] || set -- menu manage empty discard menu:dark manage:dark menu:light:en manage:light:en narrow
profile=$(mktemp -d "${TMPDIR:-/tmp}/dqa-chrome.XXXX")
trap 'rm -rf "$profile"' EXIT
for spec in "$@"; do
  scenario=${spec%%:*}
  rest=${spec#"$scenario"}
  theme=$(printf '%s' "$rest" | cut -d: -f2)
  lang=$(printf '%s' "$rest" | cut -d: -f3)
  [ -n "$theme" ] || theme=light
  [ -n "$lang" ] || lang=zh
  width=$(grep -o "$scenario: { width: [0-9]*" "$work/scenarios.js" | grep -o '[0-9]*$' || echo 1000)
  height=$(grep -o "$scenario: { width: [0-9]*, height: [0-9]*" "$work/scenarios.js" | grep -o '[0-9]*$' || echo 720)
  file="$out/$scenario-$theme-$lang.png"
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --no-first-run --no-default-browser-check \
    --user-data-dir="$profile" --allow-file-access-from-files --force-device-scale-factor=2 --force-prefers-reduced-motion \
    --window-size="$width,$height" --virtual-time-budget=5000 \
    --screenshot="$file" "file://$work/harness.html?s=$scenario&theme=$theme&lang=$lang" >/dev/null 2>&1
  echo "$file"
done
