#!/usr/bin/env bash
# Builds the desktop app.
# Usage: ./build-desktop.sh stage|win|mac|linux|dir
#   stage  builds the page and fills app/ (index.html, key.html, pyodide/)
#   others stage first (skip with SKIP_STAGE=1 when app/ is already filled), then package.
set -euo pipefail
cd "$(dirname "$0")"
if [ "${SKIP_STAGE:-0}" != "1" ]; then
( cd .. && ./build.sh )
[ -d ../pyodide-dist ] || ( cd .. && ./tools/prepare-pyodide.sh )
rm -rf app && mkdir -p app
python3 - <<'PY'
body = open('../build/hm-sheets.html', encoding='utf-8').read()
shim = '''<script>
// Desktop: Claude runs through the app (your own API key); team features need claude.ai.
window.claude = { use: async function (name) {
  if (!window.hmDesktop) return null;
  if (name === "downloads") return { save: async function (o) {
    const d = o.data; let bytes;
    if (d instanceof Blob) bytes = new Uint8Array(await d.arrayBuffer());
    else if (d instanceof ArrayBuffer) bytes = new Uint8Array(d);
    else if (ArrayBuffer.isView(d)) bytes = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    else bytes = new TextEncoder().encode(String(d));
    const r = await window.hmDesktop.save(String(o.filename || "HM Sheets"), bytes);
    if (!r.ok) { const e = new Error(r.message || "Not saved"); e.code = r.code; throw e; }
    return r;
  } };
  if (name !== "sample") return null;
  return async function (prompt) {
    const r = await window.hmDesktop.ask(prompt);
    if (!r.ok) { const e = new Error(r.message); e.code = r.code; throw e; }
    return { text: r.text };
  };
} };
</script>'''
html = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<style>html,body{margin:0;height:100%;font:14px system-ui}</style>' + shim + '</head><body>' + body + '</body></html>')
open('app/index.html', 'w', encoding='utf-8').write(html)
PY
cp key.html app/
cp -r ../pyodide-dist app/pyodide
fi
[ "${1:-win}" = "stage" ] && exit 0
npm ci --no-audit --no-fund
case "${1:-win}" in
  win) npx electron-builder --win --x64 ;;
  mac) npx electron-builder --mac --x64 --arm64 ;;
  linux) npx electron-builder --linux AppImage ;;
  dir) npx electron-builder --dir ;;
esac
ls -la dist
