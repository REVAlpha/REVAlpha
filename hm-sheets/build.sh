#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
cat src/00-imports.js src/01-engine.js src/02-data.js src/03-features.js src/04-ops.js src/05-ui.jsx src/06-panels.jsx src/065-workspace.jsx src/066-collab.js src/067-excel.jsx src/07-app.jsx > HMSheets.jsx
npx esbuild HMSheets.jsx --bundle --minify --format=iife --target=es2019 --define:process.env.NODE_ENV='"production"' --loader:.jsx=jsx --outfile=build/app.js --log-level=warning
npx tailwindcss -c tailwind.config.js -i src/styles.css -o build/app.css --minify 2>/dev/null
python3 - <<'PY'
js=open('build/app.js').read().replace('</script','<\\/script')
css=open('build/app.css').read()
head='''<title>HM Sheets</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&family=Manrope:wght@600;700;800&display=swap">
'''
html=head+'<style id="hm-css">'+css+'</style>\n<div id="root"></div>\n<script>'+js+'</script>\n'
open('build/hm-sheets.html','w').write(html)
print('html bytes', len(html))
PY
python3 - <<'PY'
body=open('build/hm-sheets.html').read()
open('build/test.html','w').write('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0;font:14px system-ui}</style><script>try{if(window.parent!==window&&window.parent.makeClaude){window.claude=window.parent.makeClaude(new URLSearchParams(location.search).get("u"));try{localStorage.clear()}catch(e){}}}catch(e){}</script></head><body>'+body+'</body></html>')
PY
