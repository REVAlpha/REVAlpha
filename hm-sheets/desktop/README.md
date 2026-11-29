# HM Sheets desktop

The same HM Sheets page, packaged with Electron as an app for Windows and Mac. It runs offline and keeps the workbook on the computer.

## Install

Download the installer from the repository's Releases page (the newest "HM Sheets desktop" release).

Windows: run `HM-Sheets-…-win-x64.exe`. The installer is not code-signed, so Windows SmartScreen shows "Windows protected your PC". Click "More info", then "Run anyway".

Mac: open the `.dmg` that matches the Mac (`arm64` for Apple silicon, M1 or newer; `x64` for Intel) and drag HM Sheets to Applications. The app is not notarised, so the first launch is blocked. Open System Settings → Privacy & Security, click "Open Anyway" next to HM Sheets, and confirm.

## Differences from the claude.ai version

- Copilot, AI autofill and AI Flash Fill need a Claude API key: File → Claude API key. The key is encrypted with the operating system's key store and only sent to api.anthropic.com. Without a key, Copilot answers with the local engine.
- The team workspace, voice dictation and @mention badges need claude.ai. The desktop app is single-user.
- Python in cells works offline; the Python files ship inside the app.
- Exports open a normal Save dialog.
- Data lives in the app's data folder (File → Open data folder). Uninstalling keeps it. Use File → JSON backup inside the sheet to move a workbook between computers.

## Build

`./build-desktop.sh win|mac|linux` builds the page, fills `app/` and packages the app into `dist/`. Building the Windows installer on Linux needs Wine, and the Mac build needs a Mac, so `.github/workflows/hm-sheets-desktop.yml` builds both on GitHub's Windows and Mac runners on every push to the branch and publishes them as a release.

`./build-desktop.sh dir` builds an unpacked app for the current OS, for testing (`npm start` also works once `app/` is filled).
