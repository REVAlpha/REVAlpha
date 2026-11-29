#!/usr/bin/env bash
# Rebuilds pyodide-dist/: Pyodide 0.26.4 core plus numpy/pandas, with .zip/.whl files
# stored as base64 text parts (artifacts don't serve .zip/.whl). Publish the folder as pyodide/.
set -euo pipefail
cd "$(dirname "$0")/.."
TMP=$(mktemp -d)
curl -sL https://github.com/pyodide/pyodide/releases/download/0.26.4/pyodide-0.26.4.tar.bz2 | tar -xjf - -C "$TMP" --wildcards \
  'pyodide/pyodide.js' 'pyodide/pyodide.asm.js' 'pyodide/pyodide.asm.wasm' 'pyodide/python_stdlib.zip' 'pyodide/pyodide-lock.json' \
  'pyodide/numpy-*.whl' 'pyodide/pandas-*.whl' 'pyodide/python_dateutil-*.whl' 'pyodide/pytz-*.whl' 'pyodide/six-*.whl'
rm -rf pyodide-dist && mkdir pyodide-dist
cp "$TMP"/pyodide/{pyodide.js,pyodide.asm.js,pyodide.asm.wasm,pyodide-lock.json} pyodide-dist/
python3 - "$TMP/pyodide" <<'PY'
import base64, os, sys, json
src = sys.argv[1]
names = {'python_stdlib.zip': 'python_stdlib.zip', 'numpy-1.26.4-cp312-cp312-pyodide_2024_0_wasm32.whl': 'numpy.whl', 'pandas-2.2.0-cp312-cp312-pyodide_2024_0_wasm32.whl': 'pandas.whl', 'python_dateutil-2.9.0.post0-py2.py3-none-any.whl': 'dateutil.whl', 'pytz-2024.1-py2.py3-none-any.whl': 'pytz.whl', 'six-1.16.0-py2.py3-none-any.whl': 'six.whl'}
manifest = {}
for name, short in names.items():
    b = base64.b64encode(open(os.path.join(src, name), 'rb').read()).decode(); parts = []
    for i in range(0, len(b), 10_000_000):
        fn = f'{short}.b64.{len(parts) + 1}.txt'; open(os.path.join('pyodide-dist', fn), 'w').write(b[i:i + 10_000_000]); parts.append(fn)
    manifest[name] = parts
open('pyodide-dist/manifest.json', 'w').write(json.dumps(manifest))
print(json.dumps(manifest))
PY
rm -rf "$TMP"
