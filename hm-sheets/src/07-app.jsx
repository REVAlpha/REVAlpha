/* =====================================================================
 * Section 7: the App — state, history, interactions, layout
 * ===================================================================== */
const STORE_KEY = "hmsheets.workbook.v2";
function fallbackCopy(text) {
  try { const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); document.body.removeChild(ta); return ok; } catch (e) { return false; }
}
function copyText(text) {
  try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true, () => fallbackCopy(text)); } catch (e) { /* use fallback */ }
  return Promise.resolve(fallbackCopy(text));
}
const capCache = {};
function getCap(name) {
  if (!capCache[name]) capCache[name] = (async () => { try { return window.claude && typeof window.claude.use === "function" ? await window.claude.use(name) : null; } catch (e) { return null; } })();
  return capCache[name];
}
function safeName(s) { return String(s || "HM Sheets").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "HM Sheets"; }

function App() {
  const [wb, setWb] = useState(() => { const saved = LS.get(STORE_KEY, null); return validWorkbook(saved) ? normalizeWorkbook(saved) : makeStarterWorkbook(); });
  const wbRef = useRef(wb);
  const hist = useRef({ past: [], future: [] });
  const [activeId, setActiveId] = useState(() => wb.activeSheet || wb.sheets[0].id);
  const [dark, setDark] = useState(() => { const s = LS.get("hmsheets.dark", null); if (typeof s === "boolean") return s; const t = document.documentElement.getAttribute("data-theme"); if (t === "dark") return true; if (t === "light") return false; try { return window.matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) { return false; } });
  const [customLogo, setCustomLogo] = useState(() => LS.get("hmsheets.logo", null));
  const [customWords, setCustomWordsState] = useState(() => LS.get("hmsheets.words", {}) || {});
  const [sel, setSel] = useState({ ar: 1, ac: 1, fr: 1, fc: 1 });
  const [edit, setEdit] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const [palette, setPalette] = useState(null);
  const [modal, setModal] = useState(null);
  const [menu, setMenu] = useState(null);
  const [xray, setXray] = useState(false);
  const [diffId, setDiffId] = useState(null);
  const [present, setPresent] = useState(false);
  const [chartDock, setChartDock] = useState(() => LS.get("hmsheets.dock", "side"));
  const [toasts, setToasts] = useState([]);
  const [fillPreview, setFillPreview] = useState(null);
  const [auditTick, setAuditTick] = useState(0);
  const [acIdx, setAcIdx] = useState(0); const [acOff, setAcOff] = useState(false);
  const [tabEdit, setTabEdit] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [saveState, setSaveState] = useState("saved");
  const [copilotTrigger, setCopilotTrigger] = useState(null);
  const [voice, setVoice] = useState({ kind: null, listening: false });
  const [rowPage, setRowPage] = useState(null);
  const autoMsgs = useRef([]);
  const [, setTick] = useState(0);

  const gridRef = useRef(null); const scrollRef = useRef(null); const barRef = useRef(null); const cellEdRef = useRef(null); const fileRef = useRef(null);
  const pendingEdit = useRef(false);
  const drag = useRef(null); const clip = useRef(null); const pendingScroll = useRef(true); const dictRef = useRef(null); const srRef = useRef(null);

  const sheet = wb.sheets.find((s) => s.id === activeId) || wb.sheets[0];
  useEffect(() => { if (!wb.sheets.find((s) => s.id === activeId)) setActiveId(wb.sheets[0].id); }, [wb.sheets, activeId]);
  useEffect(() => { setRowPage(null); }, [activeId]);
  // remember each sheet's scroll position, like Excel
  const scrollMem = useRef({}); const lastSheet = useRef(activeId);
  React.useLayoutEffect(() => {
    const sc = scrollRef.current; const prevId = lastSheet.current;
    if (prevId !== activeId) { if (sc) { scrollMem.current[prevId] = { t: sc.scrollTop, l: sc.scrollLeft }; const m = scrollMem.current[activeId] || { t: 0, l: 0 }; sc.scrollTop = m.t; sc.scrollLeft = m.l; sc.dispatchEvent(new Event("scroll")); } lastSheet.current = activeId; }
  }, [activeId]);

  /* ----- derived ----- */
  const [pyTick, setPyTick] = useState(0); const [pyStatus, setPyStatus] = useState("not started");
  useEffect(() => { const f = () => { setPyTick((t) => t + 1); setPyStatus(PY.status === "loading" ? "starting Python…" : PY.status === "packages" ? "loading pandas…" : PY.status === "error" ? "unavailable — " + (PY.error || "") : PY.status === "ready" ? "ready" : "not started"); }; PY.listeners.add(f); return () => PY.listeners.delete(f); }, []);
  const engine = useMemo(() => createEngine(wb), [wb.sheets, wb.names, pyTick]); // eslint-disable-line
  const comp = useMemo(() => ({ values: engine.lazyValues(sheet.id) }), [engine, sheet.id]);
  const needGraph = xray || drawer === "whatif";
  const graphRef = useRef({ key: null, g: null });
  const getGraph = () => { if (graphRef.current.key !== wb.sheets || graphRef.current.names !== wb.names) graphRef.current = { key: wb.sheets, names: wb.names, g: buildDependencyGraph(wb) }; return graphRef.current.g; };
  const graph = needGraph ? getGraph() : null;
  const cfMap = useMemo(() => evalCF(sheet, comp.values), [sheet, comp]);
  const activeView = (sheet.views || []).find((v) => v.id === sheet.activeView) || null;
  const needTbl = !!activeView || rowPage !== null || (modal && ["form", "automations", "aifill", "viewcfg"].includes(modal.type));
  const tbl = useMemo(() => (needTbl ? sheetTable(sheet, comp.values) : null), [needTbl, sheet, comp]);
  const rng = { r1: Math.min(sel.ar, sel.fr), r2: Math.max(sel.ar, sel.fr), c1: Math.min(sel.ac, sel.fc), c2: Math.max(sel.ac, sel.fc) };
  const activeAddr = A(sel.ar, sel.ac);
  const activeCell = sheet.cells[activeAddr];
  const activeRaw = activeCell ? activeCell.v ?? "" : "";
  const hidden = useMemo(() => {
    const h = new Set();
    for (const r of sheet.hiddenRows || []) h.add(r);
    for (const gr of sheet.groups || []) if (gr.collapsed) for (let r = gr.r1; r <= gr.r2; r++) h.add(r);
    if (sheet.tables && sheet.tables.length && sheet.slice) for (const r of computeTableHidden(sheet, comp.values)) h.add(r);
    const f = sheet.filter; const ur = f ? usedRange(sheet) : null; if (!f || !ur) return h.size ? h : null;
    for (let r = 1; r <= ur.r2; r++) {
      let isTotal = false; for (let c = 0; c <= ur.c2; c++) { const v = comp.values.get(A(r, c)); if (typeof v === "string" && /\btotal\b/i.test(v)) isTotal = true; }
      if (isTotal) continue;
      const v = comp.values.get(A(r, f.c)); const t = formatValue(v ?? null, ((sheet.cells[A(r, f.c)] || {}).s || {}).fmt).toLowerCase();
      const hit = f.op === "neq" ? t !== f.v.toLowerCase() : t === f.v.toLowerCase();
      if (!hit) h.add(r);
    }
    return h;
  }, [sheet, comp]);
  const hiddenCols = useMemo(() => (sheet.hiddenCols && sheet.hiddenCols.length ? new Set(sheet.hiddenCols) : null), [sheet.hiddenCols]);
  const tableMap = useMemo(() => ((sheet.tables || []).length ? buildTableMap(sheet) : null), [sheet.tables, sheet.slice]); // eslint-disable-line
  const [zoom, setZoom] = useState(() => LS.get("hmsheets.zoom", 1) || 1);
  useEffect(() => { LS.set("hmsheets.zoom", zoom); }, [zoom]);
  const [tfPop, setTfPop] = useState(null);
  const lockMap = useMemo(() => { const pr = sheet.protect || []; if (!pr.length) return null; const m = new Map(); for (const p0 of pr) { const g2 = parseRangeA1(p0.range); if (!g2 || (g2.r2 - g2.r1 + 1) * (g2.c2 - g2.c1 + 1) > 20000) continue; for (let r = g2.r1; r <= g2.r2; r++) for (let c = g2.c1; c <= g2.c2; c++) m.set(A(r, c), true); } return m; }, [sheet.protect]);
  const cmtMap = useMemo(() => { const th = sheet.comments || {}; const m = new Map(); for (const t of Object.values(th)) { if (!t || !t.addr || !t.msgs) continue; const msgs = Object.values(t.msgs).sort((a, b) => a.ts - b.ts); const last = msgs[msgs.length - 1]; const prevM = m.get(t.addr); if (prevM && prevM.open) continue; m.set(t.addr, { open: !t.resolved, tip: last ? "Comment — " + String(last.t).replace(MENTION_RE, "@…").slice(0, 140) : "Comment" }); } return m.size ? m : null; }, [sheet.comments]);
  const valOpts = useCallback((addr) => { const v = sheet.validation && sheet.validation[addr]; if (!v) return null; const list = validationList(v); if (list) return list; if (v.src) { const p0 = parseA1(addr); const res = engine.evalFormulaText(v.src, sheet.id); if (isErr(res)) return []; const seen = new Set(); const out = []; for (const x of flat(res)) { if (x === null || x === "" || isErr(x)) continue; const k = toStr(x); if (!seen.has(k)) { seen.add(k); out.push(k); } } void p0; return out; } return null; }, [sheet.validation, sheet.id, engine]);
  const snap = diffId ? wb.snapshots.find((s) => s.id === diffId) : null;
  const diffMap = useMemo(() => (snap ? diffSheet(snap.sheets.find((s) => s.id === sheet.id), sheet) : null), [snap, sheet]);
  const xrInfo = useMemo(() => {
    if (!xray) return null;
    const prec = precedentsOf(graph, sheet.id, sel.ar, sel.ac, 3); const deps = dependentsOf(graph, sheet.id, sel.ar, sel.ac, 4);
    const map = new Map(); const pre = sheet.id + "!";
    for (const [k, d] of deps) if (k.startsWith(pre)) { const [r, c] = k.slice(pre.length).split(",").map(Number); map.set(A(r, c), d === 1 ? "d1" : "d2"); }
    for (const [k, d] of prec.cells) if (k.startsWith(pre)) { const [r, c] = k.slice(pre.length).split(",").map(Number); map.set(A(r, c), d === 1 ? "p1" : "p2"); }
    map.set(activeAddr, "self");
    return { prec, deps, map };
  }, [xray, graph, sheet, sel.ar, sel.ac, activeAddr]);
  const editRefs = useMemo(() => {
    if (!edit || !isFormula(edit.text)) return [];
    const body = edit.text.slice(1); let toks; try { toks = tokenize(body); } catch (e) { return []; }
    const out = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.t === "ref") {
        if (toks[i + 1] && toks[i + 1].t === "colon" && toks[i + 2] && toks[i + 2].t === "ref") { const b = toks[i + 2]; out.push({ sheet: t.sheet, g: { r1: Math.min(t.r, b.r), c1: Math.min(t.c, b.c), r2: Math.max(t.r, b.r), c2: Math.max(t.c, b.c) }, text: body.slice(t.s, b.e) }); i += 2; }
        else out.push({ sheet: t.sheet, g: { r1: t.r, c1: t.c, r2: t.r, c2: t.c }, text: body.slice(t.s, t.e) });
      } else if (t.t === "name") {
        const key = Object.keys(wb.names).find((n) => n.toLowerCase() === t.v.toLowerCase());
        if (key) { const d = wb.names[key]; const g = parseRangeA1(d.ref); const sh = wb.sheets.find((s) => s.id === d.sheet); if (g && sh) out.push({ sheet: sh.name, g, text: key }); }
      }
    }
    return out.map((x, i) => ({ ...x, color: REF_COLORS[i % REF_COLORS.length] }));
  }, [edit && edit.text, wb.names, wb.sheets]);
  const hlMap = useMemo(() => {
    if (!editRefs.length) return null; const m = new Map();
    for (const x of editRefs) {
      if (x.sheet && x.sheet.toLowerCase() !== sheet.name.toLowerCase()) continue;
      const { r1, c1, r2, c2 } = x.g; if ((r2 - r1 + 1) * (c2 - c1 + 1) > 4000) continue;
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) m.set(A(r, c), { color: x.color, mask: (r === r1 ? 2 : 0) | (c === c2 ? 4 : 0) | (r === r2 ? 8 : 0) | (c === c1 ? 16 : 0) });
    }
    return m;
  }, [editRefs, sheet.name]);
  const suggestions = useMemo(() => {
    if (!edit || !isFormula(edit.text) || acOff) return [];
    const caret = edit.caret ?? edit.text.length; const before = edit.text.slice(0, caret);
    const sm = /([A-Za-z_][A-Za-z0-9_.]*)\[([^\[\]]*)$/.exec(before);
    if (sm) { const t = wb.sheets.flatMap((x) => (x.tables || []).map((tb) => ({ tb, sh: x }))).find((o) => o.tb.name.toLowerCase() === sm[1].toLowerCase()); if (!t) return []; const g2 = parseRangeA1(t.tb.range); const heads = []; for (let c = g2.c1; c <= g2.c2; c++) { const h = toStr((t.sh.cells[A(g2.r1, c)] || {}).v ?? ""); if (h) heads.push(h); } return [...heads, "#All", "#Data", "#Headers", ...(t.tb.totals ? ["#Totals"] : [])].filter((h) => h.toLowerCase().startsWith(sm[2].toLowerCase())).slice(0, 10).map((h) => ({ kind: "col", name: h, doc: "Column of " + t.tb.name })); }
    const m = /([A-Za-z_][A-Za-z0-9_.]*)$/.exec(before); if (!m || m[1].length < 1) return [];
    if (/[A-Za-z]{1,3}\d+$/.test(m[1])) return [];
    const p = m[1].toUpperCase();
    const fn = FUNC_NAMES.filter((f) => f.startsWith(p)).map((f) => ({ kind: "fn", name: f, doc: FUNC_DOCS[f] }));
    const nm = Object.keys(wb.names).filter((n) => n.toUpperCase().startsWith(p)).map((n) => ({ kind: wb.names[n].formula && /LAMBDA/i.test(wb.names[n].formula) ? "fn" : "name", name: n, doc: wb.names[n].desc || (wb.names[n].formula ? "Your function: " + wb.names[n].formula : "Named Variable") }));
    const tbls = wb.sheets.flatMap((x) => (x.tables || []).map((tb) => tb.name)).filter((n) => n.toUpperCase().startsWith(p)).map((n) => ({ kind: "table", name: n, doc: "Table" }));
    const list = [...nm, ...tbls, ...fn].slice(0, 8);
    if (list.length === 1 && list[0].name.toUpperCase() === p && list[0].kind === "name") return [];
    return list;
  }, [edit, acOff, wb.names]);
  const signature = useMemo(() => {
    if (!edit || !isFormula(edit.text)) return null;
    const before = edit.text.slice(0, edit.caret ?? edit.text.length); let depth = 0; let inStr = false;
    for (let i = before.length - 1; i >= 0; i--) { const ch = before[i]; if (ch === '"') inStr = !inStr; if (inStr) continue; if (ch === ")") depth++; else if (ch === "(") { if (depth === 0) { const m = /([A-Za-z_][A-Za-z0-9_.]*)\s*$/.exec(before.slice(0, i)); return m && FUNC_DOCS[m[1].toUpperCase()] ? FUNC_DOCS[m[1].toUpperCase()] : null; } depth--; } }
    return null;
  }, [edit]);
  const auditIssues = useMemo(() => (drawer === "audit" ? runAudit(wb, engine).map((x) => ({ ...x, sheetName: (wb.sheets.find((s) => s.id === x.sid) || {}).name })) : []), [drawer, engine, auditTick]); // eslint-disable-line
  const auditAt = useMemo(() => new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), [auditIssues]);

  /* ----- persistence ----- */
  const warnedBig = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => {
      let json; try { json = JSON.stringify({ ...wb, activeSheet: activeId }); } catch (e) { setSaveState("unsaved"); return; }
      if (json.length > 4500000) { setSaveState(teamRef.current.mode === "live" ? "saved" : "toolarge"); if (!warnedBig.current && teamRef.current.mode !== "live") { warnedBig.current = true; toast("This workbook is too large for browser auto-save. Use File → Export (.xlsx or .json) to keep your work.", "warn"); } return; }
      try { window.localStorage.setItem(STORE_KEY, json); setSaveState("saved"); } catch (e) { setSaveState("unsaved"); }
    }, 700); setSaveState("saving"); return () => clearTimeout(t);
  }, [wb, activeId]);
  useEffect(() => { LS.set("hmsheets.dark", dark); }, [dark]);
  useEffect(() => { LS.set("hmsheets.dock", chartDock); }, [chartDock]);
  const setCustomWords = (w) => { setCustomWordsState(w); LS.set("hmsheets.words", w); };
  const uploadLogo = (dataUrl) => { setCustomLogo(dataUrl); if (!LS.set("hmsheets.logo", dataUrl)) toast("Logo shown for this session. Browser storage is blocked, so it will not be remembered.", "warn"); else toast("Logo saved in this browser."); };

  /* ----- toasts ----- */
  const toast = useCallback((msg, tone) => { const id = uid(); setToasts((t) => [...t.slice(-3), { id, msg, tone }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3400); }, []);

  /* ----- history & commits ----- */
  // History holds deltas: undo restores only what that change touched, so teammates' edits survive.
  const collabRef = useRef(null); const roWarned = useRef(0);
  const [team, setTeam] = useState({ mode: "connecting", me: null, canWrite: true, isAdmin: true, pending: 0, peers: [], names: {} });
  const teamRef = useRef(team); teamRef.current = team;
  const syncOut = (prev, next, d) => { const c = collabRef.current; if (c && (teamRef.current.mode === "live") && !d.empty) c.push(prev, next, d); };
  const commit = useCallback((fn, opts) => {
    if (teamRef.current.mode === "live" && !teamRef.current.canWrite) { if (Date.now() - roWarned.current > 4000) { roWarned.current = Date.now(); toast("View only. Ask the owner for Contributor access to edit.", "warn"); } return false; }
    const prev = wbRef.current; const next = fn(prev); if (!next || next === prev) return false;
    const d = diffWb(prev, next);
    if (teamRef.current.mode === "live" && !teamRef.current.isAdmin) {
      const nm = new Map(next.sheets.map((x) => [x.id, x])); const pm = new Map(prev.sheets.map((x) => [x.id, x]));
      for (const [sid2, e] of d.sheets) { const y = nm.get(sid2) || pm.get(sid2); const ranges = [...((pm.get(sid2) || {}).protect || []), ...((y && y.protect) || [])]; if (e.protect || [...e.addrs].some((a) => inRanges(ranges, a))) { if (Date.now() - roWarned.current > 3000) { roWarned.current = Date.now(); toast("Those cells are locked. Only the Owner or an Editor can change them.", "warn"); } return false; } }
    }
    if (!(opts && opts.noHistory) && !d.empty && !d.onlyLocal) { const h = hist.current; h.past.push({ before: prev, after: next, d }); const big = next.sheets.reduce((a, x) => a + Object.keys(x.cells).length, 0) > 60000; const cap = big ? 15 : 50; while (h.past.length > cap) h.past.shift(); h.future = []; }
    wbRef.current = next; setWb(next); syncOut(prev, next, d); return true;
  }, []); // eslint-disable-line
  const pushHistory = () => { const h = hist.current; h.past.push({ before: wbRef.current, after: null, d: null }); if (h.past.length > 50) h.past.shift(); h.future = []; setTick((t) => t + 1); };
  const settle = (en) => { if (!en.d) { en.after = wbRef.current; en.d = diffWb(en.before, en.after); } return en; };
  const replaceWb = (next) => { const prev = wbRef.current; const d = diffWb(prev, next); wbRef.current = next; setWb(next); syncOut(prev, next, d); };
  const undo = () => { if (teamRef.current.mode === "live" && !teamRef.current.canWrite) return; const h = hist.current; if (!h.past.length) return toast("Nothing to undo."); const en = settle(h.past.pop()); h.future.push(en); replaceWb(applyDelta(wbRef.current, en.before, en.d)); setEdit(null); };
  const redo = () => { if (teamRef.current.mode === "live" && !teamRef.current.canWrite) return; const h = hist.current; if (!h.future.length) return toast("Nothing to redo."); const en = h.future.pop(); h.past.push(en); replaceWb(applyDelta(wbRef.current, en.after, en.d)); setEdit(null); };
  const updSheet = (fn, opts, sid) => commit((w) => mapSheet(w, sid || sheet.id, fn), opts);
  const changeLog = (sh, patch) => { const out = []; const ts = Date.now(); for (const [a, val] of Object.entries(patch)) { const before = sh.cells[a] ? sh.cells[a].v ?? "" : ""; const after = val === null ? "" : val.v !== undefined ? val.v : before; if (String(before) !== String(after)) out.push({ ts, sid: sh.id, addr: a, b: String(before).slice(0, 200), a: String(after).slice(0, 200) }); } return out; };
  const withLog = (w, entries) => { if (!entries.length) return w; const by = teamRef.current.me && teamRef.current.me.id; const stamped = by ? entries.map((e) => ({ ...e, by })) : entries; if (collabRef.current && teamRef.current.mode === "live") collabRef.current.appendLog(stamped); return { ...w, log: [...(w.log || []), ...stamped].slice(-500) }; };
  const logEvent = (label, sid) => commit((w) => withLog(w, [{ ts: Date.now(), sid: sid || sheet.id, addr: "", b: "", a: label, ev: 1 }]), { noHistory: true });
  const applyAuto = (sh, patch) => {
    if (!(sh.automations || []).length) return { patch, notes: null };
    const changes = []; for (const [a, val] of Object.entries(patch)) { const p = parseA1(a); if (!p) continue; const before = sh.cells[a] ? sh.cells[a].v ?? "" : ""; const after = val === null ? "" : val.v !== undefined ? val.v : before; if (String(before) !== String(after)) changes.push({ r: p.r, c: p.c, before: displayRaw(sh, a, before), after: displayRaw(sh, a, after) }); }
    if (!changes.length) return { patch, notes: null };
    const res = runAutomationRules(sh, changes); if (res.msgs.length) autoMsgs.current.push(...res.msgs);
    const merged = { ...res.extra, ...patch }; return { patch: merged, notes: Object.keys(res.notes).length ? res.notes : null };
  };
  const displayRaw = (sh, a, raw) => { const s = (sh.cells[a] || {}).s || {}; if (s.fmt === "date" && /^\d+$/.test(String(raw))) return fmtDate(+raw); return raw; };
  const flushAutoMsgs = () => { if (autoMsgs.current.length) { const m = autoMsgs.current.splice(0); setTimeout(() => m.forEach((x) => toast("⚡ " + x)), 0); } };
  const extendTables = (sh, full) => {
    if (!(sh.tables || []).length) return { full, tables: null };
    let tables = sh.tables; const extra = {};
    tables = tables.map((t) => {
      const g = parseRangeA1(t.range); if (!g || t.totals) return t;
      let r2 = g.r2; let grew = false;
      for (;;) { const next = r2 + 1; const hit = Object.entries(full).some(([a, v]) => { const p = parseA1(a); return p && p.r === next && p.c >= g.c1 && p.c <= g.c2 && v && v.v !== "" && v.v !== undefined; }); if (!hit) break; r2 = next; grew = true; }
      if (!grew) return t;
      for (let c = g.c1; c <= g.c2; c++) { const above = sh.cells[A(g.r2, c)]; const prev = sh.cells[A(g.r2 - 1, c)]; if (!above || !isFormula(above.v) || (prev && isFormula(prev.v) && formulaSignature(prev.v, g.r2 - 1, c) !== formulaSignature(above.v, g.r2, c))) continue; for (let r = g.r2 + 1; r <= r2; r++) { const a = A(r, c); if (full[a] && full[a].v !== "" && full[a].v !== undefined) continue; extra[a] = { v: shiftFormula(above.v, r - g.r2, 0), s: above.s ? { ...above.s } : undefined }; } }
      for (let r = g.r2 + 1; r <= r2; r++) for (let c = g.c1; c <= g.c2; c++) { const a = A(r, c); const above = sh.cells[A(g.r2, c)]; if (!extra[a] && full[a] && above && above.s && (!full[a].s || !Object.keys(full[a].s).length)) extra[a] = { ...full[a], s: { ...above.s } }; }
      return { ...t, range: rangeA1({ ...g, r2 }) };
    });
    for (const k of Object.keys(extra)) if (extra[k].s === undefined) delete extra[k].s;
    return { full: { ...full, ...extra }, tables };
  };
  const commitCells = (w, id, patch, opts) => {
    const sh = w.sheets.find((x) => x.id === id); let { patch: full, notes } = opts && opts.noAuto ? { patch, notes: null } : applyAuto(sh, patch);
    const ext = extendTables(sh, full); full = ext.full;
    const next = mapSheet(w, id, (x) => { let y = patchCells(x, full); if (notes) y = { ...y, notes: { ...(y.notes || {}), ...notes } }; if (ext.tables && JSON.stringify(ext.tables) !== JSON.stringify(x.tables)) y = { ...y, tables: ext.tables }; return y; });
    return withLog(next, opts && opts.noLog ? [] : changeLog(sh, full));
  };
  const setCells = (patch, opts, sid) => { commit((w) => commitCells(w, sid || sheet.id, patch, opts), opts); flushAutoMsgs(); };

  /* ----- selection helpers ----- */
  const focusGrid = () => { if (gridRef.current) gridRef.current.focus({ preventScroll: true }); };
  const select = (r, c, extend) => { pendingScroll.current = true; setSel((s) => (extend ? { ...s, fr: r, fc: c } : { ar: r, ac: c, fr: r, fc: c })); };
  const frRows = sheet.freezeRows !== undefined ? sheet.freezeRows : sheet.freezeRow ? 1 : 0;
  const frCols = sheet.freezeCols !== undefined ? sheet.freezeCols : sheet.freezeCol ? 1 : 0;
  const ensureVisible = (r, c) => {
    const sc = scrollRef.current; if (!sc) return; const z = zoom || 1;
    let top = COLHDR, fTop = COLHDR; for (let k = 0; k < r; k++) if (!(hidden && hidden.has(k))) { const hh = sheet.rowH[k] || DEFAULT_H; top += hh; if (k < frRows) fTop += hh; }
    let left = ROWHDR, fLeft = ROWHDR; for (let k = 0; k < c; k++) if (!(hiddenCols && hiddenCols.has(k))) { const ww = sheet.colW[k] || DEFAULT_W; left += ww; if (k < frCols) fLeft += ww; }
    const h = sheet.rowH[r] || DEFAULT_H, w = sheet.colW[c] || DEFAULT_W;
    if (r >= frRows) { if (top * z - sc.scrollTop < fTop * z) sc.scrollTop = (top - fTop) * z; else if ((top + h) * z > sc.scrollTop + sc.clientHeight) sc.scrollTop = (top + h) * z - sc.clientHeight + 2; }
    if (c >= frCols) { if (left * z - sc.scrollLeft < fLeft * z) sc.scrollLeft = (left - fLeft) * z; else if ((left + w) * z > sc.scrollLeft + sc.clientWidth) sc.scrollLeft = (left + w) * z - sc.clientWidth + 2; }
  };
  useEffect(() => { if (pendingScroll.current) { pendingScroll.current = false; ensureVisible(sel.fr, sel.fc); } });
  const jump = (sid, addr) => { const p = parseA1(addr); if (!p) return; setEdit(null); setActiveId(sid); pendingScroll.current = true; setSel({ ar: p.r, ac: p.c, fr: p.r, fc: p.c }); setTimeout(focusGrid, 0); };
  const nextVisibleRow = (r, dir) => { let n = r + dir; while (hidden && hidden.has(n) && n > 0 && n < sheet.rows - 1) n += dir; return Math.max(0, Math.min(sheet.rows - 1, n)); };

  /* ----- editing ----- */
  const startEdit = (r, c, text, src, mode) => { pendingEdit.current = src === "cell"; setAcOff(false); setAcIdx(0); setEdit({ r, c, text, src, mode: mode || "edit", orig: (sheet.cells[A(r, c)] || {}).v ?? "", caret: text.length, sid: sheet.id }); };
  const writeRaw = (sid, r, c, text, opts) => {
    const sh = wbRef.current.sheets.find((s) => s.id === sid); const cur = sh.cells[A(r, c)]; const n = normalizeTyped(text, cur && cur.s); if (DATE_FN_RE.test(text) && !(n.s && n.s.fmt)) n.s = { ...(n.s || {}), fmt: "date" };
    const vd = sh.validation && sh.validation[A(r, c)];
    const list = vd ? (validationList(vd) || (vd.src && sid === sheet.id ? valOpts(A(r, c)) : null)) : null;
    if (list && text !== "" && !isFormula(text) && !list.some((o) => o.toLowerCase() === String(text).trim().toLowerCase())) toast(`"${text}" is not in the dropdown list for ${A(r, c)}.`, "warn");
    if (vd && vd.rule && text !== "") { const ok2 = createEngine(wbRef.current, new Map([[keyOf(sid, r, c), n.v]])).evalFormulaText(vd.rule, sid); if (ok2 !== true) { if (vd.strict !== false) { toast(vd.msg || "That value isn't allowed here.", "warn"); return; } toast((vd.msg || "That value breaks this cell's rule.") + " (kept anyway)", "warn"); } }
    if (recRef.current && !(opts && opts.noRecord)) recRef.current.steps.push({ t: "set", sheet: sh.name, addr: A(r, c), v: text });
    commit((w) => commitCells(w, sid, { [A(r, c)]: { v: n.v, s: n.s } }, opts), opts); flushAutoMsgs();
  };
  const commitEdit = (dr, dc) => {
    pendingEdit.current = false; const e = edit; if (!e) return;
    if (e.text !== e.orig) writeRaw(e.sid, e.r, e.c, e.text);
    setEdit(null);
    if (dr || dc) { const r = dr ? nextVisibleRow(e.r, dr) : e.r; const c = Math.max(0, Math.min(sheet.cols - 1, e.c + dc)); select(r, c); }
    if (e.src === "cell" || document.activeElement === barRef.current) focusGrid();
  };
  const cancelEdit = () => { pendingEdit.current = false; setEdit(null); focusGrid(); };
  const setEditText = (text, caret) => setEdit((e) => (e ? { ...e, text, caret: caret ?? text.length } : e));
  const insertable = (text, caret) => { if (!isFormula(text)) return false; const before = text.slice(0, caret ?? text.length).trimEnd(); return /[=(,+\-*/^&<>:;]$/.test(before); };
  const applySuggestion = (sg) => {
    const e = edit; if (!e) return; const caret = e.caret ?? e.text.length; const before = e.text.slice(0, caret); const after = e.text.slice(caret);
    let head, ins;
    if (sg.kind === "col") { const sm = /\[([^\[\]]*)$/.exec(before); head = before.slice(0, before.length - (sm ? sm[1].length : 0)); ins = sg.name + "]"; }
    else { const m = /([A-Za-z_][A-Za-z0-9_.]*)$/.exec(before); head = before.slice(0, before.length - (m ? m[1].length : 0)); ins = sg.kind === "fn" ? sg.name + "(" : sg.kind === "table" ? sg.name + "[" : sg.name; }
    const text = head + ins + after;
    setEdit({ ...e, text, caret: head.length + ins.length }); setAcIdx(0);
    setTimeout(() => { const el = e.src === "bar" ? barRef.current : cellEdRef.current; if (el) { el.focus(); try { el.setSelectionRange(head.length + ins.length, head.length + ins.length); } catch (er) { /* ignore */ } } }, 0);
  };
  const editorKey = (ev) => {
    const e = edit; if (!e) return;
    if (suggestions.length) {
      if (ev.key === "ArrowDown") { ev.preventDefault(); setAcIdx((i) => (i + 1) % suggestions.length); return; }
      if (ev.key === "ArrowUp") { ev.preventDefault(); setAcIdx((i) => (i - 1 + suggestions.length) % suggestions.length); return; }
      if (ev.key === "Tab" || (ev.key === "Enter" && !ev.ctrlKey)) { ev.preventDefault(); applySuggestion(suggestions[Math.min(acIdx, suggestions.length - 1)]); return; }
      if (ev.key === "Escape") { ev.preventDefault(); setAcOff(true); return; }
    }
    if (ev.key === "F4" && isFormula(e.text)) {
      ev.preventDefault(); const caret = e.caret ?? e.text.length; const body = e.text.slice(1); let toks; try { toks = tokenize(body); } catch (er) { return; }
      const t = toks.find((x) => x.t === "ref" && caret - 1 >= x.s && caret - 1 <= x.e) || [...toks].reverse().find((x) => x.t === "ref" && x.e <= caret - 1);
      if (!t) return; const cyc = !t.ac && !t.ar ? [1, 1] : t.ac && t.ar ? [0, 1] : !t.ac && t.ar ? [1, 0] : [0, 0];
      const txt = (t.sheetText || "") + (cyc[0] ? "$" : "") + colName(t.c) + (cyc[1] ? "$" : "") + (t.r + 1);
      const nb = body.slice(0, t.s) + txt + body.slice(t.e); const nc = 1 + t.s + txt.length;
      setEdit({ ...e, text: "=" + nb, caret: nc });
      setTimeout(() => { const el = e.src === "bar" ? barRef.current : cellEdRef.current; if (el) { try { el.setSelectionRange(nc, nc); } catch (er) { /* ignore */ } } }, 0); return;
    }
    if (ev.key === "Enter") { ev.preventDefault(); commitEdit(ev.shiftKey ? -1 : 1, 0); }
    else if (ev.key === "Tab") { ev.preventDefault(); commitEdit(0, ev.shiftKey ? -1 : 1); }
    else if (ev.key === "Escape") { ev.preventDefault(); cancelEdit(); }
    else if (e.mode === "enter" && e.src === "cell" && !isFormula(e.text) && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(ev.key)) {
      ev.preventDefault(); const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[ev.key]; commitEdit(d[0], d[1]);
    } else if (ev.key.length === 1) setAcOff(false);
  };
  const trackCaret = (ev) => { const el = ev.target; setEdit((e) => (e ? { ...e, caret: el.selectionStart ?? e.text.length } : e)); };

  /* ----- structural & ops ----- */
  const values = comp.values;
  const forSel = (fn) => { for (let r = rng.r1; r <= Math.min(rng.r2, rng.r1 + 4999); r++) for (let c = rng.c1; c <= rng.c2; c++) fn(r, c, A(r, c)); };
  const styleSel = (fn) => { const patch = {}; forSel((r, c, a) => { const cur = sheet.cells[a] || {}; const s = fn({ ...(cur.s || {}) }); for (const k of Object.keys(s)) if (s[k] === undefined || s[k] === null || s[k] === "") delete s[k]; patch[a] = { v: cur.v ?? "", s }; }); setCells(patch); };
  const activeStyle = (activeCell && activeCell.s) || {};
  const toggleStyle = (key) => { const on = !activeStyle[key]; styleSel((s) => ({ ...s, [key]: on ? 1 : undefined })); };
  const setFmt = (fmt) => { const on = activeStyle.fmt !== fmt; styleSel((s) => ({ ...s, fmt: on ? fmt : undefined })); toast(on ? { inr: "₹ Indian format applied (12,34,567).", lakh: "₹ Lakh / Crore short format applied.", usd: "$ format applied.", pct: "% format applied.", date: "Date format applied (29-Nov-2026)." }[fmt] : "Number format cleared."); };
  const setType = (type) => {
    const patch = {};
    forSel((r, c, a) => { const cur = sheet.cells[a] || {}; const s = { ...(cur.s || {}) }; if (type) s.type = type; else delete s.type; let v = cur.v ?? ""; if (type === "checkbox") { const lit = parseLiteral(v); if (typeof lit !== "boolean" && !isFormula(v)) v = lit === 1 || /^(yes|y|done|x)$/i.test(String(v)) ? "TRUE" : "FALSE"; if (s.al === undefined) s.al = "c"; } patch[a] = { v, s }; });
    setCells(patch); toast(type ? ({ checkbox: "Checkbox", status: "Status pill", progress: "Progress bar" }[type] + " applied to " + rangeA1(rng) + ".") : "Smart type removed.");
  };
  const clearSel = () => { const patch = {}; forSel((r, c, a) => { const cur = sheet.cells[a]; if (cur && cur.v !== "" && cur.v !== undefined) patch[a] = { v: cur.s && cur.s.type === "checkbox" ? "FALSE" : "" }; }); if (Object.keys(patch).length) setCells(patch); };
  const structural = (axis, at, count) => { commit((w) => structuralChange(w, sheet.id, axis, at, count)); setEdit(null); };
  const rowFilled = (r) => { const ur = usedRange(sheet); if (!ur) return false; for (let c = 0; c <= ur.c2; c++) { const v = values.get(A(r, c)); if (v !== undefined && v !== null && v !== "") return true; } return false; };
  const blockFor = () => {
    if (rng.r2 > rng.r1) return dataBlock(sheet, values, rng);
    const main = dataBlock(sheet, values, null);
    if (main && sel.ar >= main.r1 && sel.ar <= main.r2) return main;
    if (!rowFilled(sel.ar)) return main && sel.ar === 0 ? main : null;
    let r1 = sel.ar, r2 = sel.ar; while (r1 > 0 && rowFilled(r1 - 1)) r1--; while (r2 < sheet.rows - 1 && rowFilled(r2 + 1)) r2++;
    const ur = usedRange(sheet);
    const headerLike = r2 > r1 && Array.from({ length: ur.c2 + 1 }, (_, c) => values.get(A(r1, c))).every((v) => v === undefined || v === null || v === "" || typeof v === "string") && Array.from({ length: ur.c2 + 1 }, (_, c) => values.get(A(r1 + 1, c))).some((v) => typeof v === "number");
    return { r1: headerLike ? r1 + 1 : r1, r2, c1: 0, c2: ur.c2 };
  };
  const colRun = () => { let r1 = sel.ar, r2 = sel.ar; const has = (r) => { const cl = sheet.cells[A(r, sel.ac)]; return cl && cl.v !== "" && cl.v !== undefined; }; while (r1 > 0 && has(r1 - 1)) r1--; while (r2 < sheet.rows - 1 && has(r2 + 1)) r2++; return { r1, r2 }; };
  const doSort = (dir) => { const b = blockFor(); if (!b) return toast("Nothing to sort.", "warn"); updSheet((s) => sortSheet(s, values, b, sel.ac, dir)); logEvent(`Sorted rows ${b.r1 + 1}–${b.r2 + 1} by ${colName(sel.ac)}`); toast(`Sorted rows ${b.r1 + 1}–${b.r2 + 1} by column ${colName(sel.ac)} ${dir === "desc" ? "big → small" : "small → big"}.`); };
  const doDedupe = () => { const b = blockFor(); if (!b) return toast("Nothing to check.", "warn"); const cols = rng.c2 > rng.c1 ? Array.from({ length: rng.c2 - rng.c1 + 1 }, (_, i) => rng.c1 + i) : Array.from({ length: b.c2 - b.c1 + 1 }, (_, i) => b.c1 + i); const res = removeDuplicateRows(sheet, values, b, cols); if (!res.removed) return toast("No duplicate rows found in rows " + (b.r1 + 1) + "–" + (b.r2 + 1) + "."); updSheet(() => res.sheet); logEvent(`Removed ${res.removed} duplicate rows`); toast(`Removed ${res.removed} duplicate row${res.removed > 1 ? "s" : ""}.`); };
  const doTrim = () => { const g = rng.r2 > rng.r1 || rng.c2 > rng.c1 ? rng : usedRange(sheet); if (!g) return; const res = trimCells(sheet, g); if (!res.n) return toast("No extra spaces found."); updSheet(() => res.sheet); toast(`Trimmed ${res.n} cell${res.n > 1 ? "s" : ""}.`); };
  const doFillBlanks = () => { const g = rng.r2 > rng.r1 ? rng : (() => { const b = dataBlock(sheet, values, null); if (b && sel.ar >= b.r1 && sel.ar <= b.r2) return { r1: b.r1, r2: b.r2, c1: sel.ac, c2: sel.ac }; let r2 = sel.ar; for (let r = sel.ar; r < sheet.rows; r++) { const cl = sheet.cells[A(r, sel.ac)]; if (cl && cl.v !== "" && cl.v !== undefined) r2 = r; } return r2 > sel.ar ? { r1: sel.ar, r2, c1: sel.ac, c2: sel.ac } : null; })(); if (!g) return; const res = fillDownBlanks(sheet, g); if (!res.filled) return toast("No blank cells below a value in that range."); updSheet(() => res.sheet); toast(`Filled ${res.filled} blank cell${res.filled > 1 ? "s" : ""}.`); };
  const doSplit = (delim) => { const g = rng.r2 > rng.r1 ? rng : colRun(); const res = splitColumn(sheet, g, sel.ac, delim); if (res.parts < 2) return toast("No cells contained that delimiter.", "warn"); updSheet(() => res.sheet); toast(`Split into ${res.parts} columns.`); };
  const filterByValue = (op) => { const v = formatValue(values.get(activeAddr) ?? null, activeStyle.fmt); updSheet((s) => ({ ...s, filter: { c: sel.ac, v, op: op || "eq" } })); toast(`Filter: ${op === "neq" ? "hiding" : "showing only"} "${v}" in column ${colName(sel.ac)}.`); };
  const addSheet = (base, cells) => {
    const names = new Set(wbRef.current.sheets.map((s) => s.name.toLowerCase())); let name = base || "Sheet" + (wbRef.current.sheets.length + 1); let k = 2; const b0 = name; while (names.has(name.toLowerCase())) name = b0 + " " + k++;
    const sh = makeBlankSheet(name); if (cells) { sh.cells = cells; sh.freezeRow = true; sh.colW = { 0: 180 }; }
    commit((w) => ({ ...w, sheets: [...w.sheets, sh] })); setActiveId(sh.id); setSel({ ar: 0, ac: 0, fr: 0, fc: 0 }); return sh;
  };
  const renameSheet = (id, name) => {
    const nm = name.trim(); const sh = wbRef.current.sheets.find((s) => s.id === id); if (!sh || !nm || nm === sh.name) return;
    if (wbRef.current.sheets.some((s) => s.id !== id && s.name.toLowerCase() === nm.toLowerCase())) return toast("Another sheet already has that name.", "warn");
    if (/[\\/?*[\]:!]/.test(nm)) return toast("Sheet names cannot contain \\ / ? * [ ] : !", "warn");
    const old = sh.name;
    commit((w) => ({ ...w, sheets: w.sheets.map((s) => { const cells = {}; for (const [a, cell] of Object.entries(s.cells)) cells[a] = isFormula(cell.v) ? { ...cell, v: renameSheetInFormula(cell.v, old, nm) } : cell; return { ...s, name: s.id === id ? nm : s.name, cells }; }) }));
  };
  const duplicateSheet = (id) => { const sh = wbRef.current.sheets.find((s) => s.id === id); if (!sh) return; const copy = JSON.parse(JSON.stringify(sh)); copy.id = "s_" + uid(); const names = new Set(wbRef.current.sheets.map((s) => s.name.toLowerCase())); let n = sh.name + " (copy)"; let k = 2; while (names.has(n.toLowerCase())) n = sh.name + " (copy " + k++ + ")"; copy.name = n; copy.charts = (copy.charts || []).map((c) => ({ ...c, id: uid() })); commit((w) => { const i = w.sheets.findIndex((s) => s.id === id); const sheets = [...w.sheets]; sheets.splice(i + 1, 0, copy); return { ...w, sheets }; }); setActiveId(copy.id); };
  const deleteSheet = (id) => { if (wbRef.current.sheets.length < 2) return toast("A workbook needs at least one sheet.", "warn"); commit((w) => { const names = {}; for (const [n, d] of Object.entries(w.names)) if (d.sheet !== id) names[n] = d; return { ...w, sheets: w.sheets.filter((s) => s.id !== id), names }; }); };
  const saveSnapshot = (name) => { commit((w) => ({ ...w, snapshots: [...w.snapshots, { id: uid(), name, ts: Date.now(), sheets: JSON.parse(JSON.stringify(w.sheets)), names: { ...w.names } }].slice(-20) })); toast(`Checkpoint "${name}" saved.`); };
  const ensureSnap = async (id) => { const sn = wbRef.current.snapshots.find((s) => s.id === id); if (!sn) return null; if (sn.sheets) return sn; const c = collabRef.current; if (!c) return null; toast("Loading checkpoint…"); try { const sheets = await c.loadSnapshot(id); applyRemote(); return { ...sn, sheets }; } catch (e) { toast("Could not load that checkpoint.", "warn"); return null; } };
  const openDiff = async (id) => { if (!id) return setDiffId(null); const sn = await ensureSnap(id); if (sn) setDiffId(id); };
  const restoreSnapshot = async (id) => { const sn0 = await ensureSnap(id); if (!sn0) return; const sn = { ...sn0, sheets: sn0.sheets.map((x) => ({ ...x, notes: x.notes || {}, pages: (wbRef.current.sheets.find((y) => y.id === x.id) || {}).pages || {}, activeView: "grid", filter: null })) }; commit((w) => withLog({ ...w, sheets: JSON.parse(JSON.stringify(sn.sheets)), names: { ...sn.names } }, [{ ts: Date.now(), sid: sheet.id, addr: "", b: "", a: `Restored checkpoint "${sn.name}"`, ev: 1 }])); setDiffId(null); toast(`Restored "${sn.name}". Press Ctrl+Z to undo.`); };
  const fixIssue = (it) => {
    const sh = wbRef.current.sheets.find((s) => s.id === it.sid); const p = parseA1(it.addr);
    for (const d of [-1, 1, -2, 2]) { const src = sh.cells[A(p.r + d, p.c)]; if (src && isFormula(src.v)) { const f = shiftFormula(src.v, -d, 0); setCells({ [it.addr]: { v: f } }, null, it.sid); toast(`${it.addr} now uses ${f}`); setAuditTick((t) => t + 1); return; } }
    toast("No neighbouring formula to copy.", "warn");
  };
  const sliderFor = (r, c) => {
    const a = A(r, c); const cell = sheet.cells[a]; const lit = cell && !isFormula(cell.v) ? parseLiteral(cell.v) : null;
    if (typeof lit !== "number") return toast("Sliders work on cells holding a typed number. " + a + " " + (cell && isFormula(cell.v) ? "has a formula; use Goal Seek instead." : "is not a number."), "warn");
    setModal({ type: "slider", addr: a, value: lit, fmt: (cell.s || {}).fmt, existing: sheet.sliders[a] || null });
  };
  const goalDefaults = () => {
    let target = ""; let changing = ""; let value = "";
    const cell = sheet.cells[activeAddr];
    if (cell && isFormula(cell.v)) { target = activeAddr; const v = values.get(activeAddr); if (typeof v === "number") value = String(Math.round(v * 1.1 * 100) / 100); }
    if (target) {
      const gph = getGraph(); const prec = precedentsOf(gph, sheet.id, sel.ar, sel.ac, 6); let best = null;
      for (const [k, d] of prec.cells) { if (gph.has(k)) continue; const [sid, rc] = k.split("!"); const [r, c] = rc.split(",").map(Number); const sh = wb.sheets.find((s) => s.id === sid); const cl = sh && sh.cells[A(r, c)]; if (!cl || typeof parseLiteral(cl.v) !== "number") continue; const score = (sh.sliders[A(r, c)] ? -10 : 0) + (Object.values(wb.names).some((n) => n.sheet === sid && n.ref === A(r, c)) ? -5 : 0) + d; if (!best || score < best.score) best = { score, sid, addr: A(r, c) }; }
      if (best) { const nm = Object.entries(wb.names).find(([, n]) => n.sheet === best.sid && n.ref === best.addr); changing = nm ? nm[0] : refLabel(wb, best.sid, best.addr, sheet.id); }
    }
    return { target, changing, value };
  };
  const insertFunction = (fn) => {
    const multi = rng.r2 > rng.r1 || rng.c2 > rng.c1;
    if (multi && ["SUM", "AVERAGE", "COUNT", "MAX", "MIN", "MEDIAN"].includes(fn)) {
      const patch = {}; let dest;
      if (rng.c1 === rng.c2 || rng.r2 > rng.r1) { const r = rng.r2 + 1; for (let c = rng.c1; c <= rng.c2; c++) { const s = (sheet.cells[A(rng.r2, c)] || {}).s; patch[A(r, c)] = { v: `=${fn}(${A(rng.r1, c)}:${A(rng.r2, c)})`, s: { ...(s && s.fmt && fn !== "COUNT" ? { fmt: s.fmt } : {}), b: 1 } }; } dest = { r, c: rng.c1 }; }
      else { const c = rng.c2 + 1; patch[A(rng.r1, c)] = { v: `=${fn}(${A(rng.r1, rng.c1)}:${A(rng.r1, rng.c2)})`, s: { b: 1 } }; dest = { r: rng.r1, c }; }
      setCells(patch); select(dest.r, dest.c); toast(`${fn} added below the selection.`); return;
    }
    let text = "=" + fn + "(";
    if (["SUM", "AVERAGE", "COUNT", "MAX", "MIN", "MEDIAN"].includes(fn)) { let r = sel.ar - 1; while (r >= 0 && typeof values.get(A(r, sel.ac)) === "number") r--; if (r < sel.ar - 1) text += `${A(r + 1, sel.ac)}:${A(sel.ar - 1, sel.ac)})`; }
    else if (fn === "SPARKLINE") { let c = sel.ac + 1; while (typeof values.get(A(sel.ar, c)) === "number") c++; if (c > sel.ac + 2) text += `${A(sel.ar, sel.ac + 1)}:${A(sel.ar, c - 1)})`; }
    startEdit(sel.ar, sel.ac, text, "cell", "edit");
  };
  const hospitality = (kind) => {
    const t = sheetTable(sheet, values); const n = Math.max(2, sel.ar + 1);
    const col = (re) => { if (!t) return null; const ci = t.colInfo.find((x) => re.test(x.header)); return ci ? colName(ci.c) : null; };
    const days = wb.names.DaysInMonth ? "DaysInMonth" : "30"; const comm = wb.names.OTACommission ? "OTACommission" : "0.18";
    const arr = col(/\b(arr|adr)\b/i), occ = col(/occ/i), rooms = col(/^rooms?\b/i), rn = col(/room\s*nights/i), gross = col(/gross|room\s*rev|revenue/i), share = col(/ota\s*share|ota/i);
    const recipes = {
      revpar: [arr && occ, `=${arr}${n}*${occ}${n}`, "RevPAR = ARR × Occupancy %"],
      arr: [gross && rn, `=IFERROR(${gross}${n}/${rn}${n},0)`, "ARR = Room Revenue ÷ Room Nights"], adr: [gross && rn, `=IFERROR(${gross}${n}/${rn}${n},0)`, "ADR = Room Revenue ÷ Room Nights"],
      occ: [rn && rooms, `=IFERROR(${rn}${n}/(${rooms}${n}*${days}),0)`, "Occupancy % = Room Nights ÷ (Rooms × Days)"],
      ota: [gross && share, `=${gross}${n}*${share}${n}*${comm}`, "OTA Commission = Gross × OTA Share × " + comm],
      roomnights: [rooms && occ, `=ROUND(${rooms}${n}*${occ}${n}*${days},0)`, "Room Nights = Rooms × Occupancy × Days"],
    };
    const [ok, f, label] = recipes[kind];
    if (ok) { if (sel.ar === 0) select(1, sel.ac); startEdit(Math.max(1, sel.ar), sel.ac, f, "cell", "edit"); toast(label + ". Press Enter to insert."); if (kind === "arr" || kind === "occ" || kind === "roomnights") { /* ok */ } }
    else { startEdit(sel.ar, sel.ac, "=", "cell", "edit"); toast(label + ". This sheet has no matching headers, so click the input cells to build it.", "warn"); }
  };
  const saveFile = async (filename, data) => {
    const dl = await getCap("downloads");
    if (dl) { try { await dl.save({ filename, data }); toast("Saved " + filename); return true; } catch (e) { if (e && e.code === "declined") toast("Download cancelled."); else if (e && e.code === "rejected_extension") toast("This file type cannot be saved here.", "warn"); else toast("Download is not available in this view.", "warn"); return false; } }
    try { const blob = data instanceof Blob ? data : new Blob([data]); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); toast("Downloading " + filename); return true; } catch (e) { toast("Download is not available in this view.", "warn"); return false; }
  };
  const exportAs = (kind) => {
    const base = safeName(wb.title);
    if (kind === "csv") return saveFile(base + " - " + safeName(sheet.name) + ".csv", sheetToCSV(sheet, values, ","));
    if (kind === "json") return saveFile(base + ".json", JSON.stringify({ ...wb, activeSheet: activeId }, null, 1));
    try { const buf = buildXlsx(wb, engine); return saveFile(base + ".xlsx", new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })); } catch (e) { toast("Excel export failed: " + (e && e.message), "warn"); }
  };
  const exportReport = (node) => {
    if (!node) return; const css = (document.getElementById("hm-css") || {}).textContent || "";
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeName(wb.title)} — Hospitality Minds</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap"><style>${css}</style></head><body class="${dark ? "dark" : ""}" style="margin:0;background:${dark ? "#020617" : "#fff"}"><div class="${dark ? "dark" : ""}"><div class="bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100 font-sans">${node.outerHTML}</div></div></body></html>`;
    saveFile(safeName(wb.title) + " - Executive Report.html", html);
  };
  const importFiles = async (files) => {
    for (const f of Array.from(files || [])) {
      const ext = (f.name.split(".").pop() || "").toLowerCase(); const base = f.name.replace(/\.[^.]+$/, "").slice(0, 30) || "Imported";
      try {
        if (ext === "xlsx" || ext === "xls" || ext === "xlsm" || ext === "ods") {
          const book = XLSX.read(await f.arrayBuffer(), { type: "array", cellFormula: true, cellNF: true, cellStyles: true });
          const added = []; const idByName = {};
          for (const nm of book.SheetNames) { const sh = sheetFromXlsx(book.Sheets[nm], nm); added.push(sh); idByName[nm.toLowerCase()] = sh.id; }
          const names = {};
          for (const n of (book.Workbook && book.Workbook.Names) || []) { const m = /^(?:'((?:[^']|'')+)'|([^!]+))!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/.exec(n.Ref || ""); if (!m) continue; const sid = idByName[(m[1] || m[2]).replace(/''/g, "'").toLowerCase()]; if (!sid) continue; names[n.Name] = { sheet: sid, ref: m[3] + m[4] + (m[5] ? ":" + m[5] + m[6] : "") }; }
          commit((w) => { const taken = new Set(w.sheets.map((s) => s.name.toLowerCase())); const fixed = added.map((s) => { let nm = s.name; let k = 2; while (taken.has(nm.toLowerCase())) nm = s.name + " " + k++; taken.add(nm.toLowerCase()); return { ...s, name: nm }; }); return { ...w, sheets: [...w.sheets, ...fixed], names: { ...names, ...w.names } }; });
          if (added[0]) setActiveId(added[0].id); toast(`Imported ${added.length} sheet${added.length > 1 ? "s" : ""} from ${f.name}.`);
        } else if (ext === "json") {
          const obj = JSON.parse(await f.text());
          if (validWorkbook(obj)) { commit(() => normalizeWorkbook(obj)); setActiveId(obj.activeSheet || obj.sheets[0].id); toast("Workbook loaded from " + f.name + ". Ctrl+Z brings the previous one back."); }
          else if (Array.isArray(obj) && obj.length && typeof obj[0] === "object" && !Array.isArray(obj[0])) { const keys = [...new Set(obj.flatMap((o) => Object.keys(o)))]; addSheet(base, null); const rows = [keys, ...obj.map((o) => keys.map((k) => (o[k] === undefined || o[k] === null ? "" : typeof o[k] === "object" ? JSON.stringify(o[k]) : String(o[k]))))]; const sh = sheetFromRows(rows, base); commit((w) => ({ ...w, sheets: w.sheets.map((s, i) => (i === w.sheets.length - 1 ? { ...sh, id: s.id, name: s.name } : s)) }), { noHistory: true }); toast(`Imported ${obj.length} records.`); }
          else if (Array.isArray(obj) && Array.isArray(obj[0])) { const sh = sheetFromRows(obj.map((r) => r.map((v) => (v === null ? "" : String(v)))), base); commit((w) => ({ ...w, sheets: [...w.sheets, { ...sh, name: uniqueSheetName(w, base) }] })); setActiveId(sh.id); toast("Imported " + f.name); }
          else toast("That JSON is not a workbook or a list of records.", "warn");
        } else {
          const text = await f.text(); const delim = ext === "tsv" || (ext !== "csv" && text.indexOf("\t") >= 0) ? "\t" : ",";
          const rows = parseDelimited(text, delim); const sh = sheetFromRows(rows, base);
          commit((w) => ({ ...w, sheets: [...w.sheets, { ...sh, name: uniqueSheetName(w, base) }] })); setActiveId(sh.id); setSel({ ar: 0, ac: 0, fr: 0, fc: 0 }); toast(`Imported ${rows.length} rows from ${f.name}.`);
        }
      } catch (e) { toast("Could not read " + f.name + ": " + (e && e.message ? e.message : "unknown error"), "warn"); }
    }
  };
  const uniqueSheetName = (w, base) => { const taken = new Set(w.sheets.map((s) => s.name.toLowerCase())); let n = base; let k = 2; while (taken.has(n.toLowerCase())) n = base + " " + k++; return n; };
  const openWhatsApp = () => { const { text } = whatsappSummary({ ...wb, activeSheet: sheet.id }, engine); setModal({ type: "whatsapp", text }); };
  const addChart = () => {
    let g = rng; if (g.r1 === g.r2 && g.c1 === g.c2) { const b = blockFor(); if (!b) return toast("Select a block of labels and numbers first.", "warn"); g = { r1: 0, r2: b.r2, c1: b.c1, c2: b.c2 }; }
    const chart = { id: uid(), type: "bar", range: rangeA1(g), title: "Chart " + ((sheet.charts || []).length + 1), show: null };
    const data = chartData(sheet, values, chart); if (!data || !data.series.length) return toast("That range has no numeric column to plot.", "warn");
    if (data.series.length > 3) chart.show = [data.series[data.series.length - 1].name];
    chart.title = (data.series.length === 1 || chart.show ? (chart.show ? chart.show[0] : data.series[0].name) : "Chart") .replace(/\s*\(.*?\)/g, "");
    updSheet((s) => ({ ...s, charts: [...(s.charts || []), chart] })); setDrawer(chartDock === "bottom" ? drawer : "charts"); toast("Chart added from " + chart.range + ".");
  };
  const startVoice = () => {
    const d = dictRef.current;
    if (d) { d.start({ language: "en-IN" }).catch((e) => { if (e && e.code === "not_granted") { setVoice((v) => ({ ...v, kind: null })); toast("Microphone permission was declined.", "warn"); } else if (e && e.code !== "stopped") toast("Voice input is not available right now.", "warn"); }); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
    try {
      const rec = new SR(); rec.lang = "en-IN"; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = (ev) => { const t = ev.results[0][0].transcript; setPalette({ q: t }); };
      rec.onerror = (ev) => { toast(ev.error === "not-allowed" ? "Microphone is blocked in this view." : "Voice input stopped: " + ev.error, "warn"); if (ev.error === "not-allowed") setVoice((v) => ({ ...v, kind: null })); };
      rec.onend = () => setVoice((v) => ({ ...v, listening: false }));
      srRef.current = rec; rec.start(); setVoice((v) => ({ ...v, listening: true }));
    } catch (e) { toast("Voice input is not available here.", "warn"); }
  };
  /* ----- team workspace: shared store, identity, presence ----- */
  const roomRef = useRef(null); const userRef = useRef(null);
  const applyRemote = () => {
    const c = collabRef.current; if (!c || teamRef.current.mode !== "live") return;
    const built = c.build(wbRef.current); if (!built) return;
    wbRef.current = built; setWb(built);
  };
  useEffect(() => {
    let alive = true; let loadTimer = null;
    (async () => {
      const [db, user, room] = await Promise.all([getCap("db"), getCap("user"), getCap("room")]);
      if (!alive) return;
      userRef.current = user; roomRef.current = room;
      if (!db) { setTeam((t) => ({ ...t, mode: "local" })); return; }
      const me = user ? await user.me() : { id: null, name: "", color: "#c39a3e" };
      let canWrite = user ? await user.can("data.write") : null; if (canWrite === null) canWrite = true;
      const isAdmin = user ? await user.canEdit() : true; setTeam((t) => ({ ...t, isAdmin })); teamRef.current = { ...teamRef.current, isAdmin };
      if (!alive) return;
      const col = new Collab(db, me, {
        onRemote: () => {
          if (!alive) return;
          if (teamRef.current.mode === "connecting") {
            clearTimeout(loadTimer);
            if (col.isEmpty()) { setTeam((t) => ({ ...t, mode: "empty", me, canWrite })); return; }
            LS.set("hmsheets.local-backup", { ...wbRef.current, snapshots: [] });
            const built = col.build({ ...wbRef.current, snapshots: [] }); teamRef.current = { ...teamRef.current, mode: "live", me, canWrite }; setTeam((t) => ({ ...t, mode: "live", me, canWrite }));
            if (built) { hist.current = { past: [], future: [] }; wbRef.current = built; setWb(built); if (!built.sheets.find((x) => x.id === activeId)) setActiveId(built.sheets[0].id); }
            return;
          }
          if (teamRef.current.mode === "empty" && !col.isEmpty()) { teamRef.current = { ...teamRef.current, mode: "live" }; setTeam((t) => ({ ...t, mode: "live" })); const built = col.build({ ...wbRef.current, snapshots: [] }); if (built) { hist.current = { past: [], future: [] }; wbRef.current = built; setWb(built); setActiveId(built.sheets[0].id); } return; }
          applyRemote();
        },
        onSync: (n) => setTeam((t) => (t.pending === n ? t : { ...t, pending: n })),
        onWriteError: (e, path) => toast(e && e.code === "quota_exceeded" ? "The team workspace is full. Delete old checkpoints or sheets, then try again." : path.startsWith("cells/") ? "Some rows could not be saved to the team workspace (a block of 100 rows is over the size limit, or you no longer have edit access)." : "A change could not be saved to the team workspace: " + ((e && e.message) || "unknown error"), "warn"),
        onError: (e) => { if (e && (e.code === "revoked" || e.code === "not_granted")) setTeam((t) => ({ ...t, mode: "local" })); },
      });
      collabRef.current = col; col.start();
      loadTimer = setTimeout(() => { if (alive && teamRef.current.mode === "connecting") { setTeam((t) => ({ ...t, mode: "slow" })); } }, 10000);
      if (room) {
        const t0 = Date.now();
        room.presence({ who: { c: me.color || "#c39a3e", t: t0 }, uid: me.id || null }).catch(() => {});
        room.onPeers(({ peers }) => { if (alive) setTeam((t) => ({ ...t, peers: peers.filter((p) => !p.sameTab && p.kind === "viewer") })); });
      }
    })();
    return () => { alive = false; clearTimeout(loadTimer); if (collabRef.current) collabRef.current.stop(); };
  }, []); // eslint-disable-line
  // publish my selection to teammates
  useEffect(() => { const room = roomRef.current; if (!room) return; const t = setTimeout(() => room.presence({ sid: sheet.id, a: activeAddr, e: edit ? 1 : 0 }).catch(() => {}), 120); return () => clearTimeout(t); }, [sheet.id, activeAddr, !!edit]); // eslint-disable-line
  // resolve names for peers and log authors
  useEffect(() => {
    const user = userRef.current; if (!user) return;
    const ids = new Set(); for (const p of team.peers) { const id = p.by || (p.presence && p.presence.uid); if (id) ids.add(id); } for (const e of (wb.log || []).slice(-200)) if (e.by) ids.add(e.by); for (const sn of wb.snapshots || []) if (sn.by) ids.add(sn.by);
    const missing = [...ids].filter((id) => !(id in team.names)); if (!missing.length) return;
    user.profiles(missing).then((ps) => setTeam((t) => { const names = { ...t.names }; for (const id of missing) { const p = ps[id]; names[id] = p ? { name: p.name || "", color: p.color, avatar: p.avatarUrl, isMe: p.isMe } : { name: "" }; } return { ...t, names }; })).catch(() => {});
  }, [team.peers, wb.log, wb.snapshots]); // eslint-disable-line
  const shareWorkbook = () => { const c = collabRef.current; if (!c) return; c.uploadAll(wbRef.current); teamRef.current = { ...teamRef.current, mode: "live" }; setTeam((t) => ({ ...t, mode: "live" })); hist.current = { past: [], future: [] }; toast("Sharing this workbook with your team. Everyone who opens this page now sees the same data."); };
  const whoName = (id) => { if (!id) return "Someone"; const n = team.names[id]; if (n && n.isMe) return "You"; return (n && n.name) || "Someone"; };
  const peerMap = useMemo(() => { const m = new Map(); for (const p of team.peers) { const pr = p.presence || {}; if (pr.sid !== sheet.id || !pr.a) continue; const id = p.by || pr.uid; const nm = whoName(id); m.set(pr.a, { color: (pr.who && pr.who.c) || "#7c3aed", label: nm === "Someone" ? "?" : nm.split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase(), name: nm, editing: !!pr.e }); } return m; }, [team.peers, team.names, sheet.id]); // eslint-disable-line

  useEffect(() => {
    let alive = true;
    getCap("dictation").then((d) => {
      if (!alive) return;
      if (d) { dictRef.current = d; setVoice({ kind: "dictation", listening: false }); d.onFinal(({ text }) => { if (text && text.trim()) setPalette((p) => ({ q: ((p && p.q ? p.q + " " : "") + text.trim()).trim() })); }); d.onState(({ state }) => setVoice((v) => ({ ...v, listening: state === "listening" || state === "starting" }))); }
      else if (window.SpeechRecognition || window.webkitSpeechRecognition) setVoice({ kind: "webkit", listening: false });
    });
    return () => { alive = false; };
  }, []);

  /* ----- workspace (views, pages, forms, automations, AI) ----- */
  const setView = (id) => updSheet((s) => ({ ...s, activeView: id }), { noHistory: true });
  const addView = (type) => { const t = sheetTable(sheet, values); if (!t) return toast("Add a header row and some data first. Views are built from the table on this sheet.", "warn"); const v = inferView(type, sheet, t); updSheet((s) => ({ ...s, views: [...(s.views || []), v], activeView: v.id })); toast(v.name + " view added. Use the gear to change its columns."); };
  const openView = (type) => { const v = (sheet.views || []).find((x) => x.type === type); if (v) setView(v.id); else addView(type); };
  const addRecord = (vals) => {
    const sh = wbRef.current.sheets.find((s) => s.id === sheet.id); const ur = usedRange(sh); const b = dataBlock(sh, values, null);
    const lastC = Math.max(ur ? ur.c2 : 0, ...Object.keys(vals).map(Number));
    let target;
    commit((w) => {
      let next = w; let s0 = next.sheets.find((s) => s.id === sheet.id);
      const below = b ? [b.r2 + 1, b.r2 + 2].some((r) => { for (let c = 0; c <= lastC; c++) { const cl = s0.cells[A(r, c)]; if (cl && cl.v !== "" && cl.v !== undefined) return true; } return false; }) : false;
      if (!b) target = Math.max(1, ur ? ur.r2 + 1 : 1);
      else if (!below) target = b.r2 + 1;
      else { next = structuralChange(next, sheet.id, "row", b.r2, 1); next = mapSheet(next, sheet.id, (s) => reorderRows(s, { r1: b.r2, r2: b.r2 + 1, c1: 0, c2: lastC }, [b.r2 + 1, b.r2])); target = b.r2 + 1; }
      s0 = next.sheets.find((s) => s.id === sheet.id);
      const patch = {}; const tmpl = target - 1;
      for (let c = 0; c <= lastC; c++) { const above = s0.cells[A(tmpl, c)]; if (!above || tmpl < 1) continue; const st = above.s ? { ...above.s } : undefined; if (isFormula(above.v)) patch[A(target, c)] = { v: shiftFormula(above.v, 1, 0), s: st }; else if (st) patch[A(target, c)] = { v: st.type === "checkbox" ? "FALSE" : "", s: st }; const dv = s0.validation && s0.validation[A(tmpl, c)]; if (dv) s0 = { ...s0, validation: { ...s0.validation, [A(target, c)]: dv } }; }
      next = mapSheet(next, sheet.id, () => s0);
      for (const [c, v] of Object.entries(vals)) { if (v === "" || v === undefined) continue; const cur = patch[A(target, +c)] || s0.cells[A(target, +c)]; const n = normalizeTyped(String(v), cur && cur.s); patch[A(target, +c)] = { v: n.v, s: n.s || (cur && cur.s) }; }
      for (const k of Object.keys(patch)) if (patch[k].s === undefined) delete patch[k].s;
      return commitCells(next, sheet.id, patch, null);
    });
    flushAutoMsgs(); return target;
  };
  const savePage = (key, body) => updSheet((s) => ({ ...s, pages: { ...(s.pages || {}), [key]: { body, ts: Date.now() } } }));
  const setPageCell = (r, c, v) => {
    if (c === 0) { const oldKey = pageKey(sheet, values, r); const pg = (sheet.pages || {})[oldKey]; writeRaw(sheet.id, r, c, v); if (pg && String(v).trim()) commit((w) => mapSheet(w, sheet.id, (s) => { const pages = { ...(s.pages || {}) }; delete pages[oldKey]; pages["k:" + String(v).trim()] = pg; return { ...s, pages }; }), { noHistory: true }); return; }
    writeRaw(sheet.id, r, c, v);
  };
  const applyAIFill = (target, newName, rows) => {
    const ur = usedRange(sheet); const c = target >= 0 ? target : (ur ? ur.c2 + 1 : 0); const patch = {};
    if (target < 0) patch[A(0, c)] = { v: newName || "AI suggestion", s: { b: 1, bg: "head" } };
    for (const x of rows) patch[A(x.row - 1, c)] = { v: String(x.value) };
    setCells(patch); if (target < 0) updSheet((s) => ({ ...s, colW: { ...s.colW, [c]: 260 } }), { noHistory: true }); logEvent(`AI autofill wrote ${rows.length} rows in column ${colName(c)}`); toast(`AI filled ${rows.length} rows in column ${colName(c)}.`);
  };

  /* ----- formatting & tables ----- */
  const doMerge = () => {
    const ex = (sheet.merges || []).find((m) => { const g2 = parseRangeA1(m); return g2 && g2.r1 <= rng.r1 && g2.r2 >= rng.r2 && g2.c1 <= rng.c1 && g2.c2 >= rng.c2; });
    if (ex) { updSheet((s) => ({ ...s, merges: s.merges.filter((m) => m !== ex) })); return toast("Cells unmerged."); }
    if (rng.r1 === rng.r2 && rng.c1 === rng.c2) return toast("Select two or more cells to merge.", "warn");
    let lost = 0; forSel((r, c, a) => { if ((r !== rng.r1 || c !== rng.c1) && sheet.cells[a] && sheet.cells[a].v !== "" && sheet.cells[a].v !== undefined) lost++; });
    const keep = (sheet.merges || []).filter((m) => { const g2 = parseRangeA1(m); return g2 && (g2.r2 < rng.r1 || g2.r1 > rng.r2 || g2.c2 < rng.c1 || g2.c1 > rng.c2); });
    const anchor = sheet.cells[A(rng.r1, rng.c1)] || {}; const patch = { [A(rng.r1, rng.c1)]: { v: anchor.v ?? "", s: { ...(anchor.s || {}), al: "c" } } };
    forSel((r, c, a) => { if ((r !== rng.r1 || c !== rng.c1) && sheet.cells[a]) patch[a] = null; });
    commit((w) => mapSheet(commitCells(w, sheet.id, patch, null), sheet.id, (s) => ({ ...s, merges: [...keep, rangeA1(rng)] })));
    toast(lost ? `Merged ${rangeA1(rng)}. Only the top-left value was kept (${lost} other value${lost > 1 ? "s" : ""} removed; Ctrl+Z to undo).` : "Merged and centred " + rangeA1(rng) + ".", lost ? "warn" : undefined);
  };
  const applyBorders = (kind) => {
    const patch = {};
    forSel((r, c, a) => {
      const cur = sheet.cells[a] || {}; const st = { ...(cur.s || {}) }; const top = r === rng.r1, bot = r === rng.r2, lef = c === rng.c1, rig = c === rng.c2;
      const set = (k, v) => { if (v) st[k] = v; else delete st[k]; };
      if (kind === "none") { ["bt", "bb", "bl", "br"].forEach((k) => delete st[k]); }
      else if (kind === "all") { set("bt", 1); set("bb", 1); set("bl", 1); set("br", 1); }
      else if (kind === "outer" || kind === "thickouter") { const w2 = kind === "thickouter" ? 2 : 1; if (top) set("bt", w2); if (bot) set("bb", w2); if (lef) set("bl", w2); if (rig) set("br", w2); }
      else if (kind === "bottom" || kind === "thickbottom") { if (bot) set("bb", kind === "thickbottom" ? 2 : 1); }
      else if (kind === "top") { if (top) set("bt", 1); }
      else if (kind === "topbottom") { if (top) set("bt", 1); if (bot) set("bb", 1); }
      patch[a] = { v: cur.v ?? "", s: st };
    });
    setCells(patch, { noLog: true }); toast((BORDER_PRESETS.find((b) => b[0] === kind) || [0, "Borders"])[1] + " applied.");
  };
  const hideRows = () => { const list = []; for (let r = rng.r1; r <= rng.r2; r++) list.push(r); updSheet((s) => ({ ...s, hiddenRows: [...new Set([...(s.hiddenRows || []), ...list])] })); toast(`Hid row${list.length > 1 ? "s" : ""} ${rng.r1 + 1}${list.length > 1 ? "–" + (rng.r2 + 1) : ""}. Right-click → Unhide all to show again.`); };
  const hideCols = () => { const list = []; for (let c = rng.c1; c <= rng.c2; c++) list.push(c); updSheet((s) => ({ ...s, hiddenCols: [...new Set([...(s.hiddenCols || []), ...list])] })); toast(`Hid column${list.length > 1 ? "s" : ""} ${colName(rng.c1)}${list.length > 1 ? "–" + colName(rng.c2) : ""}.`); };
  const groupRows = () => { const exists = (sheet.groups || []).findIndex((g2) => g2.r1 === rng.r1 && g2.r2 === rng.r2); if (exists >= 0) { updSheet((s) => ({ ...s, groups: s.groups.filter((_, i) => i !== exists) })); return toast("Group removed."); } updSheet((s) => ({ ...s, groups: [...(s.groups || []), { r1: rng.r1, r2: rng.r2, collapsed: false }] })); toast(`Grouped rows ${rng.r1 + 1}–${rng.r2 + 1}. Use − / + in the row numbers to collapse.`); };
  const tableAtSel = () => (sheet.tables || []).find((t) => { const g2 = parseRangeA1(t.range); return g2 && sel.ar >= g2.r1 && sel.ar <= g2.r2 && sel.ac >= g2.c1 && sel.ac <= g2.c2; });
  const createTable = ({ name, range, totals, banded }) => {
    const g2 = parseRangeA1(range); let rangeOut = range; const patch = {};
    if (totals) { const tr = g2.r2 + 1; let blocked = false; for (let c = g2.c1; c <= g2.c2; c++) { const cl = sheet.cells[A(tr, c)]; if (cl && cl.v !== "" && cl.v !== undefined) blocked = true; } if (blocked) return toast("The row below the table isn't empty, so there's no room for a total row.", "warn");
      for (let c = g2.c1; c <= g2.c2; c++) { const head = toStr(values.get(A(g2.r1, c)) ?? ""); let n = 0, t2 = 0; for (let r = g2.r1 + 1; r <= g2.r2; r++) { const v = values.get(A(r, c)); if (v !== undefined && v !== null && v !== "") { t2++; if (typeof v === "number") n++; } } const numeric = t2 && n / t2 > 0.7; const st = (sheet.cells[A(g2.r2, c)] || {}).s; if (c === g2.c1) patch[A(tr, c)] = { v: "Total", s: { b: 1 } }; else if (numeric && head) patch[A(tr, c)] = { v: `=SUBTOTAL(109,${name}[${head}])`, s: { ...(st && st.fmt ? { fmt: st.fmt } : {}), b: 1 } }; }
      rangeOut = rangeA1({ ...g2, r2: tr }); }
    commit((w) => mapSheet(commitCells(w, sheet.id, patch, { noAuto: true }), sheet.id, (s) => ({ ...s, tables: [...(s.tables || []).filter((x) => x.name !== name), { name, range: rangeOut, totals, banded, slicers: [] }] })));
    toast(`Table ${name} created. Use ${name}[Column] in formulas.`);
  };
  const updTable = (name, fn) => updSheet((s) => ({ ...s, tables: (s.tables || []).map((t) => (t.name === name ? fn(t) : t)) }));
  const setSlice = (tname, c, list) => updSheet((s) => { const sl = { ...(s.slice || {}) }; const t = { ...(sl[tname] || {}) }; if (list && list.length) t[c] = list; else delete t[c]; sl[tname] = t; return { ...s, slice: sl }; }, { noHistory: true });
  const toggleSlice = (tname, c, key, multi) => { const cur = ((sheet.slice || {})[tname] || {})[c] || []; let next; if (multi) next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]; else next = cur.length === 1 && cur[0] === key ? [] : [key]; setSlice(tname, c, next); };
  const sortTable = (t, c, dir) => { const g2 = tableGeom(t); updSheet((s) => sortSheet(s, values, { r1: g2.dr1, r2: g2.dr2, c1: g2.c1, c2: g2.c2 }, c, dir)); };

  /* ----- comments, locks, validation, macros ----- */
  const meId = (team.me && team.me.id) || "me";
  const [mentionSeen, setMentionSeen] = useState(() => LS.get("hmsheets.mentionSeen", 0) || 0);
  const mentionCount = useMemo(() => { if (!team.me || !team.me.id) return 0; let n = 0; for (const sh of wb.sheets) for (const t of Object.values(sh.comments || {})) for (const m of Object.values((t && t.msgs) || {})) if (m && m.by !== team.me.id && m.ts > mentionSeen && String(m.t).includes("@[" + team.me.id + "]")) n++; return n; }, [wb.sheets, team.me, mentionSeen]);
  const addComment = (addr, text) => { const now = Date.now(); const existing = Object.entries(sheet.comments || {}).find(([, t]) => t && t.addr === addr && !t.resolved); updSheet((x) => { const cm = { ...(x.comments || {}) }; if (existing) { const [tid, t] = existing; cm[tid] = { ...t, msgs: { ...t.msgs, [uid()]: { by: meId, t: text, ts: now } } }; } else cm[uid()] = { addr, resolved: false, ts: now, by: meId, msgs: { [uid()]: { by: meId, t: text, ts: now } } }; return { ...x, comments: cm }; }, { noHistory: true }); };
  const replyComment = (sid2, tid, text) => updSheet((x) => { const t = (x.comments || {})[tid]; if (!t) return x; return { ...x, comments: { ...x.comments, [tid]: { ...t, msgs: { ...t.msgs, [uid()]: { by: meId, t: text, ts: Date.now() } } } } }; }, { noHistory: true }, sid2);
  const resolveComment = (sid2, tid, v) => updSheet((x) => { const t = (x.comments || {})[tid]; if (!t) return x; return { ...x, comments: { ...x.comments, [tid]: { ...t, resolved: v } } }; }, { noHistory: true }, sid2);
  const deleteComment = (sid2, tid) => updSheet((x) => { const cm = { ...(x.comments || {}) }; delete cm[tid]; return { ...x, comments: cm }; }, { noHistory: true }, sid2);
  const searchPeople = async (q) => { const u = userRef.current; if (!u || teamRef.current.mode !== "live") return []; try { const hits = await u.search(q || ""); return (hits || []).filter((h) => h && h.id && h.id !== meId).map((h) => ({ id: h.id, name: h.name || "", color: h.color })); } catch (e) { return []; } };
  const addProtect = (pr) => { commit((w) => mapSheet(w, sheet.id, (x) => ({ ...x, protect: [...(x.protect || []), pr] }))); toast(`Locked ${pr.range}. ${team.mode === "live" ? "Only the Owner and Editors can change it now." : "It will stay locked when you share the workbook."}`); };
  const removeProtect = (id) => { commit((w) => mapSheet(w, sheet.id, (x) => ({ ...x, protect: (x.protect || []).filter((p0) => p0.id !== id) }))); toast("Range unlocked."); };
  const saveValidation = (spec) => { updSheet((x) => { const v = { ...x.validation }; forSel((r, c, a) => { const dr = r - rng.r1, dc = c - rng.c1; if (spec.list) v[a] = spec.list; else if (spec.src) v[a] = { src: shiftFormula(spec.src, dr, dc) }; else v[a] = { rule: shiftFormula(spec.rule, dr, dc), msg: spec.msg, strict: spec.strict }; }); return { ...x, validation: v }; }); toast("Validation applied to " + rangeA1(rng) + "."); };
  const recRef = useRef(null); const [recording, setRecording] = useState(null);
  const startRecording = (name) => { recRef.current = { id: uid(), name, steps: [{ t: "sheet", name: sheet.name }] }; setRecording({ ...recRef.current }); toast(`Recording "${name}". Do the steps, then press Stop.`); };
  const stopRecording = () => { const m = recRef.current; recRef.current = null; setRecording(null); if (!m || m.steps.length < 2) return toast("Nothing was recorded.", "warn"); commit((w) => ({ ...w, macros: [...(w.macros || []), m] })); toast(`Macro "${m.name}" saved with ${m.steps.length - 1} steps.`); };
  const runMacro = async (m) => {
    toast(`Running "${m.name}"…`); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const st of m.steps) {
      if (st.t === "sheet") { const shx = wbRef.current.sheets.find((x) => x.name === st.name); if (shx) { setActiveId(shx.id); await wait(80); } continue; }
      const shx = st.sheet ? wbRef.current.sheets.find((x) => x.name === st.sheet) : null;
      if (st.t === "set") { const p0 = parseA1(st.addr); if (shx && p0) writeRaw(shx.id, p0.r, p0.c, st.v, { noRecord: true }); await wait(40); continue; }
      if (st.t === "action") { if (shx) setActiveId(shx.id); const g2 = parseRangeA1(st.range); if (g2) setSel({ ar: g2.r1, ac: g2.c1, fr: g2.r2, fc: g2.c2 }); await wait(90); H.runActionLatest(st.id, st.id.startsWith("style:") ? { val: st.val } : true); await wait(90); }
    }
    toast(`Macro "${m.name}" finished. Ctrl+Z undoes it step by step.`);
  };

  /* ----- analysis tools ----- */
  const saveName = (n, def, desc) => {
    const m = /^=\s*(?:'((?:[^']|'')+)'|([A-Za-z_][\w.]*))?!?\s*(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?)\s*$/.exec(def);
    let entry;
    if (m && (m[1] || m[2] || /^=\s*\$?[A-Za-z]{1,3}\$?\d+/.test(def))) { const shn = m[1] ? m[1].replace(/''/g, "'") : m[2]; const shx = shn ? wb.sheets.find((x) => x.name.toLowerCase() === shn.toLowerCase()) : sheet; if (!shx) return toast("No sheet named " + shn, "warn"); entry = { sheet: shx.id, ref: m[3].replace(/\$/g, "") }; }
    else entry = { formula: def, ...(desc ? { desc } : {}) };
    commit((w) => { const names = { ...w.names }; const old = Object.keys(names).find((k) => k.toLowerCase() === n.toLowerCase()); if (old) delete names[old]; names[n] = entry; return { ...w, names }; });
    toast(entry.formula && /LAMBDA/i.test(entry.formula) ? `${n} is now a function. Use =${n}(…) anywhere.` : `${n} saved.`);
  };
  const createForecast = ({ tl, vr, periods, season, conf }) => {
    const gT = parseRangeA1(tl), gV = parseRangeA1(vr); const pts = [];
    for (let k = 0; k <= gT.r2 - gT.r1; k++) { const d = toDate(values.get(A(gT.r1 + k, gT.c1)) ?? null); const v = values.get(A(gV.r1 + k, gV.c1)); if (!isErr(d) && typeof v === "number") pts.push([d, v]); }
    if (pts.length < 5) return toast("Need at least 5 dated numeric rows to forecast.", "warn");
    pts.sort((a, b) => a[0] - b[0]); const steps = pts.slice(1).map((p, i) => p[0] - pts[i][0]).sort((a, b) => a - b); const step = steps[Math.floor(steps.length / 2)] || 1;
    const vHead = toStr(values.get(A(gV.r1 - 1, gV.c1)) ?? "") || "Value"; const vFmt = ((sheet.cells[A(gV.r1, gV.c1)] || {}).s || {}).fmt;
    const cells = {}; const H = { b: 1, bg: "head" }; const n = pts.length; const last = n + 1;
    ["Date", vHead, "Forecast", "Lower bound", "Upper bound"].forEach((h, c) => { cells[A(0, c)] = { v: h, s: H }; });
    const vs = vFmt ? { fmt: vFmt } : undefined;
    pts.forEach(([d, v], i) => { cells[A(i + 1, 0)] = { v: String(d), s: { fmt: "date" } }; cells[A(i + 1, 1)] = { v: String(v), ...(vs ? { s: vs } : {}) }; });
    cells[A(n, 2)] = { v: "=B" + last, ...(vs ? { s: vs } : {}) }; cells[A(n, 3)] = { v: "=B" + last, ...(vs ? { s: vs } : {}) }; cells[A(n, 4)] = { v: "=B" + last, ...(vs ? { s: vs } : {}) };
    const Y = `$B$2:$B$${last}`, X = `$A$2:$A$${last}`;
    for (let k = 1; k <= periods; k++) { const r = n + k; const rr = r + 1; cells[A(r, 0)] = { v: String(pts[n - 1][0] + k * step), s: { fmt: "date" } }; cells[A(r, 2)] = { v: `=FORECAST.ETS(A${rr},${Y},${X},${season})`, ...(vs ? { s: vs } : {}) }; cells[A(r, 3)] = { v: `=C${rr}-FORECAST.ETS.CONFINT(A${rr},${Y},${X},${conf},${season})`, ...(vs ? { s: vs } : {}) }; cells[A(r, 4)] = { v: `=C${rr}+FORECAST.ETS.CONFINT(A${rr},${Y},${X},${conf},${season})`, ...(vs ? { s: vs } : {}) }; }
    cells.G1 = { v: "Seasonality (periods)", s: H }; cells.G2 = { v: `=FORECAST.ETS.SEASONALITY(${Y},${X})` }; cells.G4 = { v: "Confidence", s: H }; cells.G5 = { v: String(conf), s: { fmt: "pct" } };
    const sh = addSheet("Forecast · " + vHead.replace(/\s*\(.*?\)/g, "").slice(0, 24), cells);
    commit((w) => mapSheet(w, sh.id, (x) => ({ ...x, colW: { 0: 110, 1: 120, 2: 120, 3: 120, 4: 120, 6: 170 }, charts: [{ id: uid(), type: "line", range: "A1:E" + (n + periods + 1), title: "Forecast · " + vHead, show: null }] })), { noHistory: true });
    setDrawer("charts"); toast(`Forecast sheet created: ${periods} periods ahead with ${Math.round(conf * 100)}% bounds.`);
  };
  const applySolver = (res) => { const byS = {}; res.spec.vars.forEach((v, i) => { (byS[v.sid] = byS[v.sid] || {})[A(v.r, v.c)] = { v: String(+res.x[i].toPrecision(10)) }; }); commit((w) => { let x = w; for (const [sid2, patch] of Object.entries(byS)) x = commitCells(x, sid2, patch, null); return x; }); toast("Solver solution applied. Ctrl+Z restores the original values."); };
  const saveScenario = (sc) => { commit((w) => ({ ...w, scenarios: [...(w.scenarios || []), sc] })); toast(`Scenario "${sc.name}" saved.`); };
  const applyScenario = (sc) => { const byS = {}; sc.cells.forEach((c) => { (byS[c.sid] = byS[c.sid] || {})[c.addr] = { v: c.v }; }); commit((w) => { let x = w; for (const [sid2, patch] of Object.entries(byS)) x = commitCells(x, sid2, patch, null); return x; }); toast(`Showing scenario "${sc.name}".`); };
  const scenarioSummary = (resultsTxt) => {
    const list = wb.scenarios || []; const results = resultsTxt.split(",").map((x) => parseTargetRef(wb, x.trim(), sheet.id)).filter(Boolean); if (!list.length || !results.length) return;
    const changing = []; list.forEach((sc) => sc.cells.forEach((c) => { if (!changing.find((x) => x.sid === c.sid && x.addr === c.addr)) changing.push({ sid: c.sid, addr: c.addr }); }));
    const label = (ref) => { const p = parseA1(ref.addr); return (labelFor(wb, engine, ref.sid, p.r, p.c) || ref.addr) + " (" + ref.addr + ")"; };
    const valAt = (eng, ref) => { const p = parseA1(ref.addr); return eng.sheetValue(ref.sid, p.r, p.c); };
    const fmtOf = (ref) => ((((wb.sheets.find((x) => x.id === ref.sid) || {}).cells || {})[ref.addr] || {}).s || {}).fmt;
    const cells = {}; const H = { b: 1, bg: "head" };
    cells.A1 = { v: "Scenario summary", s: { b: 1, size: "lg" } }; cells.A3 = { v: "", s: H }; cells.B3 = { v: "Current values", s: H }; list.forEach((sc, j) => { cells[A(2, j + 2)] = { v: sc.name, s: H }; });
    const engs = list.map((sc) => createEngine(wb, new Map(sc.cells.map((c) => { const p = parseA1(c.addr); return [keyOf(c.sid, p.r, p.c), c.v]; }))));
    let r = 3; cells[A(r, 0)] = { v: "Changing cells", s: { b: 1, c: "muted" } }; r++;
    for (const ref of changing) { cells[A(r, 0)] = { v: label(ref) }; const f = fmtOf(ref); const put = (c, v) => { cells[A(r, c)] = { v: typeof v === "number" ? String(v) : toStr(v), ...(f ? { s: { fmt: f } } : {}) }; }; put(1, valAt(engine, ref)); engs.forEach((e2, j) => put(j + 2, valAt(e2, ref))); r++; }
    cells[A(r, 0)] = { v: "Result cells", s: { b: 1, c: "muted" } }; r++;
    for (const ref of results) { cells[A(r, 0)] = { v: label(ref), s: { b: 1 } }; const f = fmtOf(ref); const put = (c, v) => { cells[A(r, c)] = { v: typeof v === "number" ? String(v) : isErr(v) ? v.err : toStr(v), s: { b: 1, ...(f ? { fmt: f } : {}) } }; }; put(1, valAt(engine, ref)); engs.forEach((e2, j) => put(j + 2, valAt(e2, ref))); r++; }
    const sh = addSheet("Scenario Summary", cells); commit((w) => mapSheet(w, sh.id, (x) => ({ ...x, colW: { 0: 280, 1: 150, 2: 150, 3: 150, 4: 150, 5: 150 }, freezeRows: 0, freezeRow: false })), { noHistory: true }); toast("Scenario summary sheet created.");
  };
  const loadTransform = (q, out) => {
    const cells = {}; const H = { b: 1, bg: "head" };
    out.head.forEach((h, c) => { cells[A(0, c)] = { v: h, s: H }; });
    out.rows.forEach((row, i) => row.forEach((v, c) => { if (v === null || v === undefined || v === "") return; cells[A(i + 1, c)] = { v: typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v) }; }));
    if (sheet.query && modal && modal.refresh) { commit((w) => mapSheet(w, sheet.id, (x) => ({ ...x, cells, query: q }))); return toast(`Refreshed: ${out.rows.length} rows.`); }
    const name = "Query · " + (q.source.table || "Range"); const sh = addSheet(name, cells); commit((w) => mapSheet(w, sh.id, (x) => ({ ...x, query: q })), { noHistory: true }); toast(`Loaded ${out.rows.length} rows. Use "Refresh query" after the source changes.`);
  };
  const refreshQuery = () => { if (!sheet.query) return toast("This sheet isn't a query result.", "warn"); const out = runTransform(wb, engine, sheet.query); if (out.error) return toast("Refresh failed: " + out.error, "warn"); const cells = {}; const H = { b: 1, bg: "head" }; out.head.forEach((h, c) => { cells[A(0, c)] = { v: h, s: H }; }); out.rows.forEach((row, i) => row.forEach((v, c) => { if (v === null || v === undefined || v === "") return; cells[A(i + 1, c)] = { v: typeof v === "number" ? String(v) : String(v) }; })); updSheet((x) => ({ ...x, cells })); toast(`Query refreshed: ${out.rows.length} rows.`); };
  const flashFill = async () => {
    const c = sel.ac; const b = blockFor(); if (!b) return toast("Type one or two examples in a column next to your data, then run Flash Fill.", "warn");
    const r1 = Math.max(1, b.r1), r2 = b.r2; const examples = []; const blanks = [];
    const srcOf = (r) => { const out = []; for (let cc = b.c1; cc <= b.c2; cc++) out.push(cc === c ? "" : toStr(formatValue(values.get(A(r, cc)) ?? null, ((sheet.cells[A(r, cc)] || {}).s || {}).fmt))); return out; };
    for (let r = r1; r <= r2; r++) { const v = sheet.cells[A(r, c)]; if (v && v.v !== "" && v.v !== undefined && !isFormula(v.v)) examples.push({ r, src: srcOf(r), out: String(v.v) }); else if (!v || v.v === "" || v.v === undefined) blanks.push(r); }
    if (!examples.length) return toast("Type at least one example of the result in this column first (Ctrl+E fills the rest).", "warn");
    if (!blanks.length) return toast("Nothing left to fill in this column.");
    const { prog, run } = flashFillPrograms(examples);
    if (prog) { const patch = {}; let n = 0; for (const r of blanks) { const t = run(prog, srcOf(r)); if (t !== null && t !== "") { patch[A(r, c)] = { v: t }; n++; } } setCells(patch); logEvent(`Flash Fill filled ${n} cells in column ${colName(c)}`); return toast(`Flash Fill: ${n} cells filled from the pattern.`); }
    const sample = await getCap("sample");
    if (!sample) return toast("No simple pattern found, and AI Flash Fill needs Claude (open the page in claude.ai).", "warn");
    toast("No simple pattern found. Asking Claude to follow your examples…");
    try {
      const head = []; for (let cc = b.c1; cc <= b.c2; cc++) head.push(toStr(values.get(A(0, cc)) ?? colName(cc)));
      const fmtRow = (r) => srcOf(r).map((v, i) => head[i] + "=" + v).filter((x, i) => b.c1 + i !== c).join(" | ");
      const prompt = `Fill a spreadsheet column by following the user's examples exactly (same format, casing and style).
Examples:
${examples.slice(0, 10).map((e) => fmtRow(e.r) + "  →  " + e.out).join("\n")}

Fill these rows:
${blanks.slice(0, 300).map((r) => "row " + (r + 1) + ": " + fmtRow(r)).join("\n")}

Reply with ONLY JSON: {"values":[{"row":<row>,"value":"<text>"}]}`;
      const res = await sample(prompt, { modelTier: "default", cache: false }); const m2 = /\{[\s\S]*\}/.exec(res && res.text || ""); const obj = m2 ? JSON.parse(m2[0]) : null;
      if (!obj || !Array.isArray(obj.values)) throw new Error("bad reply");
      const patch = {}; obj.values.forEach((x) => { if (typeof x.row === "number" && blanks.includes(x.row - 1)) patch[A(x.row - 1, c)] = { v: String(x.value) }; }); setCells(patch); toast(`AI Flash Fill: ${Object.keys(patch).length} cells filled. Check a few before relying on them.`);
    } catch (e) { toast("AI Flash Fill failed. Add another example and try again.", "warn"); }
  };
  const analyzeMenu = (e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4, items: [
    { header: "Analyze" }, { label: "Name Manager (LAMBDA functions)…", icon: Tag, run: () => runAction("names") }, { label: "Forecast Sheet…", icon: LineIcon, run: () => runAction("forecast") }, { label: "Solver…", icon: Target, run: () => runAction("solver") }, { label: "What-If Data Table…", icon: Table2, run: () => runAction("datatable") }, { label: "Scenario Manager…", icon: Layers, run: () => runAction("scenarios") }, "-",
    { header: "Data" }, { label: "Transform data (Power Query)…", icon: Workflow, run: () => runAction("transform") }, sheet.query ? { label: "Refresh query", icon: RotateCcw, run: refreshQuery } : null, { label: "Flash Fill (Ctrl+E)", icon: Wand2, run: flashFill }, { label: "Python in a cell…", icon: Braces, run: () => runAction("python") }, "-", { header: "Team" }, { label: "Macros (record & replay)…", icon: Workflow, run: () => runAction("macros") }, { label: "Lock cells (protected ranges)…", icon: Lock, run: () => runAction("protect") }, { label: "Data validation & dependent dropdowns…", icon: ListFilter, run: () => runAction("validation") },
  ] }); };

  /* ----- action runner (palette, toolbar, copilot) ----- */
  const runAction = (id, fromMacro) => {
    if (recRef.current && !fromMacro && !["macros", "macro:record", "macro:stop", "present", "copilot", "pivot", "audit", "whatif", "snapshots", "comments", "names", "solver", "forecast", "scenarios", "transform", "python", "datatable", "goalseek", "find", "import"].includes(id) && !id.startsWith("export") && !id.startsWith("macro:run:")) {
      // toggles are recorded as the state they produce, so replaying never flips them back
      const tog = { "fmt:bold": ["b", activeStyle.b ? null : 1], "fmt:italic": ["i", activeStyle.i ? null : 1], wrap: ["wrap", activeStyle.wrap ? null : 1], "al:l": ["al", activeStyle.al === "l" ? null : "l"], "al:c": ["al", activeStyle.al === "c" ? null : "c"], "al:r": ["al", activeStyle.al === "r" ? null : "r"] };
      const fm = /^fmt:(inr|lakh|usd|pct|date)$/.exec(id);
      const step = tog[id] ? { t: "action", id: "style:" + tog[id][0], val: tog[id][1] } : fm ? { t: "action", id: "style:fmt", val: activeStyle.fmt === fm[1] ? null : fm[1] } : { t: "action", id };
      recRef.current.steps.push({ ...step, range: rangeA1(rng), sheet: sheet.name }); setRecording({ ...recRef.current });
    }
    if (id.startsWith("fn:")) return insertFunction(id.slice(3));
    if (id.startsWith("hm:")) return hospitality(id.slice(3));
    switch (id) {
      case "fmt:inr": return setFmt("inr"); case "fmt:lakh": return setFmt("lakh"); case "fmt:usd": return setFmt("usd"); case "fmt:pct": return setFmt("pct"); case "fmt:date": return setFmt("date"); case "fmt:bold": return toggleStyle("b");
      case "type:checkbox": return setType("checkbox"); case "type:status": return setType("status"); case "type:progress": return setType("progress");
      case "cf": return setModal({ type: "cf" }); case "dedupe": return doDedupe(); case "trim": return doTrim(); case "fillblanks": return doFillBlanks();
      case "split": return setModal({ type: "split", sample: (sheet.cells[activeAddr] || {}).v });
      case "sort:asc": return doSort("asc"); case "sort:desc": return doSort("desc");
      case "filter:value": return filterByValue("eq"); case "filter:clear": updSheet((s) => ({ ...s, filter: null })); return toast("Filter cleared.");
      case "validation": return setModal({ type: "validation" });
      case "freeze:row": updSheet((s) => ({ ...s, freezeRows: frRows ? 0 : 1, freezeCols: frCols, freezeRow: !frRows })); return toast(frRows ? "Rows unfrozen." : "Top row frozen.");
      case "freeze:col": updSheet((s) => ({ ...s, freezeCols: frCols ? 0 : 1, freezeRows: frRows, freezeCol: !frCols })); return toast(frCols ? "Columns unfrozen." : "First column frozen.");
      case "freeze:here": updSheet((s) => ({ ...s, freezeRows: sel.ar, freezeCols: sel.ac, freezeRow: sel.ar > 0, freezeCol: sel.ac > 0 })); return toast(`Frozen ${sel.ar} row${sel.ar === 1 ? "" : "s"} and ${sel.ac} column${sel.ac === 1 ? "" : "s"}.`);
      case "table:create": return setModal({ type: "table" });
      case "fmt:custom": return setModal({ type: "nf" });
      case "merge": return doMerge();
      case "wrap": return toggleStyle("wrap");
      case "borders": return applyBorders("all");
      case "hide:rows": return hideRows();
      case "hide:cols": return hideCols();
      case "unhide": updSheet((s) => ({ ...s, hiddenRows: [], hiddenCols: [] })); return toast("All rows and columns shown.");
      case "group:rows": return groupRows();
      case "names": return setModal({ type: "names" });
      case "fmt:italic": return toggleStyle("i");
      case "al:l": case "al:c": case "al:r": { const k = id.slice(3); return styleSel((x) => ({ ...x, al: x.al === k ? undefined : k })); }
      case "macros": return setModal({ type: "macros" });
      case "macro:stop": return stopRecording();
      case "comments": setDrawer("comments"); return;
      case "protect": return setModal({ type: "protect" });
      case "forecast": { let tl = "", vr = ""; const b = blockFor(); if (rng.c2 === rng.c1 + 1 && rng.r2 > rng.r1) { tl = A(rng.r1, rng.c1) + ":" + A(rng.r2, rng.c1); vr = A(rng.r1, rng.c2) + ":" + A(rng.r2, rng.c2); } else if (b) { let dc = -1, nc = -1; for (let c = b.c1; c <= b.c2; c++) { const st = ((sheet.cells[A(b.r1, c)] || {}).s || {}); if (dc < 0 && st.fmt === "date") dc = c; else if (dc >= 0 && nc < 0 && typeof values.get(A(b.r1, c)) === "number") nc = c; } if (dc >= 0 && nc >= 0) { tl = A(b.r1, dc) + ":" + A(b.r2, dc); vr = A(b.r1, nc) + ":" + A(b.r2, nc); } } return setModal({ type: "forecast", defaults: { timeline: tl, values: vr } }); }
      case "solver": { const gd = goalDefaults(); return setModal({ type: "solver", defaults: { obj: gd.target || activeAddr, vars: gd.changing || "" } }); }
      case "datatable": { const gd = goalDefaults(); return setModal({ type: "datatable", defaults: { result: gd.target, input: gd.changing && /^[A-Z]/.test(gd.changing) && !wb.names[gd.changing] ? gd.changing : (wb.names[gd.changing] ? wb.names[gd.changing].ref : "") } }); }
      case "scenarios": return setModal({ type: "scenarios" });
      case "transform": return setModal({ type: "transform", refresh: false });
      case "query:refresh": return refreshQuery();
      case "flashfill": return flashFill();
      case "python": { const cur = sheet.cells[activeAddr]; const m2 = cur && typeof cur.v === "string" && /^=PY\("([\s\S]*)"\)\s*$/.exec(cur.v); return setModal({ type: "python", initial: m2 ? m2[1].replace(/""/g, '"') : null }); }
      case "zoom:in": return setZoom((z) => Math.min(2, +(z + 0.1).toFixed(2)));
      case "zoom:out": return setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2)));
      case "find": return setModal({ type: "find" });
      case "chart": return addChart(); case "pivot": return setDrawer("pivot"); case "copilot": return setDrawer("copilot");
      case "insights": setDrawer("copilot"); return setCopilotTrigger({ n: Date.now(), text: "Auto-Insights" });
      case "whatsapp": return openWhatsApp();
      case "export:xlsx": return exportAs("xlsx"); case "export:csv": return exportAs("csv"); case "export:json": return exportAs("json");
      case "import": return fileRef.current && fileRef.current.click();
      case "sheet:add": return addSheet();
      case "wb:new": return setModal({ type: "confirm", title: "Start a blank workbook?", body: team.mode === "live" ? "This replaces the shared workbook for everyone on the team. Undo (Ctrl+Z) brings it back during this session. Consider saving a checkpoint first." : "The current workbook is replaced. You can bring it back with Undo (Ctrl+Z) during this session, or export it first.", confirm: "New blank workbook", run: () => { const n = makeBlankWorkbook(); commit(() => n); setActiveId(n.sheets[0].id); setSel({ ar: 0, ac: 0, fr: 0, fc: 0 }); setDiffId(null); } });
      case "wb:sample": return setModal({ type: "confirm", title: "Reload the sample workbook?", body: team.mode === "live" ? "This replaces the shared workbook for everyone on the team with the sample. Undo (Ctrl+Z) brings it back during this session." : "This replaces the current workbook with the Hospitality Minds portfolio sample. Undo (Ctrl+Z) brings yours back.", confirm: "Reload sample", run: () => { const n = makeStarterWorkbook(); commit(() => n); setActiveId(n.sheets[0].id); setDiffId(null); } });
      case "dark": return setDark((d) => !d);
      case "slider": return sliderFor(sel.ar, sel.ac); case "whatif": return setDrawer("whatif");
      case "goalseek": return setModal({ type: "goalseek", defaults: goalDefaults() });
      case "xray": setXray((x) => !x); return;
      case "audit": setAuditTick((t) => t + 1); return setDrawer("audit");
      case "snapshot": saveSnapshot("Checkpoint " + (wb.snapshots.length + 1) + " · " + new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })); return setDrawer("snapshots");
      case "diff": { if (!wb.snapshots.length) { setDrawer("snapshots"); return toast("Save a checkpoint first, then make changes and compare.", "warn"); } const last = wb.snapshots[wb.snapshots.length - 1]; setDiffId((d) => (d ? null : last.id)); return setDrawer("snapshots"); }
      case "present": setEdit(null); return setPresent(true);
      case "view:board": return openView("board"); case "view:calendar": return openView("calendar"); case "view:timeline": return openView("timeline"); case "view:gallery": return openView("gallery"); case "view:grid": return setView("grid");
      case "page": { if (sel.ar < 1) return toast("Select a data row (not the header) to open it as a page.", "warn"); return setRowPage(sel.ar); }
      case "form": return sheetTable(sheet, values) ? setModal({ type: "form", preset: {} }) : toast("Add a header row first. The form is built from it.", "warn");
      case "automations": return sheetTable(sheet, values) ? setModal({ type: "automations" }) : toast("Add a header row first.", "warn");
      case "aifill": return sheetTable(sheet, values) ? setModal({ type: "aifill" }) : toast("Add a header row and some rows first.", "warn");
      default:
        if (id.startsWith("style:")) { const key = id.slice(6); return styleSel((x) => ({ ...x, [key]: fromMacro && fromMacro.val !== undefined ? fromMacro.val ?? undefined : undefined })); }
        if (id.startsWith("color:")) return styleSel((x) => ({ ...x, c: id.slice(6) || undefined }));
        if (id.startsWith("fill:")) return styleSel((x) => ({ ...x, bg: id.slice(5) || undefined }));
        if (id.startsWith("borders:")) return applyBorders(id.slice(8));
        if (id.startsWith("macro:run:")) { const m = (wb.macros || []).find((x) => x.id === id.slice(10)); return m ? runMacro(m) : null; }
        return toast("Unknown action " + id, "warn");
    }
  };

  /* ----- context menu ----- */
  const openContext = (x, y) => {
    const cell = sheet.cells[activeAddr]; const isF = cell && isFormula(cell.v); const lit = cell && !isF ? parseLiteral(cell.v) : null;
    const multi = rng.r2 > rng.r1 || rng.c2 > rng.c1; const nr = rng.r2 - rng.r1 + 1, nc = rng.c2 - rng.c1 + 1;
    const nameEntry = Object.entries(wb.names).find(([, d]) => d.sheet === sheet.id && d.ref === activeAddr);
    const items = [
      { label: "Cut", icon: Scissors, kbd: "Ctrl+X", run: () => doCopy(true) }, { label: "Copy", icon: Copy, kbd: "Ctrl+C", run: () => doCopy(false) },
      { label: "Paste", icon: ClipboardPaste, kbd: "Ctrl+V", disabled: !clip.current, run: () => clip.current && pasteInternal(clip.current) },
      { label: "Clear contents", icon: Eraser, kbd: "Del", run: clearSel }, "-",
      { header: "Power tools" },
      typeof lit === "number" ? { label: sheet.sliders[activeAddr] ? "Edit Live Slider…" : "Convert to Live Slider…", icon: SlidersHorizontal, accent: true, run: () => sliderFor(sel.ar, sel.ac) } : null,
      sheet.sliders[activeAddr] ? { label: "Remove slider", icon: X, run: () => { updSheet((s) => { const sl = { ...s.sliders }; delete sl[activeAddr]; return { ...s, sliders: sl }; }); } } : null,
      isF ? { label: "Goal Seek…", icon: Target, accent: true, run: () => setModal({ type: "goalseek", defaults: goalDefaults() }) } : null,
      { label: xray ? "Hide Formula X-Ray" : "Formula X-Ray", icon: ScanEye, accent: true, run: () => setXray((v) => !v) },
      diffMap && diffMap.get(activeAddr) ? { label: "Restore cell from checkpoint", icon: RotateCcw, accent: true, run: () => setCells({ [activeAddr]: { v: diffMap.get(activeAddr).before } }) } : null,
      activeCell && typeof activeCell.v === "string" && /^=PY\(/i.test(activeCell.v) ? { label: "Edit Python…", icon: Braces, accent: true, run: () => runAction("python") } : null,
      sel.ar > 0 ? { label: "Open row as page", icon: FileText, accent: true, run: () => setRowPage(sel.ar) } : null,
      { label: cmtMap && cmtMap.get(activeAddr) ? "Show comment thread" : "Comment… (@mention a teammate)", icon: MessageCircle, accent: true, run: () => setDrawer("comments") },
      { label: lockMap && lockMap.get(activeAddr) ? "Locked range… (unlock)" : "Lock these cells…", icon: Lock, run: () => setModal({ type: "protect" }) },
      { label: (sheet.notes || {})[activeAddr] ? "Edit note…" : "Add note…", icon: StickyNote, run: () => setModal({ type: "note" }) },
      { label: "Edit history for this cell…", icon: ListOrdered, run: () => setModal({ type: "cellhist" }) },
      { label: nameEntry ? `Rename variable “${nameEntry[0]}”…` : "Name this cell (Named Variable)…", icon: Tag, run: () => setModal({ type: "name" }) }, "-",
      { label: `Insert ${nr > 1 ? nr + " rows" : "row"} above`, icon: Rows3, run: () => structural("row", rng.r1, nr) }, { label: `Insert ${nr > 1 ? nr + " rows" : "row"} below`, icon: Rows3, run: () => structural("row", rng.r2 + 1, nr) },
      { label: `Delete ${nr > 1 ? nr + " rows" : "row " + (rng.r1 + 1)}`, icon: Trash2, run: () => structural("row", rng.r1, -nr) },
      { label: `Insert ${nc > 1 ? nc + " columns" : "column"} left`, icon: Columns3, run: () => structural("col", rng.c1, nc) }, { label: `Insert ${nc > 1 ? nc + " columns" : "column"} right`, icon: Columns3, run: () => structural("col", rng.c2 + 1, nc) },
      { label: `Delete ${nc > 1 ? nc + " columns" : "column " + colName(rng.c1)}`, icon: Trash2, run: () => structural("col", rng.c1, -nc) }, "-",
      { label: "Sort small → big / A → Z", icon: ArrowDownAZ, run: () => doSort("asc") }, { label: "Sort big → small / Z → A", icon: ArrowUpAZ, run: () => doSort("desc") },
      { label: `Show only “${formatValue(values.get(activeAddr) ?? null, activeStyle.fmt) || "(blank)"}”`, icon: Filter, run: () => filterByValue("eq") }, { label: `Hide “${formatValue(values.get(activeAddr) ?? null, activeStyle.fmt) || "(blank)"}”`, icon: EyeOff, run: () => filterByValue("neq") },
      sheet.filter ? { label: "Clear filter", icon: Eye, run: () => updSheet((s) => ({ ...s, filter: null })) } : null, "-",
      { header: "Layout" },
      { label: frRows || frCols ? "Unfreeze panes" : `Freeze panes above and left of ${activeAddr}`, icon: Snowflake, run: () => (frRows || frCols ? updSheet((s) => ({ ...s, freezeRows: 0, freezeCols: 0, freezeRow: false, freezeCol: false })) : runAction("freeze:here")) },
      { label: `Hide row${nr > 1 ? "s " + (rng.r1 + 1) + "–" + (rng.r2 + 1) : " " + (rng.r1 + 1)}`, icon: EyeOff, run: hideRows }, { label: `Hide column${nc > 1 ? "s " + colName(rng.c1) + "–" + colName(rng.c2) : " " + colName(rng.c1)}`, icon: EyeOff, run: hideCols },
      (sheet.hiddenRows || []).length || (sheet.hiddenCols || []).length ? { label: "Unhide all rows and columns", icon: Eye, run: () => runAction("unhide") } : null,
      nr > 1 ? { label: (sheet.groups || []).some((g2) => g2.r1 === rng.r1 && g2.r2 === rng.r2) ? "Ungroup these rows" : `Group rows ${rng.r1 + 1}–${rng.r2 + 1} (outline)`, icon: Rows3, run: groupRows } : null,
      multi ? { label: "Merge & centre", icon: Columns3, run: doMerge } : null,
      { label: "Custom number format…", icon: Hash, run: () => setModal({ type: "nf" }) },
      tableAtSel() ? { header: "Table " + tableAtSel().name } : { label: "Format as table…", icon: Table2, run: () => runAction("table:create") },
      tableAtSel() ? { label: "Add slicer for this column", icon: Filter, run: () => { const t = tableAtSel(); updTable(t.name, (x) => ({ ...x, slicers: [...new Set([...(x.slicers || []), sel.ac])] })); } } : null,
      tableAtSel() ? { label: tableAtSel().totals ? "Remove total row" : "Add total row", icon: Calculator, run: () => { const t = tableAtSel(); const g2 = parseRangeA1(t.range); if (t.totals) { const patch = {}; for (let c = g2.c1; c <= g2.c2; c++) patch[A(g2.r2, c)] = null; commit((w) => mapSheet(commitCells(w, sheet.id, patch, { noAuto: true }), sheet.id, (s) => ({ ...s, tables: s.tables.map((x) => (x.name === t.name ? { ...x, totals: false, range: rangeA1({ ...g2, r2: g2.r2 - 1 }) } : x)) }))); } else createTable({ name: t.name, range: t.range, totals: true, banded: t.banded !== false }); } } : null,
      tableAtSel() ? { label: "Convert table to normal range", icon: Eraser, run: () => { const t = tableAtSel(); updSheet((s) => ({ ...s, tables: s.tables.filter((x) => x.name !== t.name) })); toast(`${t.name} is now a normal range. Formulas using ${t.name}[…] will show #REF!.`, "warn"); } } : null,
      "-",
      { label: "Conditional formatting…", icon: Highlighter, run: () => setModal({ type: "cf" }) }, { label: "Dropdown list…", icon: ListFilter, run: () => setModal({ type: "validation" }) },
      multi ? { label: "Insert chart from selection", icon: BarChart3, run: addChart } : null,
    ];
    setMenu({ x, y, items });
  };

  /* ----- clipboard ----- */
  const buildClip = (cut) => {
    const rows = []; const cells = [];
    for (let r = rng.r1; r <= rng.r2; r++) { if (hidden && hidden.has(r)) continue; const row = [], crow = []; for (let c = rng.c1; c <= rng.c2; c++) { const v = values.get(A(r, c)); row.push(v === undefined || v === null || isSpark(v) ? "" : isErr(v) ? v.err : typeof v === "number" ? plainNumber(v) : toStr(v)); const cl = sheet.cells[A(r, c)]; crow.push(cl ? JSON.parse(JSON.stringify(cl)) : null); } rows.push(row); cells.push(crow); }
    const text = rows.map((r) => r.map((x) => (/[\t\n"]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x)).join("\t")).join("\n");
    return { text, cells, src: { sid: sheet.id, r1: rng.r1, c1: rng.c1, r2: rng.r2, c2: rng.c2 }, cut };
  };
  const doCopy = (cut) => { const c = buildClip(cut); clip.current = c; copyText(c.text); toast((cut ? "Cut " : "Copied ") + rangeA1(rng) + (cut ? ". Paste to move it." : ".")); };
  const pasteInternal = (cb) => {
    const h = cb.cells.length, w = cb.cells[0].length; const patch = {};
    const tileR = rng.r2 - rng.r1 + 1 > h && (rng.r2 - rng.r1 + 1) % h === 0 ? (rng.r2 - rng.r1 + 1) / h : 1; const tileC = rng.c2 - rng.c1 + 1 > w && (rng.c2 - rng.c1 + 1) % w === 0 ? (rng.c2 - rng.c1 + 1) / w : 1;
    for (let tr = 0; tr < tileR; tr++) for (let tc = 0; tc < tileC; tc++) for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
      const cl = cb.cells[i][j]; const r = rng.r1 + tr * h + i, c = rng.c1 + tc * w + j; const dr = r - (cb.src.r1 + i), dc = c - (cb.src.c1 + j);
      patch[A(r, c)] = cl ? { v: isFormula(cl.v) && !cb.cut ? shiftFormula(cl.v, dr, dc) : cl.v, s: cl.s ? { ...cl.s } : {} } : null;
    }
    commit((wk) => {
      let next = wk;
      if (cb.cut && cb.src.sid) { const cl = {}; for (let r = cb.src.r1; r <= cb.src.r2; r++) for (let c = cb.src.c1; c <= cb.src.c2; c++) { const a = A(r, c); if (!(cb.src.sid === sheet.id && patch[a] !== undefined)) cl[a] = null; } next = mapSheet(next, cb.src.sid, (s) => patchCells(s, cl)); }
      return mapSheet(next, sheet.id, (s) => patchCells(s, patch));
    });
    if (cb.cut) clip.current = null;
    setSel({ ar: rng.r1, ac: rng.c1, fr: rng.r1 + h * tileR - 1, fc: rng.c1 + w * tileC - 1 });
  };
  const pasteText = (text) => {
    const norm = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
    if (clip.current && clip.current.text === norm) return pasteInternal(clip.current);
    const rows = parseDelimited(norm, norm.indexOf("\t") >= 0 ? "\t" : norm.split("\n")[0].indexOf(",") >= 0 && !/^=/.test(norm) ? "," : "\t");
    const patch = {}; rows.forEach((row, i) => row.forEach((v, j) => { const a = A(rng.r1 + i, rng.c1 + j); const cur = sheet.cells[a]; const n = normalizeTyped(v, cur && cur.s); patch[a] = { v: n.v, s: n.s }; }));
    setCells(patch); const h = rows.length, w = Math.max(...rows.map((r) => r.length)); setSel({ ar: rng.r1, ac: rng.c1, fr: rng.r1 + h - 1, fc: rng.c1 + w - 1 }); toast(`Pasted ${h}×${w} cells.`);
  };

  /* ----- H: latest handlers for stable api ----- */
  const H = useRef({}).current;
  Object.assign(H, {
    cellMouseDown(r, c, e) {
      if (e.button === 2) { if (!(r >= rng.r1 && r <= rng.r2 && c >= rng.c1 && c <= rng.c2)) { if (edit) commitEdit(0, 0); select(r, c); } return; }
      const act = e.target.closest && e.target.closest("[data-act]") ? e.target.closest("[data-act]").dataset.act : null;
      if (act === "fill") { e.preventDefault(); drag.current = { mode: "fill", src: { ...rng } }; return; }
      if (edit && isFormula(edit.text) && insertable(edit.text, edit.caret) && !(r === edit.r && c === edit.c)) {
        e.preventDefault(); const caret = edit.caret ?? edit.text.length; const base = edit.text.slice(0, caret); const tail = edit.text.slice(caret);
        const pfx = sheet.id !== edit.sid ? quoteSheet(sheet.name) + "!" : "";
        const txt = base + pfx + A(r, c); setEdit({ ...edit, text: txt + tail, caret: txt.length }); drag.current = { mode: "ptr", base, tail, pfx, ar: r, ac: c };
        setTimeout(() => { const el = edit.src === "bar" ? barRef.current : cellEdRef.current; if (el) { el.focus(); try { el.setSelectionRange(txt.length, txt.length); } catch (er) { /* ignore */ } } }, 0); return;
      }
      if (edit) commitEdit(0, 0);
      if (act === "toggle") { e.preventDefault(); const a = A(r, c); const v = values.get(a); select(r, c); setCells({ [a]: { v: v === true ? "FALSE" : "TRUE" } }); focusGrid(); return; }
      if (act === "tf") { e.preventDefault(); const t = (sheet.tables || []).find((x) => { const g2 = parseRangeA1(x.range); return g2 && g2.r1 === r && c >= g2.c1 && c <= g2.c2; }); if (t) { const rect = e.target.closest("td").getBoundingClientRect(); setTfPop({ x: rect.left, y: rect.bottom + 2, t: t.name, c }); } return; }
      if (act === "dd") { e.preventDefault(); select(r, c); const opts = valOpts(A(r, c)) || []; const rect = e.target.closest("td").getBoundingClientRect(); setMenu({ x: rect.left, y: rect.bottom + 2, items: [{ header: "Choose value" }, ...opts.map((o) => ({ label: o, icon: CircleDot, run: () => writeRaw(sheet.id, r, c, o) })), "-", { label: "Clear", icon: Eraser, run: () => writeRaw(sheet.id, r, c, "") }] }); return; }
      e.preventDefault(); select(r, c, e.shiftKey); drag.current = { mode: "sel" }; focusGrid();
    },
    cellMouseOver(r, c) {
      const d = drag.current; if (!d) return;
      if (d.mode === "sel") { pendingScroll.current = true; setSel((s) => (s.fr === r && s.fc === c ? s : { ...s, fr: r, fc: c })); }
      else if (d.mode === "ptr") { const g = { r1: Math.min(d.ar, r), c1: Math.min(d.ac, c), r2: Math.max(d.ar, r), c2: Math.max(d.ac, c) }; const t = d.base + d.pfx + rangeA1(g); setEdit((e) => (e ? { ...e, text: t + d.tail, caret: t.length } : e)); }
      else if (d.mode === "fill") {
        const s = d.src; const dv = r > s.r2 ? r - s.r2 : r < s.r1 ? s.r1 - r : 0; const dh = c > s.c2 ? c - s.c2 : c < s.c1 ? s.c1 - c : 0;
        let dst = null; if (dv >= dh && dv > 0) dst = { r1: Math.min(s.r1, r), r2: Math.max(s.r2, r), c1: s.c1, c2: s.c2 }; else if (dh > 0) dst = { r1: s.r1, r2: s.r2, c1: Math.min(s.c1, c), c2: Math.max(s.c2, c) };
        setFillPreview(dst);
      }
    },
    mouseUp() {
      const d = drag.current; drag.current = null; if (!d) return;
      if (d.mode === "fill") { setFillPreview((fp) => { if (fp) { setTimeout(() => { updSheet((s) => fillFrom(s, d.src, fp)); setSel({ ar: fp.r1, ac: fp.c1, fr: fp.r2, fc: fp.c2 }); }, 0); } return null; }); }
      if (d.mode === "resizeCol" || d.mode === "resizeRow") document.body.style.cursor = "";
    },
    mouseMove(e) {
      const d = drag.current; if (!d) return;
      if (d.mode === "resizeCol") { const w = Math.max(32, Math.round(d.start + e.clientX - d.x)); commit((wk) => mapSheet(wk, d.sid, (s) => ({ ...s, colW: { ...s.colW, [d.c]: w } })), { noHistory: true }); }
      if (d.mode === "resizeRow") { const h = Math.max(18, Math.round(d.start + e.clientY - d.y)); commit((wk) => mapSheet(wk, d.sid, (s) => ({ ...s, rowH: { ...s.rowH, [d.r]: h } })), { noHistory: true }); }
    },
    cellDblClick(r, c) { const cl = sheet.cells[A(r, c)]; if (cl && cl.s && cl.s.type === "checkbox") return; if (sheet.sliders[A(r, c)]) return; startEdit(r, c, cl ? String(cl.v ?? "") : "", "cell", "edit"); },
    cellContext(r, c, e) { openContext(e.clientX, e.clientY); },
    cellTouch(r, c) { if (edit) commitEdit(0, 0); select(r, c); },
    colHeaderDown(c, e) { if (edit) commitEdit(0, 0); e.preventDefault(); if (e.shiftKey) setSel((s) => ({ ...s, fr: sheet.rows - 1, fc: c, ar: 0 })); else setSel({ ar: 0, ac: c, fr: sheet.rows - 1, fc: c }); focusGrid(); },
    rowHeaderDown(r, e) { if (edit) commitEdit(0, 0); e.preventDefault(); if (e.shiftKey) setSel((s) => ({ ...s, fr: r, fc: sheet.cols - 1, ac: 0 })); else setSel({ ar: r, ac: 0, fr: r, fc: sheet.cols - 1 }); focusGrid(); },
    selectAll() { setSel({ ar: 0, ac: 0, fr: sheet.rows - 1, fc: sheet.cols - 1 }); focusGrid(); },
    colResizeStart(c, e) { e.preventDefault(); pushHistory(); drag.current = { mode: "resizeCol", c, x: e.clientX, start: sheet.colW[c] || DEFAULT_W, sid: sheet.id }; document.body.style.cursor = "col-resize"; },
    toggleGroup(i) { updSheet((s) => ({ ...s, groups: (s.groups || []).map((g2, j) => (j === i ? { ...g2, collapsed: !g2.collapsed } : g2)) })); },
    autoFitRow(r) { let h = DEFAULT_H; for (let c = 0; c < sheet.cols; c++) { const cl = sheet.cells[A(r, c)]; if (!cl || !cl.s || !cl.s.wrap) continue; const t = formatValue(values.get(A(r, c)) ?? null, cl.s.fmt); const w2 = sheet.colW[c] || DEFAULT_W; const lines = Math.ceil((t.length * 7.2) / Math.max(30, w2 - 12)); h = Math.max(h, lines * 16 + 8); } updSheet((s) => ({ ...s, rowH: { ...s.rowH, [r]: Math.min(400, h) } })); },
    rowResizeStart(r, e) { e.preventDefault(); pushHistory(); drag.current = { mode: "resizeRow", r, y: e.clientY, start: sheet.rowH[r] || DEFAULT_H, sid: sheet.id }; document.body.style.cursor = "row-resize"; },
    autoFit(c) {
      const cv = document.createElement("canvas").getContext("2d"); cv.font = "13px Inter, system-ui, sans-serif"; let w = 40;
      for (let r = 0; r < sheet.rows; r++) { const a = A(r, c); const v = values.get(a); if (v === undefined || v === null) continue; const s = (sheet.cells[a] || {}).s || {}; if (s.type === "progress" || isSpark(v)) { w = Math.max(w, 120); continue; } const t = formatValue(v, s.fmt, s.dec); cv.font = (s.b ? "600 " : "") + (s.size === "lg" ? "16px" : "13px") + " Inter, system-ui, sans-serif"; w = Math.max(w, cv.measureText(t).width + (s.type === "status" ? 30 : 16) + (sheet.validation[a] ? 18 : 0)); }
      updSheet((s) => ({ ...s, colW: { ...s.colW, [c]: Math.min(520, Math.ceil(w)) } })); toast("Column " + colName(c) + " fitted to content.");
    },
    commitPending(dr, dc) { commitEdit(dr, dc); },
    runActionLatest(id, fromMacro) { runAction(id, fromMacro); },
    sliderStart() { pushHistory(); },
    sliderChange(r, c, v) { commit((wk) => mapSheet(wk, sheet.id, (s) => patchCells(s, { [A(r, c)]: { v: String(v) } })), { noHistory: true }); },
  });
  const api = useMemo(() => ({
    cellMouseDown: (...a) => H.cellMouseDown(...a), cellMouseOver: (...a) => H.cellMouseOver(...a), cellDblClick: (...a) => H.cellDblClick(...a), cellContext: (...a) => H.cellContext(...a), cellTouch: (...a) => H.cellTouch(...a),
    colHeaderDown: (...a) => H.colHeaderDown(...a), rowHeaderDown: (...a) => H.rowHeaderDown(...a), selectAll: () => H.selectAll(), colResizeStart: (...a) => H.colResizeStart(...a), toggleGroup: (i) => H.toggleGroup(i), autoFitRow: (r) => H.autoFitRow(r), rowResizeStart: (...a) => H.rowResizeStart(...a), autoFit: (c) => H.autoFit(c),
    sliderStart: (...a) => H.sliderStart(...a), sliderChange: (...a) => H.sliderChange(...a),
  }), []); // eslint-disable-line
  useEffect(() => { const up = () => H.mouseUp(); const mv = (e) => H.mouseMove(e); window.addEventListener("mouseup", up); window.addEventListener("mousemove", mv); return () => { window.removeEventListener("mouseup", up); window.removeEventListener("mousemove", mv); }; }, []); // eslint-disable-line

  /* ----- keyboard ----- */
  const edgeJump = (r, c, dr, dc) => {
    const has = (rr, cc) => { const v = values.get(A(rr, cc)); return v !== undefined && v !== null && v !== ""; };
    let nr = r, nc = c; const inb = (rr, cc) => rr >= 0 && cc >= 0 && rr < sheet.rows && cc < sheet.cols;
    if (has(r, c) && inb(r + dr, c + dc) && has(r + dr, c + dc)) { while (inb(nr + dr, nc + dc) && has(nr + dr, nc + dc)) { nr += dr; nc += dc; } }
    else { nr += dr; nc += dc; while (inb(nr, nc) && !has(nr, nc) && inb(nr + dr, nc + dc)) { nr += dr; nc += dc; } if (!inb(nr, nc)) { nr -= dr; nc -= dc; } }
    return [Math.max(0, Math.min(sheet.rows - 1, nr)), Math.max(0, Math.min(sheet.cols - 1, nc))];
  };
  const gridKey = (e) => {
    if (e.target !== gridRef.current) return;
    const mod = e.ctrlKey || e.metaKey; const k = e.key;
    if (pendingEdit.current) {
      // keystrokes that arrive before the cell editor takes focus belong to the edit in progress
      if (k.length === 1 && !mod) { e.preventDefault(); setEdit((x) => (x ? { ...x, text: x.text + k, caret: x.text.length + 1 } : x)); return; }
      if (k === "Backspace") { e.preventDefault(); setEdit((x) => (x ? { ...x, text: x.text.slice(0, -1), caret: Math.max(0, x.text.length - 1) } : x)); return; }
      if (k === "Enter" || k === "Tab") { e.preventDefault(); setTimeout(() => H.commitPending(k === "Tab" ? 0 : e.shiftKey ? -1 : 1, k === "Tab" ? (e.shiftKey ? -1 : 1) : 0), 0); return; }
      if (k === "Escape") { e.preventDefault(); cancelEdit(); return; }
    }
    const dirs = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (dirs[k]) {
      e.preventDefault(); const [dr, dc] = dirs[k]; const fr = e.shiftKey ? sel.fr : sel.ar, fc = e.shiftKey ? sel.fc : sel.ac;
      let nr, nc; if (mod) [nr, nc] = edgeJump(fr, fc, dr, dc); else { nr = dr ? nextVisibleRow(fr, dr) : fr; nc = Math.max(0, Math.min(sheet.cols - 1, fc + dc)); }
      if (e.shiftKey) { pendingScroll.current = true; setSel((s) => ({ ...s, fr: nr, fc: nc })); } else select(nr, nc); return;
    }
    if (k === "Tab") { e.preventDefault(); select(sel.ar, Math.max(0, Math.min(sheet.cols - 1, sel.ac + (e.shiftKey ? -1 : 1)))); return; }
    if (k === "Enter") { e.preventDefault(); if (e.altKey || (mod && false)) return; select(nextVisibleRow(sel.ar, e.shiftKey ? -1 : 1), sel.ac); return; }
    if (k === "PageDown" || k === "PageUp") { e.preventDefault(); select(Math.max(0, Math.min(sheet.rows - 1, sel.ar + (k === "PageDown" ? 20 : -20))), sel.ac); return; }
    if (k === "Home") { e.preventDefault(); select(mod ? 0 : sel.ar, 0); return; }
    if (k === "F2") { e.preventDefault(); startEdit(sel.ar, sel.ac, String(activeRaw), "cell", "edit"); return; }
    if (k === "Delete" || k === "Backspace") { e.preventDefault(); clearSel(); return; }
    if (k === "Escape") { if (clip.current && clip.current.cut) clip.current = null; if (xray) setXray(false); return; }
    if (mod && (k === "b" || k === "B")) { e.preventDefault(); toggleStyle("b"); return; }
    if (mod && (k === "i" || k === "I")) { e.preventDefault(); toggleStyle("i"); return; }
    if (mod && (k === "a" || k === "A")) { e.preventDefault(); H.selectAll(); return; }
    if (mod && k === ";") { e.preventDefault(); const d = new Date(); writeRaw(sheet.id, sel.ar, sel.ac, d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")); return; }
    if (e.altKey && (k === "=" || e.code === "Equal")) { e.preventDefault(); insertFunction("SUM"); return; }
    if (mod && (k === "e" || k === "E")) { e.preventDefault(); flashFill(); return; }
    if (mod && (k === "d" || k === "D")) { e.preventDefault(); if (rng.r2 > rng.r1) updSheet((s) => fillFrom(s, { ...rng, r2: rng.r1 }, rng)); return; }
    if (k === " " && activeStyle.type === "checkbox") { e.preventDefault(); setCells({ [activeAddr]: { v: values.get(activeAddr) === true ? "FALSE" : "TRUE" } }); return; }
    if (k.length === 1 && !mod && !e.altKey) { e.preventDefault(); if (sheet.sliders[activeAddr]) return toast("This cell is a slider. Drag it, or remove the slider to type.", "warn"); startEdit(sel.ar, sel.ac, k, "cell", "enter"); }
  };
  useEffect(() => {
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase(); const tag = (document.activeElement && document.activeElement.tagName) || ""; const inInput = /INPUT|TEXTAREA|SELECT/.test(tag);
      if (mod && k === "k") { e.preventDefault(); setPalette((p) => (p ? null : { q: "" })); return; }
      if (present) return;
      if (mod && k === "f") { e.preventDefault(); setModal({ type: "find" }); return; }
      if (mod && k === "z" && !inInput) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && k === "y" && !inInput) { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    const isGrid = () => document.activeElement === gridRef.current;
    const onCopy = (e) => { if (!isGrid()) return; const c = buildClip(false); clip.current = c; e.clipboardData.setData("text/plain", c.text); e.preventDefault(); toast("Copied " + rangeA1(rng) + "."); };
    const onCut = (e) => { if (!isGrid()) return; const c = buildClip(true); clip.current = c; e.clipboardData.setData("text/plain", c.text); e.preventDefault(); toast("Cut " + rangeA1(rng) + ". Paste to move it."); };
    const onPaste = (e) => { if (!isGrid()) return; const t = e.clipboardData.getData("text/plain"); if (!t) return; e.preventDefault(); pasteText(t); };
    document.addEventListener("copy", onCopy); document.addEventListener("cut", onCut); document.addEventListener("paste", onPaste);
    return () => { document.removeEventListener("copy", onCopy); document.removeEventListener("cut", onCut); document.removeEventListener("paste", onPaste); };
  });

  /* ----- quick stats ----- */
  const stats = useMemo(() => {
    const nums = []; let count = 0; const cap = 60000; let n = 0;
    for (let r = rng.r1; r <= rng.r2 && n < cap; r++) { if (hidden && hidden.has(r)) continue; for (let c = rng.c1; c <= rng.c2 && n < cap; c++, n++) { const v = values.get(A(r, c)); if (v === undefined || v === null || v === "" || isSpark(v)) continue; count++; if (typeof v === "number") nums.push(v); } }
    if (!nums.length) return { count };
    const sum = nums.reduce((a, b) => a + b, 0); return { count, sum, avg: sum / nums.length, min: Math.min(...nums), max: Math.max(...nums), n: nums.length };
  }, [values, rng.r1, rng.r2, rng.c1, rng.c2, hidden]);

  /* ----- render helpers ----- */
  const editorEl = edit && edit.sid === sheet.id ? (edit.src === "cell" ? (
    <input ref={cellEdRef} autoFocus id="cell-editor" aria-label={"Edit " + A(edit.r, edit.c)} value={edit.text} spellCheck={false}
      onChange={(e) => setEditText(e.target.value, e.target.selectionStart)} onKeyDown={editorKey} onKeyUp={trackCaret} onClick={trackCaret}
      onFocus={(e) => { pendingEdit.current = false; const l = e.target.value.length; try { e.target.setSelectionRange(l, l); } catch (er) { /* ignore */ } }}
      className={"absolute left-0 top-0 z-30 h-full bg-white px-1.5 text-[13px] text-slate-900 outline-none ring-2 ring-amber-600 dark:bg-slate-800 dark:text-white " + (isFormula(edit.text) ? "font-mono text-[12.5px]" : "")}
      style={{ width: Math.max(sheet.colW[edit.c] || DEFAULT_W, Math.min(560, edit.text.length * 7.6 + 24)) }} />
  ) : <span className="truncate font-mono text-[12px] text-sky-700 dark:text-sky-300">{edit.text}</span>) : null;
  const nameEntry = Object.entries(wb.names).find(([, d]) => d.sheet === sheet.id && d.ref === activeAddr);
  const fmtStat = (v) => formatValue(v, activeStyle.fmt || (Math.abs(v) >= 1e5 ? "num" : undefined), activeStyle.fmt ? undefined : Math.abs(v) < 1 && v !== 0 ? 4 : undefined);
  const isNumericLiteral = activeCell && !isFormula(activeCell.v) && typeof parseLiteral(activeCell.v) === "number";
  const fileMenu = (e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4, items: [
    { header: "Import" }, { label: "Import CSV / TSV / JSON / XLSX…", icon: Upload, run: () => fileRef.current && fileRef.current.click() },
    { header: "Export" }, { label: "Excel workbook (.xlsx, all sheets)", icon: FileSpreadsheet, run: () => exportAs("xlsx") }, { label: "CSV (" + sheet.name + ")", icon: FileText, run: () => exportAs("csv") }, { label: "JSON (workbook backup)", icon: FileJson, run: () => exportAs("json") }, "-",
    { label: "New blank workbook", icon: FilePlus2, run: () => runAction("wb:new") }, { label: "Reload Hospitality Minds sample", icon: RotateCcw, run: () => runAction("wb:sample") },
    customLogo ? { label: "Remove uploaded logo", icon: ImageIcon, run: () => { setCustomLogo(null); LS.del("hmsheets.logo"); } } : null,
  ] }); };
  const colorMenu = (e, kind) => { const r = e.currentTarget.getBoundingClientRect(); const list = kind === "text" ? TEXT_SWATCH : FILL_SWATCH; setMenu({ x: r.left, y: r.bottom + 4, items: [{ header: kind === "text" ? "Text colour" : "Fill colour" }, ...list.map(([k, label, cls]) => ({ label, icon: () => <span className={"inline-block h-3.5 w-3.5 rounded-sm border border-slate-300 dark:border-slate-600 " + cls} />, run: () => runAction((kind === "text" ? "color:" : "fill:") + k) }))] }); };
  const typeMenu = (e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4, items: [{ header: "Smart cell type" }, { label: "Checkbox", icon: CheckSquare, run: () => setType("checkbox") }, { label: "Status pill", icon: Tag, run: () => setType("status") }, { label: "Progress bar", icon: Gauge, run: () => setType("progress") }, { label: "Live slider…", icon: SlidersHorizontal, run: () => sliderFor(sel.ar, sel.ac) }, "-", { label: "Plain cell", icon: Type, run: () => setType(null) }] }); };
  const tabMenu = (e, s) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY - 120, items: [{ label: "Rename", icon: Pencil, run: () => setTabEdit({ id: s.id, name: s.name }) }, { label: "Duplicate", icon: Copy, run: () => duplicateSheet(s.id) }, { label: "Delete", icon: Trash2, disabled: wb.sheets.length < 2, run: () => setModal({ type: "confirm", title: `Delete "${s.name}"?`, body: "Formulas on other sheets that point here will show #REF!. Undo (Ctrl+Z) restores it.", confirm: "Delete sheet", danger: true, run: () => deleteSheet(s.id) }) }] }); };

  const drawerOpen = (t) => drawer === t;
  const toggleDrawer = (t) => setDrawer((d) => (d === t ? null : t));
  const statusDot = saveState === "saved" ? "bg-emerald-500" : saveState === "saving" ? "bg-amber-400" : "bg-rose-500";

  return (
    <div className={(dark ? "dark " : "") + "h-full"}>
      <div className="flex h-full flex-col bg-slate-50 font-sans text-slate-900 dark:bg-slate-950 dark:text-slate-100"
        onDragOver={(e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) { e.preventDefault(); setDragOver(true); } }}
        onDragLeave={(e) => { if (e.target === e.currentTarget) setDragOver(false); }}
        onDrop={(e) => { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { e.preventDefault(); setDragOver(false); importFiles(e.dataTransfer.files); } }}>

        {/* zone 1: slim top bar */}
        <header className="hm-gutter flex items-center gap-2 border-b border-slate-200 bg-white py-1.5 dark:border-slate-800 dark:bg-slate-950">
          <BrandLogo dark={dark} customLogo={customLogo} onUpload={uploadLogo} compact />
          <input id="wb-title" aria-label="Workbook title" value={wb.title} onChange={(e) => commit((w) => ({ ...w, title: e.target.value }), { noHistory: true })} className="hidden h-8 w-[230px] min-w-0 truncate rounded-md border border-transparent bg-transparent px-2 font-display text-[14px] font-bold text-slate-800 outline-none hover:border-slate-200 focus:border-amber-500 dark:text-slate-100 dark:hover:border-slate-700 lg:block" />
          <div className="relative mx-auto flex min-w-[112px] max-w-[480px] flex-1 items-center">
            <button type="button" onClick={() => setPalette({ q: "" })} className="flex h-9 w-full min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-left text-[13px] text-slate-500 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400" aria-label="Search anything, Ctrl+K">
              <Search size={15} className="shrink-0 text-amber-600 dark:text-amber-400" /><span className="truncate">Search anything (English / Hinglish)…</span>
              <kbd className="ml-auto hidden shrink-0 rounded border border-slate-300 bg-white px-1.5 text-[10.5px] text-slate-500 dark:border-slate-600 dark:bg-slate-800 sm:inline">Ctrl+K</kbd>
            </button>
            {voice.kind ? <button type="button" onClick={startVoice} className={"absolute right-[72px] hidden h-7 w-7 items-center justify-center rounded-md sm:inline-flex " + (voice.listening ? "bg-rose-600 text-white" : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800")} title={voice.listening ? "Listening…" : "Speak a command (English / Hinglish)"} aria-label="Voice search">{voice.listening ? <MicOff size={14} /> : <Mic size={14} />}</button> : null}
          </div>
          <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto hm-scroll">
            <IconBtn icon={Undo2} label="Undo" kbd="Ctrl+Z" onClick={undo} disabled={!hist.current.past.length} />
            <IconBtn icon={Redo2} label="Redo" kbd="Ctrl+Y" onClick={redo} disabled={!hist.current.future.length} />
            <IconBtn icon={Download} label="Import / Export" onClick={fileMenu}><span className="hidden xl:inline">File</span><ChevronDown size={12} /></IconBtn>
            <Divider />
            <IconBtn icon={Bot} label="Copilot" active={drawerOpen("copilot")} onClick={() => toggleDrawer("copilot")}><span className="hidden xl:inline">Copilot</span></IconBtn>
            <IconBtn icon={Table2} label="Pivot" active={drawerOpen("pivot")} onClick={() => toggleDrawer("pivot")}><span className="hidden xl:inline">Pivot</span></IconBtn>
            <IconBtn icon={BarChart3} label="Charts" active={drawerOpen("charts")} onClick={() => toggleDrawer("charts")}><span className="hidden xl:inline">Charts</span></IconBtn>
            <IconBtn icon={MessageCircle} label="WhatsApp Summary" onClick={openWhatsApp}><span className="hidden xl:inline">WhatsApp</span></IconBtn>
            {recording ? <button type="button" onClick={stopRecording} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-rose-600 px-2 text-[12px] font-semibold text-white" title="Stop recording and save the macro"><span className="h-2 w-2 animate-pulse rounded-full bg-white" /> Stop ({recording.steps.length - 1})</button> : null}
            <IconBtn icon={MessageCircle} label={mentionCount ? mentionCount + " new mention(s)" : "Comments"} active={drawer === "comments"} onClick={() => { setDrawer((d) => (d === "comments" ? null : "comments")); if (mentionCount) { const now = Date.now(); setMentionSeen(now); LS.set("hmsheets.mentionSeen", now); } }}>{mentionCount ? <span className="rounded-full bg-violet-600 px-1.5 text-[10px] font-bold text-white">{mentionCount}</span> : null}</IconBtn>
            <TeamBadge team={team} whoName={whoName} />
            <IconBtn icon={dark ? Sun : Moon} label={dark ? "Light mode" : "Dark mode"} onClick={() => setDark((d) => !d)} />
          </div>
        </header>

        {team.mode === "empty" ? (
          <div className="hm-gutter flex flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 py-2 text-[13px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <Users size={16} /><span className="min-w-0 flex-1">{team.canWrite ? "The team workspace for this page is empty. Share this workbook so everyone who opens the page sees and edits the same data, live." : "The team workspace is empty. The owner or an editor needs to share a workbook first. You're working on this device only."}</span>
            {team.canWrite ? <Btn primary onClick={shareWorkbook}><Users size={14} /> Share this workbook with the team</Btn> : null}
          </div>) : null}
        {team.mode === "slow" ? <div className="hm-gutter border-b border-slate-200 bg-slate-50 py-1.5 text-[12.5px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">Can't reach the team workspace yet. You're seeing this device's copy; it updates when the connection comes back.</div> : null}
        {/* formatting & power strip */}
        <div className="hm-gutter flex items-center gap-0.5 overflow-x-auto border-b border-slate-200 bg-white py-1 dark:border-slate-800 dark:bg-slate-950 hm-scroll" role="toolbar" aria-label="Formatting">
          <IconBtn icon={Bold} label="Bold" kbd="Ctrl+B" active={!!activeStyle.b} onClick={() => runAction("fmt:bold")} />
          <IconBtn icon={Italic} label="Italic" kbd="Ctrl+I" active={!!activeStyle.i} onClick={() => runAction("fmt:italic")} />
          <IconBtn icon={AlignLeft} label="Align left" active={activeStyle.al === "l"} onClick={() => runAction("al:l")} />
          <IconBtn icon={AlignCenter} label="Align centre" active={activeStyle.al === "c"} onClick={() => runAction("al:c")} />
          <IconBtn icon={AlignRight} label="Align right" active={activeStyle.al === "r"} onClick={() => runAction("al:r")} />
          <IconBtn icon={Palette} label="Text colour" onClick={(e) => colorMenu(e, "text")} />
          <IconBtn icon={PaintBucket} label="Fill colour" onClick={(e) => colorMenu(e, "fill")} />
          <Divider />
          <IconBtn icon={IndianRupee} label="₹ Indian format (Lakh/Crore grouping)" active={activeStyle.fmt === "inr"} onClick={() => runAction("fmt:inr")} />
          <IconBtn label="₹ Lakh / Crore short" active={activeStyle.fmt === "lakh"} onClick={() => runAction("fmt:lakh")}><span className="text-[11.5px] font-bold">L/Cr</span></IconBtn>
          <IconBtn icon={DollarSign} label="US Dollar format" active={activeStyle.fmt === "usd"} onClick={() => runAction("fmt:usd")} />
          <IconBtn icon={Percent} label="Percent format" active={activeStyle.fmt === "pct"} onClick={() => runAction("fmt:pct")} />
          <IconBtn icon={CalendarDays} label="Date format" active={activeStyle.fmt === "date"} onClick={() => runAction("fmt:date")} />
          <IconBtn icon={CheckSquare} label="Smart cell type" active={!!activeStyle.type} onClick={typeMenu}><ChevronDown size={12} /></IconBtn>
          <Divider />
          <IconBtn icon={Snowflake} label={frRows ? "Unfreeze rows" : "Freeze top row"} active={!!frRows} onClick={() => runAction("freeze:row")} />
          <IconBtn icon={Highlighter} label="Conditional formatting" onClick={() => setModal({ type: "cf" })} />
          <IconBtn icon={ArrowDownAZ} label="Sort small to big" onClick={() => runAction("sort:asc")} />
          <IconBtn icon={CopyMinus} label="Remove duplicates" onClick={() => runAction("dedupe")} />
          <Divider />
          <IconBtn icon={Table2} label="Format as table" active={!!tableAtSel()} onClick={() => runAction("table:create")} />
          <IconBtn label="Merge & centre" onClick={() => runAction("merge")}><span className="text-[11px] font-bold">⇔</span></IconBtn>
          <IconBtn label="Borders" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4, items: [{ header: "Borders" }, ...BORDER_PRESETS.map(([k, l]) => ({ label: l, icon: Rows3, run: () => runAction("borders:" + k) }))] }); }}><span className="text-[13px] font-bold leading-none">▦</span></IconBtn>
          <IconBtn label="Wrap text" active={!!activeStyle.wrap} onClick={() => runAction("wrap")}><span className="text-[11px] font-bold">↵ab</span></IconBtn>
          <IconBtn icon={Hash} label="Custom number format" active={!!activeStyle.nf} onClick={() => setModal({ type: "nf" })} />
          <Divider />
          <span className="ml-auto" />
          <IconBtn icon={SlidersHorizontal} label="What-If sliders" active={drawerOpen("whatif")} onClick={() => toggleDrawer("whatif")}><span className="hidden lg:inline">What-If</span></IconBtn>
          <IconBtn icon={Target} label="Goal Seek" onClick={() => runAction("goalseek")}><span className="hidden lg:inline">Goal Seek</span></IconBtn>
          <IconBtn icon={Sigma} label="Analyze: Solver, Forecast, Scenarios, Transform, Python" onClick={analyzeMenu}><span className="hidden lg:inline">Analyze</span><ChevronDown size={12} /></IconBtn>
          <IconBtn icon={ShieldCheck} label="Smart Audit" active={drawerOpen("audit")} onClick={() => { setAuditTick((t) => t + 1); toggleDrawer("audit"); }}><span className="hidden lg:inline">Audit</span></IconBtn>
          <IconBtn icon={History} label="Snapshots" active={drawerOpen("snapshots")} onClick={() => toggleDrawer("snapshots")}><span className="hidden lg:inline">Snapshots</span></IconBtn>
          <IconBtn icon={GitCompare} label="Diff vs checkpoint" active={!!diffId} onClick={() => runAction("diff")} />
          <IconBtn icon={Presentation} label="Present / Boss Mode" tone="gold" onClick={() => runAction("present")}><span className="hidden sm:inline">Present</span></IconBtn>
        </div>

        {/* zone 2: smart formula bar */}
        <div className="hm-gutter relative flex items-center gap-2 border-b border-slate-200 bg-slate-50 py-1.5 dark:border-slate-800 dark:bg-slate-900">
          <input id="addr-box" aria-label="Cell address or name" key={activeAddr + rng.r2 + rng.c2} defaultValue={rangeA1(rng)} onKeyDown={(e) => { if (e.key === "Enter") { const t = parseTargetRef(wb, e.target.value, sheet.id); if (t) jump(t.sid, t.addr); else toast("Not a cell address or name.", "warn"); } }} className="h-8 w-[84px] shrink-0 rounded-md border border-slate-300 bg-white px-2 text-center font-mono text-[12.5px] font-semibold text-slate-800 outline-none focus:border-amber-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100" />
          <button type="button" onClick={() => setModal({ type: "name" })} className={"inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-[12px] font-semibold " + (nameEntry ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/40" : "text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800")} title="Named Variable for this cell">
            <Tag size={13} />{nameEntry ? nameEntry[0] : <span className="hidden sm:inline">Name</span>}
          </button>
          <span className="shrink-0 font-serif text-[15px] italic text-slate-400">fx</span>
          <div className="relative min-w-0 flex-1">
            <input ref={barRef} id="formula-bar" aria-label="Formula bar" spellCheck={false}
              value={edit && edit.sid === sheet.id ? edit.text : String(activeRaw)}
              onFocus={() => { if (!edit) startEdit(sel.ar, sel.ac, String(activeRaw), "bar", "edit"); else if (edit.src !== "bar") setEdit((e) => ({ ...e, src: "bar" })); }}
              onChange={(e) => { if (!edit) startEdit(sel.ar, sel.ac, e.target.value, "bar", "edit"); else setEditText(e.target.value, e.target.selectionStart); }}
              onKeyDown={editorKey} onKeyUp={trackCaret} onClick={trackCaret}
              className="h-8 w-full rounded-md border border-slate-300 bg-white px-2.5 font-mono text-[12.5px] text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100" />
            {edit && (suggestions.length || signature || editRefs.length) ? (
              <div className="absolute left-0 top-[36px] z-[60] w-full max-w-[560px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {signature ? <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 font-mono text-[11.5px] text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">{signature}</div> : null}
                {suggestions.map((s, i) => <button key={s.kind + s.name} type="button" onMouseDown={(e) => { e.preventDefault(); applySuggestion(s); }} className={"flex w-full items-baseline gap-2 px-3 py-1.5 text-left " + (i === acIdx ? "bg-amber-50 dark:bg-slate-800" : "")}><span className={"font-mono text-[12.5px] font-semibold " + (s.kind === "name" ? "text-amber-700 dark:text-amber-400" : "text-sky-800 dark:text-sky-300")}>{s.name}</span><span className="truncate text-[11.5px] text-slate-500">{s.doc}</span></button>)}
                {editRefs.length ? <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-3 py-1.5 dark:border-slate-800">{editRefs.map((r, i) => <span key={i} className="rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white" style={{ background: r.color }}>{r.text}</span>)}</div> : null}
              </div>) : null}
          </div>
          <IconBtn icon={ScanEye} label="Formula X-Ray" active={xray} onClick={() => setXray((x) => !x)}><span className="hidden md:inline">X-Ray</span></IconBtn>
        </div>
        {xray && xrInfo ? <XRayPanel wb={wb} engine={engine} sid={sheet.id} addr={activeAddr} raw={String(activeRaw)} prec={xrInfo.prec} deps={xrInfo.deps} graph={graph} onJump={jump} onClose={() => setXray(false)} /> : null}

        <ViewBar sheet={sheet} onSelect={setView} onAdd={addView} onEdit={(v) => setModal({ type: "viewcfg", view: v })} onForm={() => runAction("form")} onAutomate={() => runAction("automations")} onAI={() => runAction("aifill")} autoCount={(sheet.automations || []).filter((a) => a.on).length} />
        {!activeView ? <SlicerBar sheet={sheet} values={comp.values} onToggle={toggleSlice} onClear={(t, c) => setSlice(t, c, [])} onRemoveSlicer={(t, c) => updTable(t, (x) => ({ ...x, slicers: (x.slicers || []).filter((k) => k !== c) }))} /> : null}
        {/* zone 3: grid + drawer */}
        <div className="relative flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            {activeView && tbl ? (<div className="min-h-0 flex-1 bg-slate-50 dark:bg-slate-950">
              {activeView.type === "board" ? <BoardView sheet={sheet} values={comp.values} tbl={tbl} view={activeView} onOpen={setRowPage} onMove={(r, c, v) => writeRaw(sheet.id, r, c, v)} onNew={(preset) => setModal({ type: "form", preset })} /> : null}
              {activeView.type === "calendar" ? <CalendarView sheet={sheet} values={comp.values} tbl={tbl} view={activeView} onOpen={setRowPage} onMoveDate={(r, c, d) => { const t = ymd(d); writeRaw(sheet.id, r, c, t.y + "-" + String(t.m + 1).padStart(2, "0") + "-" + String(t.d).padStart(2, "0")); }} onNew={(preset) => setModal({ type: "form", preset })} /> : null}
              {activeView.type === "timeline" ? <TimelineView sheet={sheet} values={comp.values} tbl={tbl} view={activeView} onOpen={setRowPage} /> : null}
              {activeView.type === "gallery" ? <GalleryView sheet={sheet} values={comp.values} tbl={tbl} view={activeView} onOpen={setRowPage} onNew={(preset) => setModal({ type: "form", preset })} /> : null}
            </div>) : activeView ? <div className="flex min-h-0 flex-1 items-center justify-center text-[13px] text-slate-500">This sheet has no table yet. Switch to Grid and add a header row.</div> : <Grid peerMap={peerMap} zoom={zoom} hiddenCols={hiddenCols} tableMap={tableMap} groups={sheet.groups} cmtMap={cmtMap} lockMap={lockMap} valOpts={valOpts} sheet={sheet} comp={comp} sel={sel} editing={edit && edit.sid === sheet.id ? edit : null} editor={editorEl} hlMap={hlMap} xrMap={xrInfo ? xrInfo.map : null} cfMap={cfMap} diffMap={diffMap} hidden={hidden} api={api} gridRef={gridRef} scrollRef={scrollRef} onKeyDown={gridKey} fillPreview={fillPreview} dark={dark} onAddRows={() => { updSheet((s) => ({ ...s, rows: Math.min(100000, s.rows + 1000) }), { noHistory: true }); toast("Added 1,000 rows."); }} />}
            {chartDock === "bottom" && (sheet.charts || []).length ? (
              <div className="flex max-h-[300px] shrink-0 gap-3 overflow-x-auto border-t border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950 hm-scroll">
                {sheet.charts.map((ch) => <div key={ch.id} className="w-[380px] shrink-0"><ChartCard sheet={sheet} comp={comp} chart={ch} dark={dark} height={190} onUpdate={(p) => updSheet((s) => ({ ...s, charts: s.charts.map((c) => (c.id === ch.id ? { ...c, ...p } : c)) }))} onDelete={() => updSheet((s) => ({ ...s, charts: s.charts.filter((c) => c.id !== ch.id) }))} /></div>)}
                <button type="button" onClick={() => setChartDock("side")} className="shrink-0 self-start rounded-md p-2 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800" title="Move charts to side panel"><PanelRight size={16} /></button>
              </div>) : null}
          </div>
          {drawer ? (
            <div className="absolute inset-0 z-40 md:static md:z-auto">
              <Drawer tab={drawer} setTab={setDrawer} onClose={() => setDrawer(null)}>
                {drawer === "copilot" ? <CopilotPanelHost key="copilot" sheet={sheet} comp={comp} engine={engine} wb={wb} activeAddr={activeAddr} trigger={copilotTrigger} onInsert={(f) => { writeRaw(sheet.id, sel.ar, sel.ac, f); toast("Formula inserted at " + activeAddr + "."); }} onRunAction={runAction} /> : null}
                {drawer === "pivot" ? <PivotPanel key={sheet.id} sheet={sheet} comp={comp} onInsertSheet={(name, cells) => { addSheet(name, cells); toast("Pivot inserted as a new sheet."); }} /> : null}
                {drawer === "charts" ? <ChartsPanel sheet={sheet} comp={comp} dark={dark} selRange={rangeA1(rng)} onAdd={addChart} dock={chartDock} setDock={setChartDock} onUpdate={(id, p) => updSheet((s) => ({ ...s, charts: s.charts.map((c) => (c.id === id ? { ...c, ...p } : c)) }), { noHistory: !!p.title })} onDelete={(id) => updSheet((s) => ({ ...s, charts: s.charts.filter((c) => c.id !== id) }))} /> : null}
                {drawer === "whatif" ? <WhatIfPanel wb={wb} engine={engine} graph={graph} activeIsNumeric={!!isNumericLiteral} onConvertActive={() => sliderFor(sel.ar, sel.ac)} onJump={jump} onSlideStart={() => pushHistory()} onSlide={(sid, addr, v) => commit((w) => mapSheet(w, sid, (s) => patchCells(s, { [addr]: { v: String(v) } })), { noHistory: true })} onRemove={(sid, addr) => commit((w) => mapSheet(w, sid, (s) => { const sl = { ...s.sliders }; delete sl[addr]; return { ...s, sliders: sl }; }))} /> : null}
                {drawer === "audit" ? <AuditPanel issues={auditIssues} ranAt={"at " + auditAt} onJump={jump} onFix={fixIssue} onRescan={() => setAuditTick((t) => t + 1)} /> : null}
                {drawer === "comments" ? <CommentsPanel wb={wb} sid={sheet.id} activeAddr={activeAddr} meId={meId} whoName={(id) => (id === "me" ? "You" : whoName(id))} onAdd={addComment} onReply={replyComment} onResolve={resolveComment} onDelete={deleteComment} onJump={jump} searchPeople={searchPeople} mentionSeen={mentionSeen} live={team.mode === "live"} /> : null}
                {drawer === "snapshots" ? <SnapshotsPanel wb={wb} diffId={diffId} setDiffId={openDiff} whoName={whoName} onSave={saveSnapshot} onRestore={restoreSnapshot} onDelete={(id) => { commit((w) => ({ ...w, snapshots: w.snapshots.filter((s) => s.id !== id) })); if (diffId === id) setDiffId(null); }} activeSheetId={sheet.id} onJump={jump} /> : null}
              </Drawer>
            </div>) : null}
          {dragOver ? <div className="pointer-events-none absolute inset-3 z-50 flex items-center justify-center rounded-xl border-2 border-dashed border-amber-500 bg-amber-50/80 text-[15px] font-semibold text-amber-900 dark:bg-slate-900/80 dark:text-amber-200">Drop CSV, TSV, JSON or XLSX to import</div> : null}
        </div>

        {/* zone 4: bottom bar */}
        <footer className="hm-gutter flex items-center gap-2 border-t border-slate-200 bg-white py-1 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto hm-scroll">
            {wb.sheets.map((s) => tabEdit && tabEdit.id === s.id ? (
              <input key={s.id} autoFocus id={"tab-rename-" + s.id} aria-label="Sheet name" value={tabEdit.name} onChange={(e) => setTabEdit({ ...tabEdit, name: e.target.value })} onBlur={() => { renameSheet(s.id, tabEdit.name); setTabEdit(null); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setTabEdit(null); }} className="h-7 w-40 shrink-0 rounded-md border border-amber-500 bg-white px-2 text-[12.5px] outline-none dark:bg-slate-800" />
            ) : (
              <button key={s.id} type="button" onClick={() => { if (edit) commitEdit(0, 0); setActiveId(s.id); }} onDoubleClick={() => setTabEdit({ id: s.id, name: s.name })} onContextMenu={(e) => tabMenu(e, s)}
                className={"inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-3 text-[12.5px] font-semibold " + (s.id === sheet.id ? "bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800")}>{s.name}
                {s.id === sheet.id ? <span onClick={(e) => { e.stopPropagation(); tabMenu(e, s); }} className="-mr-1 rounded p-0.5 opacity-70 hover:opacity-100" role="button" aria-label="Sheet options"><ChevronDown size={12} /></span> : null}
              </button>))}
            <IconBtn icon={Plus} label="Add sheet" onClick={() => addSheet()} />
            {sheet.filter ? <button type="button" onClick={() => runAction("filter:clear")} className="ml-1 inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 text-[11.5px] font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"><Filter size={11} /> {colName(sheet.filter.c)} {sheet.filter.op === "neq" ? "≠" : "="} {sheet.filter.v} <X size={11} /></button> : null}
            {diffId && snap ? <button type="button" onClick={() => setDiffId(null)} className="ml-1 inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-sky-100 px-2 text-[11.5px] font-semibold text-sky-900 dark:bg-sky-500/20 dark:text-sky-200"><GitCompare size={11} /> Diff: {snap.name} ({diffMap ? diffMap.size : 0}) <X size={11} /></button> : null}
          </div>
          <div className="flex shrink-0 items-center gap-1 text-[12px] tabular-nums">
            {stats.n ? [["Sum", stats.sum], ["Avg", stats.avg], ["Min", stats.min], ["Max", stats.max]].map(([l, v]) => <button key={l} type="button" onClick={() => { copyText(plainNumber(v)); toast(l + " copied: " + plainNumber(v)); }} title={"Copy " + l} className="hidden rounded px-1.5 py-0.5 text-slate-500 hover:bg-amber-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white md:inline"><span className="text-slate-400">{l}</span> <span className="font-semibold text-slate-700 dark:text-slate-200">{fmtStat(v)}</span></button>) : null}
            <select aria-label="Zoom" id="zoom" value={zoom} onChange={(e) => setZoom(+e.target.value)} className="h-6 rounded border border-slate-200 bg-transparent px-1 text-[11.5px] text-slate-500 dark:border-slate-700">{[0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2].map((z2) => <option key={z2} value={z2}>{Math.round(z2 * 100)}%</option>)}</select>
            <button type="button" onClick={() => { copyText(String(stats.count)); toast("Count copied: " + stats.count); }} className="rounded px-1.5 py-0.5 text-slate-500 hover:bg-amber-50 dark:text-slate-400 dark:hover:bg-slate-800"><span className="text-slate-400">Count</span> <span className="font-semibold text-slate-700 dark:text-slate-200">{stats.count}</span></button>
            <span className={"ml-1 h-2 w-2 rounded-full " + statusDot} title={saveState === "saved" ? "Saved in this browser" : saveState === "saving" ? "Saving…" : saveState === "toolarge" ? "Too large for browser auto-save. Export to keep your work." : "Browser storage is blocked. Export to keep your work."} />
          </div>
        </footer>
      </div>

      <input ref={fileRef} id="file-import" type="file" accept=".csv,.tsv,.txt,.json,.xlsx,.xls,.xlsm,.ods" multiple className="hidden" onChange={(e) => { importFiles(e.target.files); e.target.value = ""; }} />
      {palette ? <CommandPalette extraActions={(wb.macros || []).map((m) => ({ id: "macro:run:" + m.id, group: "Macro", label: "Run macro: " + m.name, kw: ["macro", "run " + m.name, m.name], hi: [m.name + " chalao"] }))} initialQuery={palette.q} onClose={() => { setPalette(null); setTimeout(focusGrid, 0); }} onRun={runAction} customWords={customWords} setCustomWords={setCustomWords} /> : null}
      {menu ? <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} /> : null}
      {modal && modal.type === "goalseek" ? <GoalSeekModal wb={wb} sid={sheet.id} defaults={modal.defaults} onClose={() => setModal(null)} onApply={(sid, addr, x) => { commit((w) => mapSheet(w, sid, (s) => patchCells(s, { [addr]: { v: String(+x.toPrecision(12)) } }))); toast("Goal Seek applied to " + addr + "."); }} /> : null}
      {modal && modal.type === "slider" ? <SliderModal addr={modal.addr} value={modal.value} fmt={modal.fmt} existing={modal.existing} onClose={() => setModal(null)} onSave={(cfg) => { const a = modal.addr; updSheet((s) => ({ ...s, sliders: { ...s.sliders, [a]: cfg } })); setDrawer("whatif"); toast("Live slider ready on " + a + ". Drag it in the cell or in the What-If panel."); }} /> : null}
      {modal && modal.type === "cf" ? <CFModal sheet={sheet} range={rangeA1(rng)} onClose={() => setModal(null)} onAdd={(rule) => { updSheet((s) => ({ ...s, cf: [...(s.cf || []), rule] })); toast("Rule added to " + rule.range + "."); }} onDelete={(id) => updSheet((s) => ({ ...s, cf: s.cf.filter((r) => r.id !== id) }))} /> : null}
      {modal && modal.type === "find" ? <FindModal wb={wb} sid={sheet.id} onClose={() => setModal(null)} onJump={jump} onReplace={(f, r, mc, all) => { let n = 0; const re = new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), mc ? "g" : "gi"); commit((w) => ({ ...w, sheets: w.sheets.map((s) => { if (!all && s.id !== sheet.id) return s; const cells = {}; for (const [a, cell] of Object.entries(s.cells)) { const t = String(cell.v ?? ""); if (re.test(t)) { re.lastIndex = 0; n++; cells[a] = { ...cell, v: t.replace(re, r) }; } else cells[a] = cell; re.lastIndex = 0; } return { ...s, cells }; }) })); toast(`Replaced in ${n} cell${n === 1 ? "" : "s"}.`); }} /> : null}
      {modal && modal.type === "validation" ? <ValidationModal2 range={rangeA1(rng)} current={sheet.validation[A(rng.r1, rng.c1)]} onClose={() => setModal(null)} onClear={() => { updSheet((s) => { const v = { ...s.validation }; forSel((r, c, a) => { delete v[a]; }); return { ...s, validation: v }; }); }} onSave={saveValidation} /> : null}
      {modal && modal.type === "protect" ? <ProtectModal sheet={sheet} range={rangeA1(rng)} isAdmin={team.mode !== "live" || team.isAdmin} live={team.mode === "live"} onAdd={addProtect} onRemove={removeProtect} onClose={() => setModal(null)} /> : null}
      {modal && modal.type === "macros" ? <MacrosModal macros={wb.macros || []} recording={recording} onStart={startRecording} onStop={stopRecording} onRun={runMacro} onDelete={(id) => commit((w) => ({ ...w, macros: (w.macros || []).filter((x) => x.id !== id) }))} onClose={() => setModal(null)} /> : null}
      {modal && modal.type === "note" ? <NoteModal whoName={whoName} addr={activeAddr} current={(sheet.notes || {})[activeAddr]} onClose={() => setModal(null)} onSave={(t) => { const a = activeAddr; updSheet((s) => { const n = { ...(s.notes || {}) }; if (t.trim()) n[a] = { t: t.trim(), ts: Date.now(), by: (team.me && team.me.id) || null }; else delete n[a]; return { ...s, notes: n }; }); toast(t.trim() ? "Note saved on " + a + "." : "Note removed."); }} /> : null}
      {modal && modal.type === "cellhist" ? <CellHistoryModal whoName={whoName} addr={activeAddr} entries={(wb.log || []).filter((x) => x.sid === sheet.id && x.addr === activeAddr)} onClose={() => setModal(null)} onRestore={(v) => { writeRaw(sheet.id, sel.ar, sel.ac, v); setModal(null); toast("Restored the earlier value of " + activeAddr + "."); }} /> : null}
      {modal && modal.type === "viewcfg" && tbl ? <ViewConfigModal sheet={sheet} tbl={tbl} view={modal.view} onClose={() => setModal(null)} onSave={(v) => updSheet((s) => ({ ...s, views: s.views.map((x) => (x.id === v.id ? v : x)) }))} onDelete={(id) => updSheet((s) => ({ ...s, views: s.views.filter((x) => x.id !== id), activeView: s.activeView === id ? "grid" : s.activeView }))} /> : null}
      {modal && modal.type === "form" && tbl ? <FormModal sheet={sheet} values={comp.values} tbl={tbl} preset={modal.preset} onClose={() => setModal(null)} onSubmit={(vals) => { const r = addRecord(vals); toast("Added as row " + (r + 1) + "."); }} /> : null}
      {modal && modal.type === "automations" && tbl ? <AutomationsModal sheet={sheet} tbl={tbl} onClose={() => setModal(null)} onSave={(list) => { updSheet((s) => ({ ...s, automations: list })); toast(list.filter((a) => a.on).length + " automation(s) active on " + sheet.name + "."); }} /> : null}
      {modal && modal.type === "aifill" && tbl ? <AIFillModal sheet={sheet} values={comp.values} tbl={tbl} onClose={() => setModal(null)} onApply={applyAIFill} /> : null}
      {rowPage !== null && tbl ? <RowPage sheet={sheet} values={comp.values} tbl={tbl} r={rowPage} onClose={() => setRowPage(null)} onSetCell={setPageCell} onSaveBody={savePage}
        onJump={(r) => { setRowPage(null); setView("grid"); jump(sheet.id, A(r, 0)); }}
        onPrev={() => { const i = tbl.rows.findIndex((x) => x.r === rowPage); if (i > 0) setRowPage(tbl.rows[i - 1].r); }} onNext={() => { const i = tbl.rows.findIndex((x) => x.r === rowPage); if (i >= 0 && i < tbl.rows.length - 1) setRowPage(tbl.rows[i + 1].r); }} /> : null}
      {modal && modal.type === "table" ? <CreateTableModal sheet={sheet} existing={wb.sheets.flatMap((s) => (s.tables || []).map((t) => t.name))} range={(() => { if (rng.r2 > rng.r1) return rangeA1(rng); const b = blockFor(); return b ? rangeA1({ r1: Math.max(0, b.r1 - 1), r2: b.r2, c1: b.c1, c2: b.c2 }) : rangeA1(rng); })()} onCreate={createTable} onClose={() => setModal(null)} /> : null}
      {modal && modal.type === "nf" ? <NumberFormatModal sample={values.get(activeAddr)} current={activeStyle.nf} onClose={() => setModal(null)} onApply={(code) => { styleSel((s2) => ({ ...s2, nf: code || undefined })); toast(code ? "Custom format applied." : "Custom format cleared."); }} /> : null}
      {tfPop ? (() => { const t = (sheet.tables || []).find((x) => x.name === tfPop.t); return t ? <TableFilterPopover x={tfPop.x} y={tfPop.y} sheet={sheet} values={comp.values} table={t} c={tfPop.c} onClose={() => setTfPop(null)} onApply={(list) => setSlice(t.name, tfPop.c, list)} onSort={(dir) => sortTable(t, tfPop.c, dir)} onAddSlicer={() => updTable(t.name, (x) => ({ ...x, slicers: [...new Set([...(x.slicers || []), tfPop.c])] }))} /> : null; })() : null}
      {modal && modal.type === "names" ? <NameManagerModal wb={wb} sid={sheet.id} engine={engine} onClose={() => setModal(null)} onSave={saveName} onDelete={(n) => { commit((w) => { const names = { ...w.names }; delete names[n]; return { ...w, names }; }); toast(n + " deleted. Formulas using it show #NAME?.", "warn"); }} /> : null}
      {modal && modal.type === "forecast" ? <ForecastModal sheet={sheet} values={values} defaults={modal.defaults} onCreate={createForecast} onClose={() => setModal(null)} /> : null}
      {modal && modal.type === "solver" ? <SolverModal wb={wb} sid={sheet.id} defaults={modal.defaults} onApply={applySolver} onSaveScenario={(res) => saveScenario({ id: uid(), name: "Solver " + new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), cells: res.spec.vars.map((v, i) => ({ sid: v.sid, addr: A(v.r, v.c), v: String(+res.x[i].toPrecision(10)) })) })} onClose={() => setModal(null)} /> : null}
      {modal && modal.type === "datatable" ? <DataTableModal defaults={modal.defaults} onInsert={(f) => { writeRaw(sheet.id, sel.ar, sel.ac, f); toast("Data table inserted at " + activeAddr + ". It spills down and across."); }} onClose={() => setModal(null)} /> : null}
      {modal && modal.type === "scenarios" ? <ScenarioModal wb={wb} sid={sheet.id} engine={engine} onSave={saveScenario} onApply={applyScenario} onDelete={(id) => commit((w) => ({ ...w, scenarios: (w.scenarios || []).filter((x) => x.id !== id) }))} onSummary={scenarioSummary} onClose={() => setModal(null)} /> : null}
      {modal && modal.type === "transform" ? <TransformModal wb={wb} engine={engine} sid={sheet.id} initial={modal.refresh ? sheet.query : null} onLoad={loadTransform} onClose={() => setModal(null)} /> : null}
      {modal && modal.type === "python" ? <PythonModal initial={modal.initial} status={pyStatus} onInsert={(f) => { writeRaw(sheet.id, sel.ar, sel.ac, f); toast(PY.status === "ready" ? "Running Python…" : "Starting Python. The first run downloads about 50 MB, so give it a moment."); }} onClose={() => setModal(null)} /> : null}
      {modal && modal.type === "split" ? <SplitModal sample={modal.sample} onClose={() => setModal(null)} onApply={doSplit} /> : null}
      {modal && modal.type === "whatsapp" ? <WhatsAppModal text={modal.text} onClose={() => setModal(null)} onCopy={() => { copyText(modal.text).then((ok) => toast(ok ? "Copied. Paste it into WhatsApp." : "Copy was blocked. Select the text on the right and copy it.", ok ? undefined : "warn")); }} /> : null}
      {modal && modal.type === "confirm" ? <ConfirmModal title={modal.title} body={modal.body} confirm={modal.confirm} danger={modal.danger} onConfirm={modal.run} onClose={() => setModal(null)} /> : null}
      {modal && modal.type === "name" ? <NameModal addr={activeAddr} current={nameEntry ? nameEntry[0] : ""} existing={Object.keys(wb.names)} onClose={() => setModal(null)}
        onSave={(n) => { commit((w) => { const names = { ...w.names }; if (nameEntry && nameEntry[0] !== n) { delete names[nameEntry[0]]; } names[n] = { sheet: sheet.id, ref: activeAddr }; let sheets = w.sheets; if (nameEntry && nameEntry[0] !== n) { const old = nameEntry[0]; const re = new RegExp("(^|[^A-Za-z0-9_.!'])" + old + "(?![A-Za-z0-9_.(!])", "gi"); sheets = w.sheets.map((s) => { const cells = {}; for (const [a, cell] of Object.entries(s.cells)) cells[a] = isFormula(cell.v) && re.test(cell.v) ? (re.lastIndex = 0, { ...cell, v: cell.v.replace(re, (m, p) => p + n) }) : cell; re.lastIndex = 0; return { ...s, cells }; }); } return { ...w, names, sheets }; }); toast(`${activeAddr} is now ${n}. Use it in formulas.`); }}
        onRemove={() => { commit((w) => { const names = { ...w.names }; delete names[nameEntry[0]]; return { ...w, names }; }); toast("Name removed. Formulas using it will show #NAME?.", "warn"); }} /> : null}
      {present ? <PresentMode wb={wb} engine={engine} dark={dark} customLogo={customLogo} startSheet={sheet.id} onExit={() => { setPresent(false); setTimeout(focusGrid, 0); }} onExportHtml={exportReport} /> : null}
      <div className="pointer-events-none fixed inset-x-0 bottom-12 z-[100] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={"pointer-events-auto max-w-md rounded-lg px-3.5 py-2 text-[12.5px] font-medium shadow-lg " + (t.tone === "warn" ? "bg-amber-600 text-white" : "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900")}>{t.msg}</div>)}
      </div>
    </div>
  );
}
function CopilotPanelHost({ trigger, ...props }) {
  const ref = useRef(null);
  return <CopilotWithTrigger trigger={trigger} {...props} innerRef={ref} />;
}
function CopilotWithTrigger({ trigger, innerRef, ...props }) {
  const [seen, setSeen] = useState(trigger ? trigger.n : 0);
  const [pending, setPending] = useState(trigger && trigger.n ? trigger.text : null);
  useEffect(() => { if (trigger && trigger.n !== seen) { setSeen(trigger.n); setPending(trigger.text); } }, [trigger, seen]);
  return <CopilotPanel {...props} autoAsk={pending} onAutoAsked={() => setPending(null)} />;
}

const rootEl = document.getElementById("root");
createRoot(rootEl).render(<App />);
