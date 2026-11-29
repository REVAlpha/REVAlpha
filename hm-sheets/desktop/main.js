// HM Sheets desktop shell. Serves the built page from app://hm/ so storage,
// fetch() and WebAssembly (Python) behave like a normal website, offline.
const { app, BrowserWindow, Menu, protocol, ipcMain, shell, safeStorage, dialog } = require("electron");
const path = require("path");
const fs = require("fs");

const ROOT = path.join(__dirname, "app");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".zip": "application/zip", ".whl": "application/zip", ".tar": "application/x-tar" };

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
const stateFile = () => path.join(app.getPath("userData"), "window.json");
const keyFile = () => path.join(app.getPath("userData"), "claude-key.bin");

function readKey() {
  try {
    const buf = fs.readFileSync(keyFile());
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString("utf8");
  } catch (e) { return ""; }
}
function writeKey(k) {
  const f = keyFile();
  if (!k) { try { fs.unlinkSync(f); } catch (e) { /* none saved */ } return; }
  fs.writeFileSync(f, safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(k) : Buffer.from(k, "utf8"), { mode: 0o600 });
}

function serve(req) {
  const url = new URL(req.url);
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep)) return new Response("Forbidden", { status: 403 });
  try {
    const data = fs.readFileSync(file);
    return new Response(data, { headers: { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" } });
  } catch (e) { return new Response("Not found", { status: 404 }); }
}

function createWindow() {
  let st = {};
  try { st = JSON.parse(fs.readFileSync(stateFile(), "utf8")); } catch (e) { st = {}; }
  win = new BrowserWindow({
    width: st.width || 1440, height: st.height || 900, x: st.x, y: st.y,
    minWidth: 900, minHeight: 600, title: "HM Sheets", backgroundColor: "#f8fafc", show: false,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  if (st.maximized) win.maximize();
  win.once("ready-to-show", () => win.show());
  win.on("close", () => {
    try { fs.writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() })); } catch (e) { /* ignore */ }
  });
  // Links open in the system browser; the window itself never leaves the app.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:|^mailto:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://hm/")) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  // Exports: ask where to save, like any desktop app.
  win.webContents.session.on("will-download", (e, item) => {
    const p = dialog.showSaveDialogSync(win, { defaultPath: path.join(app.getPath("documents"), item.getFilename()) });
    if (p) item.setSavePath(p); else item.cancel();
  });
  win.loadURL("app://hm/index.html");
}

function keyWindow() {
  const w = new BrowserWindow({ parent: win, modal: true, width: 520, height: 330, resizable: false, minimizable: false, maximizable: false, title: "Claude API key", backgroundColor: "#ffffff",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true } });
  w.setMenu(null);
  w.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  w.loadURL("app://hm/key.html");
}

async function askClaude(prompt) {
  const key = readKey();
  if (!key) { const e = new Error("Add your Claude API key first: File menu → Claude API key."); e.code = "no_key"; throw e; }
  const Anthropic = require("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey: key, timeout: 60000, maxRetries: 2 });
  try {
    const res = await client.beta.messages.create({
      model: "claude-opus-5-5", max_tokens: 16000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      messages: [{ role: "user", content: prompt }],
    });
    if (res.stop_reason === "refusal") return { text: "" };
    return { text: res.content.filter((b) => b.type === "text").map((b) => b.text).join("") };
  } catch (err) {
    let e;
    if (err instanceof Anthropic.AuthenticationError) { e = new Error("Claude rejected the API key. Check it in File menu → Claude API key."); e.code = "bad_key"; }
    else if (err instanceof Anthropic.RateLimitError) { e = new Error("Too many requests just now. Wait a minute and try again."); e.code = "rate_limited"; }
    else if (err instanceof Anthropic.APIConnectionError) { e = new Error("Couldn't reach Claude. Check the internet connection."); e.code = "offline"; }
    else if (err instanceof Anthropic.APIError) { e = new Error("Claude returned an error (" + err.status + ")."); e.code = "api_error"; }
    else { e = new Error((err && err.message) || "Claude request failed."); }
    throw e;
  }
}

ipcMain.handle("hm:ask", async (_e, prompt) => {
  try { return { ok: true, ...(await askClaude(String(prompt || ""))) }; }
  catch (e) { return { ok: false, message: e.message, code: e.code || "error" }; }
});
ipcMain.handle("hm:hasKey", () => !!readKey());
ipcMain.handle("hm:setKey", (_e, k) => { writeKey(String(k || "").trim()); return true; });
ipcMain.handle("hm:closeKey", (e) => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.close(); return true; });
ipcMain.handle("hm:save", async (e, name, bytes) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  const safe = String(name).replace(/[\\/:*?"<>|]+/g, " ").trim() || "HM Sheets";
  const r = await dialog.showSaveDialog(w, { defaultPath: path.join(app.getPath("documents"), safe) });
  if (r.canceled || !r.filePath) return { ok: false, code: "declined" };
  try { fs.writeFileSync(r.filePath, Buffer.from(bytes)); return { ok: true, path: r.filePath }; }
  catch (err) { return { ok: false, code: "write_failed", message: err.message }; }
});
ipcMain.handle("hm:info", () => ({ version: app.getVersion(), platform: process.platform }));

function buildMenu() {
  const mac = process.platform === "darwin";
  // No undo/redo or other shortcuts here: the sheet handles Ctrl+Z, Ctrl+K and the rest itself.
  const template = [
    ...(mac ? [{ label: app.name, submenu: [{ role: "about" }, { type: "separator" }, { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" }, { role: "quit" }] }] : []),
    { label: "File", submenu: [
      { label: "Claude API key…", click: keyWindow },
      { type: "separator" },
      { label: "Open data folder", click: () => shell.openPath(app.getPath("userData")) },
      { type: "separator" },
      mac ? { role: "close" } : { role: "quit", label: "Exit" },
    ] },
    { label: "Edit", submenu: [{ role: "cut" }, { role: "copy" }, { role: "paste" }, { type: "separator" }, { role: "selectAll" }] },
    { label: "View", submenu: [{ role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }, { type: "separator" }, { label: "Reload", click: () => win && win.reload() }, { label: "Developer tools", click: () => win && win.webContents.toggleDevTools() }] },
    { label: "Help", submenu: [{ label: "Hospitality Minds website", click: () => shell.openExternal("https://hospitalityminds.com") }] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  protocol.handle("app", serve);
  buildMenu();
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
