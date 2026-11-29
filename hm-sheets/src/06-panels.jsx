/* =====================================================================
 * Section 6: palette, drawers, modals, X-Ray, Boss Mode
 * ===================================================================== */

/* ---------- dependency helpers ---------- */
function dependentsOf(graph, sid, r, c, maxDepth) {
  const out = new Map(); let frontier = [{ sid, r, c }];
  for (let d = 1; d <= (maxDepth || 4) && frontier.length; d++) {
    const next = [];
    for (const [k, n] of graph) { if (out.has(k) || (n.sid === sid && n.r === r && n.c === c)) continue; if (frontier.some((f) => n.refs.some((rf) => refContains(rf, f.sid, f.r, f.c)))) { out.set(k, d); next.push(n); } }
    frontier = next;
  }
  return out;
}
function precedentsOf(graph, sid, r, c, maxDepth) {
  const out = new Map(); const ext = [];
  let frontier = [keyOf(sid, r, c)];
  for (let d = 1; d <= (maxDepth || 2) && frontier.length; d++) {
    const next = [];
    for (const k of frontier) {
      const n = graph.get(k); if (!n) continue;
      for (const rf of n.refs) {
        if (d === 1) ext.push(rf);
        const size = (rf.r2 - rf.r1 + 1) * (rf.c2 - rf.c1 + 1); if (size > 600) continue;
        for (let rr = rf.r1; rr <= rf.r2; rr++) for (let cc = rf.c1; cc <= rf.c2; cc++) { const k2 = keyOf(rf.sid, rr, cc); if (!out.has(k2)) { out.set(k2, d); if (graph.has(k2)) next.push(k2); } }
      }
    }
    frontier = next;
  }
  return { cells: out, direct: ext };
}
function parseTargetRef(wb, text, defaultSid) {
  const t = String(text || "").trim().replace(/^=/, ""); if (!t) return null;
  const nameKey = Object.keys(wb.names || {}).find((n) => n.toLowerCase() === t.toLowerCase());
  if (nameKey) { const d = wb.names[nameKey]; const g = parseRangeA1(d.ref); return g ? { sid: d.sheet, addr: A(g.r1, g.c1) } : null; }
  const m = /^(?:'((?:[^']|'')+)'|([A-Za-z_][\w.]*))!(.+)$/.exec(t);
  if (m) { const nm = (m[1] || m[2]).replace(/''/g, "'"); const sh = wb.sheets.find((s) => s.name.toLowerCase() === nm.toLowerCase()); const p = parseA1(m[3]); return sh && p ? { sid: sh.id, addr: A(p.r, p.c) } : null; }
  const p = parseA1(t); return p ? { sid: defaultSid, addr: A(p.r, p.c) } : null;
}
const refLabel = (wb, sid, addr, curSid) => { const sh = wb.sheets.find((s) => s.id === sid); return sid === curSid ? addr : quoteSheet(sh ? sh.name : "?") + "!" + addr; };
function labelFor(wb, engine, sid, r, c) {
  for (let cc = c - 1; cc >= Math.max(0, c - 3); cc--) { const v = engine.sheetValue(sid, r, cc); if (typeof v === "string" && v.trim()) return v; }
  const h = engine.sheetValue(sid, 0, c); if (typeof h === "string" && h.trim() && r > 0) return h;
  return null;
}

/* ---------- command palette ---------- */
function CommandPalette({ onClose, onRun, customWords, setCustomWords, initialQuery, extraActions }) {
  const [q, setQ] = useState(initialQuery || ""); const [idx, setIdx] = useState(0);
  const [adding, setAdding] = useState(false); const [word, setWord] = useState(""); const [target, setTarget] = useState("fn:SUM");
  const inputRef = useRef(null);
  useEffect(() => { setQ(initialQuery || ""); }, [initialQuery]);
  React.useLayoutEffect(() => { if (!adding && inputRef.current) inputRef.current.focus(); }, [adding]);
  const results = useMemo(() => searchActions(q, customWords, extraActions), [q, customWords, extraActions]);
  useEffect(() => setIdx(0), [q]);
  const run = (a) => { onClose(); setTimeout(() => onRun(a.id), 0); };
  const key = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(results.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); const live = e.currentTarget.value === q ? results : searchActions(e.currentTarget.value, customWords, extraActions); const pick = live[e.currentTarget.value === q ? idx : 0]; if (pick) run(pick.a); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };
  const saveWord = () => { const w = word.trim(); if (!w) return; setCustomWords({ ...customWords, [w.toLowerCase()]: target }); setWord(""); setAdding(false); setQ(w); };
  return (
    <div className="fixed inset-0 z-[85] flex items-start justify-center bg-slate-950/40 px-3 pt-[10vh] backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Command palette" className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-700">
          <Search size={17} className="text-amber-600 dark:text-amber-400" />
          <input ref={inputRef} autoFocus id="palette-input" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} placeholder="Type in English or Hinglish: jodo, chart banao, goal seek, boss mode…" className="h-12 flex-1 bg-transparent text-[14.5px] text-slate-900 outline-none placeholder:text-slate-400 dark:text-white" />
          <kbd className="rounded border border-slate-300 px-1.5 text-[10.5px] text-slate-500 dark:border-slate-600">Esc</kbd>
        </div>
        {!adding ? (
          <div className="max-h-[52vh] overflow-auto py-1">
            {results.length === 0 ? <div className="px-4 py-6 text-center text-[13px] text-slate-500">No match for "{q}". Add it as your own word below.</div> :
              results.map((r, i) => (
                <button key={r.a.id} type="button" onMouseEnter={() => setIdx(i)} onClick={() => run(r.a)} className={"flex w-full items-center gap-3 px-3 py-2 text-left " + (i === idx ? "bg-amber-50 dark:bg-slate-800" : "")}>
                  <span className="w-[74px] shrink-0 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">{r.a.group}</span>
                  <span className="flex-1 text-[13.5px] text-slate-800 dark:text-slate-100">{r.a.label}</span>
                  {r.via ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">“{r.via}”</span> : null}
                  {i === idx ? <CornerDownLeft size={13} className="text-slate-400" /> : null}
                </button>
              ))}
          </div>
        ) : (
          <div className="space-y-3 px-4 py-4">
            <Field label="My word or phrase" hint="Any language. Example: bikri, kamai dikhao, maal ginti"><input className={inputCls} id="custom-word" value={word} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveWord(); if (e.key === "Escape") setAdding(false); }} autoFocus /></Field>
            <Field label="Runs this action"><select className={selectCls} id="custom-word-action" value={target} onChange={(e) => setTarget(e.target.value)}>{ACTIONS.map((a) => <option key={a.id} value={a.id}>{a.group} · {a.label}</option>)}</select></Field>
            {Object.keys(customWords).length ? (
              <div><div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Saved words</div>
                <div className="flex flex-wrap gap-1.5">{Object.entries(customWords).map(([w, id]) => <span key={w} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[12px] dark:bg-slate-800">{w} → {ACTION_BY_ID[id] ? ACTION_BY_ID[id].label.split(" — ")[0] : id}<button type="button" aria-label={"Remove " + w} onClick={() => { const n = { ...customWords }; delete n[w]; setCustomWords(n); }} className="text-slate-400 hover:text-rose-600"><X size={12} /></button></span>)}</div>
              </div>) : null}
            <div className="flex justify-end gap-2"><Btn onClick={() => setAdding(false)}>Back</Btn><Btn primary onClick={saveWord} disabled={!word.trim()}>Save word</Btn></div>
          </div>
        )}
        <div className="flex items-center gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2 text-[11.5px] text-slate-500 dark:border-slate-700 dark:bg-slate-950/50">
          <Languages size={13} /> English, Hinglish, हिंदी, मराठी
          <button type="button" onClick={() => setAdding((a) => !a)} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-amber-700 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-slate-800"><Plus size={13} /> Add My Local Word</button>
        </div>
      </div>
    </div>
  );
}

/* ---------- drawer shell ---------- */
const DRAWER_TABS = [["comments", "Comments", MessageCircle], ["copilot", "Copilot", Bot], ["pivot", "Pivot", Table2], ["charts", "Charts", BarChart3], ["whatif", "What-If", SlidersHorizontal], ["audit", "Audit", ShieldCheck], ["snapshots", "Snapshots", History]];
function Drawer({ tab, setTab, onClose, children }) {
  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:w-[380px] md:min-w-[380px]" aria-label="Side panel">
      <div className="flex items-center gap-0.5 overflow-x-auto border-b border-slate-200 px-1.5 py-1 dark:border-slate-800 hm-scroll">
        {DRAWER_TABS.map(([id, label, Ic]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={"inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-[12px] font-semibold " + (tab === id ? "bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950" : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800")}><Ic size={14} />{label}</button>
        ))}
        <button type="button" onClick={onClose} className="ml-auto rounded p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close panel"><X size={15} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto hm-scroll">{children}</div>
    </aside>
  );
}
const PanelHead = ({ title, sub, children }) => (<div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800"><div className="flex items-center gap-2"><h3 className="font-display text-[14px] font-bold text-slate-900 dark:text-white">{title}</h3><div className="ml-auto flex gap-1.5">{children}</div></div>{sub ? <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">{sub}</p> : null}</div>);

/* ---------- copilot ---------- */
async function askClaude(question, sheet, values, wb) {
  const ur = usedRange(sheet); const lines = [];
  if (ur) { lines.push(["#", ...Array.from({ length: Math.min(ur.c2, 19) + 1 }, (_, c) => colName(c))].join("\t")); for (let r = 0; r <= Math.min(ur.r2, 39); r++) { const row = [String(r + 1)]; for (let c = 0; c <= Math.min(ur.c2, 19); c++) { const v = values.get(A(r, c)); row.push(v === undefined || v === null || isSpark(v) ? "" : plainNumber(v)); } lines.push(row.join("\t")); } }
  const names = Object.entries(wb.names || {}).map(([n, d]) => { const sh = wb.sheets.find((s) => s.id === d.sheet); return `${n} = ${sh ? quoteSheet(sh.name) : "?"}!${d.ref}`; }).join("; ");
  const prompt = `You are the Copilot inside HM Sheets, a spreadsheet used by Hospitality Minds, an Indian hotel revenue-management firm. The user may write English, Hindi, Marathi or Hinglish. Answer in the same language style, in one or two short sentences. Use Indian number formatting with ₹ for money.\n\nActive sheet "${sheet.name}" (computed values; first column is the row number, first line gives column letters):\n${lines.join("\n")}\n\nNamed variables: ${names || "none"}.\nSupported functions: ${FUNC_NAMES.join(", ")}.\n\nReply with ONLY a JSON object, no prose around it: {"answer": "<short answer with the number>", "formula": "<one formula starting with = that computes the answer on this sheet using absolute A1 ranges such as $K$2:$K$11, or null>"}\n\nQuestion: ${question}`;
  let sample = null;
  try { sample = window.claude && typeof window.claude.use === "function" ? await window.claude.use("sample") : null; } catch (e) { sample = null; }
  let text = null; let via = null;
  if (sample) { const res = await sample(prompt, { modelTier: "default", cache: false }); text = res && res.text; via = "Claude"; }
  else {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 700, messages: [{ role: "user", content: prompt }] }) });
      if (r.ok) { const j = await r.json(); text = j && j.content && j.content[0] && j.content[0].text; via = "Claude API"; }
    } finally { clearTimeout(timer); }
  }
  if (!text) return null;
  const m = /\{[\s\S]*\}/.exec(text); let obj = null; try { obj = m ? JSON.parse(m[0]) : null; } catch (e) { obj = null; }
  return obj ? { ...obj, via } : { answer: text.trim(), formula: null, via };
}
function CopilotPanel({ sheet, comp, engine, wb, activeAddr, onInsert, onRunAction, autoAsk, onAutoAsked }) {
  const [msgs, setMsgs] = useState([{ who: "bot", kind: "text", text: "Namaste. Ask about this sheet in English or Hinglish, for example: \"Column K ka total nikalo jaha Status Active hai\"." }]);
  const [q, setQ] = useState(""); const [busy, setBusy] = useState(false); const [mode, setMode] = useState("auto");
  const endRef = useRef(null);
  useEffect(() => { if (endRef.current) endRef.current.scrollIntoView({ block: "end" }); }, [msgs]);
  const push = (m) => setMsgs((list) => [...list, m]);
  const ask = async (text) => {
    const question = (text || q).trim(); if (!question || busy) return; setQ(""); push({ who: "me", kind: "text", text: question });
    if (/^(auto[- ]?)?insights?$|insight do|kya khaas/i.test(question)) { push({ who: "bot", kind: "insights", items: autoInsights(sheet, comp.values), via: "Local engine" }); return; }
    const act = searchActions(question, {})[0];
    const local = localCopilot(question, sheet, comp.values, engine);
    if (mode !== "local") {
      setBusy(true);
      try {
        const res = await askClaude(question, sheet, comp.values, wb);
        if (res) {
          let formula = typeof res.formula === "string" && isFormula(res.formula) ? res.formula : null; let value = null;
          if (formula) { value = engine.evalFormulaText(formula, sheet.id); if (isErr(value)) formula = null; }
          push({ who: "bot", kind: formula ? "formula" : "text", title: res.answer, text: res.answer, formula, value, display: formula ? formatValue(value, typeof value === "number" && Math.abs(value) > 1000 ? "inr" : undefined) : null, via: res.via });
          setBusy(false); return;
        }
      } catch (e) { /* fall through to local engine */ }
      setBusy(false);
    }
    if (local.kind === "formula") push({ who: "bot", ...local, via: "Local engine" });
    else if (local.kind === "insights") push({ who: "bot", kind: "insights", items: local.items, via: "Local engine" });
    else if (act && act.score > 0.9) push({ who: "bot", kind: "action", text: `That sounds like "${act.a.label}".`, action: act.a.id, via: "Local engine" });
    else push({ who: "bot", kind: "text", text: (local.text ? local.text + " " : "") + "Try: \"Goa ka total net revenue\", \"average occupancy where Status Active\", \"sabse zyada RevPAR wali property\", \"kitne properties Review mein hai\".", via: "Local engine" });
  };
  useEffect(() => { if (autoAsk) { onAutoAsked && onAutoAsked(); ask(autoAsk); } }, [autoAsk]); // eslint-disable-line
  const chips = ["Auto-Insights", "Column K ka total nikalo jaha Status Active hai", "Goa ka total net revenue", "Sabse zyada RevPAR wali property", "Average occupancy where Status is Active", "Kitne properties Review mein hai"];
  return (
    <div className="flex h-full flex-col">
      <PanelHead title="Copilot" sub="Claude when available, local Hinglish engine as fallback.">
        <select aria-label="Copilot engine" id="copilot-mode" value={mode} onChange={(e) => setMode(e.target.value)} className="h-7 rounded-md border border-slate-300 bg-white px-1.5 text-[11.5px] dark:border-slate-600 dark:bg-slate-800"><option value="auto">Claude + fallback</option><option value="local">Local only</option></select>
      </PanelHead>
      <div className="min-h-0 flex-1 space-y-3 overflow-auto px-3 py-3 hm-scroll">
        {msgs.map((m, i) => m.who === "me" ? (
          <div key={i} className="ml-8 rounded-lg rounded-br-sm bg-slate-900 px-3 py-2 text-[13px] text-white dark:bg-amber-500 dark:text-slate-950">{m.text}</div>
        ) : (
          <div key={i} className="mr-4 rounded-lg rounded-bl-sm border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100">
            {m.kind === "formula" ? (<>
              <div className="text-[12px] text-slate-500 dark:text-slate-400">{m.title}</div>
              <div className="mt-0.5 font-display text-[19px] font-bold tabular-nums text-slate-900 dark:text-white">{m.display}</div>
              <code className="mt-1.5 block break-all rounded bg-white px-2 py-1 font-mono text-[11.5px] text-sky-800 dark:bg-slate-900 dark:text-sky-300">{m.formula}</code>
              <div className="mt-2 flex gap-1.5"><Btn onClick={() => onInsert(m.formula)}><ArrowDownToLine size={13} /> Insert at {activeAddr}</Btn><Btn onClick={() => { copyText(m.formula); }}><Copy size={13} /> Copy</Btn></div>
            </>) : m.kind === "insights" ? (<>
              <div className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-amber-700 dark:text-amber-400"><Sparkles size={13} /> Auto-Insights · {sheet.name}</div>
              <ul className="list-disc space-y-1 pl-4">{m.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
            </>) : m.kind === "action" ? (<>
              <div>{m.text}</div><Btn className="mt-2" onClick={() => onRunAction(m.action)}><Zap size={13} /> Run it</Btn>
            </>) : <div>{m.text}</div>}
            {m.via ? <div className="mt-1.5 text-[10.5px] uppercase tracking-wider text-slate-400">{m.via}</div> : null}
          </div>
        ))}
        {busy ? <div className="mr-4 animate-pulse rounded-lg border border-slate-200 px-3 py-2 text-[12.5px] text-slate-500 dark:border-slate-700">Asking Claude…</div> : null}
        <div ref={endRef} />
      </div>
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <div className="mb-2 flex flex-wrap gap-1.5">{chips.map((c) => <button key={c} type="button" onClick={() => ask(c)} className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11.5px] text-slate-600 hover:border-amber-400 hover:text-amber-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">{c === "Auto-Insights" ? "✦ Auto-Insights" : c}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); ask(); }} className="flex gap-2">
          <input id="copilot-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Poochiye… e.g. Mumbai ka total revenue" className={inputCls + " h-9"} />
          <button type="submit" disabled={busy || !q.trim()} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-40" aria-label="Send"><Send size={15} /></button>
        </form>
      </div>
    </div>
  );
}

/* ---------- pivot ---------- */
function PivotPanel({ sheet, comp, onInsertSheet }) {
  const tbl = useMemo(() => sheetTable(sheet, comp.values), [sheet, comp]);
  const fields = tbl ? tbl.colInfo.filter((c) => c.header) : [];
  const textF = fields.filter((f) => !f.numeric); const numF = fields.filter((f) => f.numeric);
  const [rowF, setRowF] = useState(null); const [colF, setColF] = useState(-1); const [valF, setValF] = useState(null); const [agg, setAgg] = useState("SUM");
  const rf = rowF ?? (textF.find((f) => /city|region|segment|status/i.test(f.header)) || textF[0] || fields[0] || {}).c;
  const vf = valF ?? (numF.find((f) => /net\s*rev/i.test(f.header)) || numF[0] || fields[0] || {}).c;
  if (!tbl || !fields.length) return <div className="p-4 text-[13px] text-slate-500">Pivot needs a table with a header row. This sheet looks empty.</div>;
  const pv = buildPivot(tbl, rf, colF, vf, agg); const vInfo = tbl.colInfo[vf] || {}; const vfmt = agg === "COUNT" ? undefined : vInfo.fmt === "inr" ? "lakh" : vInfo.fmt;
  const insert = () => {
    const cells = {}; const H = { b: 1, bg: "head" }; const fmt = agg === "COUNT" ? undefined : vInfo.fmt;
    cells.A1 = { v: tbl.headers[rf] || "Rows", s: H };
    pv.cols.forEach((ck, j) => { cells[A(0, j + 1)] = { v: colF === -1 ? `${agg} of ${tbl.headers[vf]}` : ck, s: H }; });
    const totC = pv.cols.length + 1; if (colF !== -1) cells[A(0, totC)] = { v: "Total", s: H };
    pv.rows.forEach((rk, i) => {
      cells[A(i + 1, 0)] = { v: rk };
      pv.matrix[i].forEach((v, j) => { if (v !== null) cells[A(i + 1, j + 1)] = { v: String(+v.toPrecision(12)), s: fmt ? { fmt } : undefined }; });
      if (colF !== -1) cells[A(i + 1, totC)] = { v: `=SUM(${A(i + 1, 1)}:${A(i + 1, totC - 1)})`, s: { b: 1, ...(fmt ? { fmt } : {}) } };
    });
    const tr = pv.rows.length + 1; cells[A(tr, 0)] = { v: "Grand Total", s: { b: 1, bg: "total" } };
    const lastC = colF !== -1 ? totC : pv.cols.length;
    for (let j = 1; j <= lastC; j++) cells[A(tr, j)] = { v: agg === "SUM" || agg === "COUNT" ? `=SUM(${A(1, j)}:${A(tr - 1, j)})` : agg === "AVG" ? `=AVERAGE(${A(1, j)}:${A(tr - 1, j)})` : `=${agg}(${A(1, j)}:${A(tr - 1, j)})`, s: { b: 1, bg: "total", ...(fmt ? { fmt } : {}) } };
    for (const k of Object.keys(cells)) if (!cells[k].s) delete cells[k].s;
    onInsertSheet(`Pivot · ${tbl.headers[vf]} by ${tbl.headers[rf]}`.replace(/\s*\(.*?\)/g, "").slice(0, 40), cells);
  };
  return (
    <div>
      <PanelHead title="Pivot table" sub={`Source: ${sheet.name}, ${tbl.rows.length} rows (total rows left out).`} />
      <div className="grid grid-cols-2 gap-3 px-4 py-3">
        <Field label="Rows"><select id="pv-rows" className={selectCls} value={rf} onChange={(e) => setRowF(+e.target.value)}>{fields.map((f) => <option key={f.c} value={f.c}>{f.header}</option>)}</select></Field>
        <Field label="Columns"><select id="pv-cols" className={selectCls} value={colF} onChange={(e) => setColF(+e.target.value)}><option value={-1}>(none)</option>{textF.map((f) => <option key={f.c} value={f.c}>{f.header}</option>)}</select></Field>
        <Field label="Values"><select id="pv-vals" className={selectCls} value={vf} onChange={(e) => setValF(+e.target.value)}>{fields.map((f) => <option key={f.c} value={f.c}>{f.header}</option>)}</select></Field>
        <Field label="Summarise by"><select id="pv-agg" className={selectCls} value={agg} onChange={(e) => setAgg(e.target.value)}>{["SUM", "COUNT", "AVG", "MIN", "MAX"].map((a) => <option key={a}>{a}</option>)}</select></Field>
      </div>
      <div className="mx-4 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700 hm-scroll">
        <table className="w-full text-[12px] tabular-nums">
          <thead><tr className="bg-slate-100 dark:bg-slate-800">{[tbl.headers[rf], ...pv.cols, ...(colF !== -1 ? ["Total"] : [])].map((h, i) => <th key={i} className={"whitespace-nowrap px-2 py-1.5 font-semibold text-slate-700 dark:text-slate-200 " + (i ? "text-right" : "text-left")}>{i && colF === -1 ? `${agg} of ${tbl.headers[vf]}` : h}</th>)}</tr></thead>
          <tbody>
            {pv.rows.map((rk, i) => <tr key={rk} className="border-t border-slate-100 dark:border-slate-800"><td className="whitespace-nowrap px-2 py-1 text-slate-700 dark:text-slate-200">{rk}</td>{pv.matrix[i].map((v, j) => <td key={j} className="whitespace-nowrap px-2 py-1 text-right">{v === null ? "" : formatValue(v, vfmt, agg === "AVG" && !vfmt ? 2 : undefined)}</td>)}{colF !== -1 ? <td className="px-2 py-1 text-right font-semibold">{formatValue(pv.rowTotals[i], vfmt)}</td> : null}</tr>)}
            <tr className="border-t-2 border-amber-300 bg-amber-50 font-semibold dark:border-amber-700 dark:bg-amber-900/20"><td className="px-2 py-1">Grand Total</td>{pv.colTotals.map((v, j) => <td key={j} className="px-2 py-1 text-right">{formatValue(v, vfmt, agg === "AVG" && !vfmt ? 2 : undefined)}</td>)}{colF !== -1 ? <td className="px-2 py-1 text-right">{formatValue(pv.grand, vfmt)}</td> : null}</tr>
          </tbody>
        </table>
      </div>
      <div className="px-4 py-3"><Btn primary onClick={insert}><FilePlus2 size={14} /> Insert as New Sheet</Btn></div>
    </div>
  );
}

/* ---------- charts ---------- */
function ChartCard({ sheet, comp, chart, dark, onUpdate, onDelete, height }) {
  const data = useMemo(() => chartData(sheet, comp.values, chart), [sheet, comp, chart]);
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-1 flex items-center gap-1">
        <input aria-label="Chart title" value={chart.title || ""} onChange={(e) => onUpdate({ title: e.target.value })} className="min-w-0 flex-1 bg-transparent font-display text-[13px] font-bold text-slate-900 outline-none dark:text-white" />
        {CHART_TYPES.map(([id, label, Ic]) => <button key={id} type="button" title={label} aria-label={label} onClick={() => onUpdate({ type: id })} className={"rounded p-1 " + (chart.type === id ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300" : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200")}><Ic size={14} /></button>)}
        <button type="button" onClick={onDelete} aria-label="Delete chart" className="rounded p-1 text-slate-400 hover:text-rose-600"><Trash2 size={14} /></button>
      </div>
      <ChartView data={data} chart={chart} dark={dark} height={height || 210} />
      {data && data.series.length > 1 ? <div className="mt-1.5 flex flex-wrap gap-1">{data.series.map((s) => { const on = !chart.show || chart.show.includes(s.name); return <button key={s.name} type="button" onClick={() => { const cur = chart.show || data.series.map((x) => x.name); const next = on ? cur.filter((n) => n !== s.name) : [...cur, s.name]; onUpdate({ show: next.length ? next : [s.name] }); }} className={"rounded-full px-2 py-0.5 text-[11px] " + (on ? "bg-slate-900 text-white dark:bg-slate-200 dark:text-slate-900" : "bg-slate-100 text-slate-500 dark:bg-slate-800")}>{s.name}</button>; })}</div> : null}
      <div className="mt-1 text-[10.5px] text-slate-400">Range {chart.range} · live</div>
    </div>
  );
}
function ChartsPanel({ sheet, comp, dark, selRange, onAdd, onUpdate, onDelete, dock, setDock }) {
  return (
    <div>
      <PanelHead title="Charts" sub="Built from cell ranges. They redraw as values change.">
        <IconBtn icon={dock === "bottom" ? PanelRight : PanelBottom} label={dock === "bottom" ? "Dock charts in side panel" : "Dock charts below grid"} onClick={() => setDock(dock === "bottom" ? "side" : "bottom")} />
      </PanelHead>
      <div className="space-y-3 p-3">
        <Btn primary onClick={onAdd} className="w-full"><Plus size={14} /> Add chart from selection ({selRange})</Btn>
        {(sheet.charts || []).length === 0 ? <p className="text-[12.5px] text-slate-500">No charts on this sheet. Select a block with labels in the first column and numbers beside them, then add a chart.</p> : null}
        {dock !== "bottom" ? (sheet.charts || []).map((ch) => <ChartCard key={ch.id} sheet={sheet} comp={comp} chart={ch} dark={dark} onUpdate={(p) => onUpdate(ch.id, p)} onDelete={() => onDelete(ch.id)} />) : <p className="text-[12.5px] text-slate-500">Charts are docked below the grid.</p>}
      </div>
    </div>
  );
}

/* ---------- what-if sliders ---------- */
function WhatIfPanel({ wb, engine, graph, onSlideStart, onSlide, onRemove, onConvertActive, onJump, activeIsNumeric }) {
  const list = [];
  for (const sh of wb.sheets) for (const [addr, cfg] of Object.entries(sh.sliders || {})) { const p = parseA1(addr); list.push({ sh, addr, cfg, p }); }
  return (
    <div>
      <PanelHead title="Live What-If Sliders" sub="Drag a slider. Every formula and chart that depends on it recalculates." />
      <div className="space-y-3 p-3">
        <Btn onClick={onConvertActive} disabled={!activeIsNumeric} className="w-full" title={activeIsNumeric ? "" : "Select a cell holding a typed number"}><SlidersHorizontal size={14} /> Convert selected cell to slider</Btn>
        {!list.length ? <p className="text-[12.5px] text-slate-500">No sliders yet. Right-click a numeric cell and choose “Convert to Live Slider”.</p> : null}
        {list.map(({ sh, addr, cfg, p }) => {
          const v = engine.sheetValue(sh.id, p.r, p.c); const fmt = ((sh.cells[addr] || {}).s || {}).fmt;
          const deps = [...dependentsOf(graph, sh.id, p.r, p.c, 6).entries()].map(([k, d]) => ({ n: graph.get(k), d })).filter((x) => x.n).sort((a, b) => a.d - b.d).slice(0, 6);
          const label = labelFor(wb, engine, sh.id, p.r, p.c) || addr;
          return (
            <div key={sh.id + addr} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div className="flex items-baseline gap-2">
                <button type="button" onClick={() => onJump(sh.id, addr)} className="text-left text-[12.5px] font-semibold text-slate-800 hover:underline dark:text-slate-100">{label}</button>
                <span className="text-[11px] text-slate-400">{sh.name}!{addr}</span>
                <button type="button" onClick={() => onRemove(sh.id, addr)} className="ml-auto text-[11px] text-slate-400 hover:text-rose-600">Remove</button>
              </div>
              <div className="mt-1 font-display text-[22px] font-bold tabular-nums text-amber-700 dark:text-amber-400">{formatValue(v, fmt)}</div>
              <input type="range" aria-label={"Slider " + label} className="hm-range w-full" min={cfg.min} max={cfg.max} step={cfg.step} value={typeof v === "number" ? v : cfg.min} onPointerDown={() => onSlideStart(sh.id, addr)} onChange={(e) => onSlide(sh.id, addr, e.target.value)} />
              <div className="flex justify-between text-[10.5px] tabular-nums text-slate-400"><span>{formatValue(cfg.min, fmt)}</span><span>step {formatValue(cfg.step, fmt === "pct" ? "pct" : undefined)}</span><span>{formatValue(cfg.max, fmt)}</span></div>
              {deps.length ? <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">{deps.map(({ n }) => { const dv = engine.sheetValue(n.sid, n.r, n.c); const dsh = wb.sheets.find((s) => s.id === n.sid); const dfmt = ((dsh.cells[A(n.r, n.c)] || {}).s || {}).fmt; return <button key={n.sid + A(n.r, n.c)} type="button" onClick={() => onJump(n.sid, A(n.r, n.c))} className="flex w-full items-center gap-2 text-left text-[12px]"><span className="truncate text-slate-500 dark:text-slate-400">{labelFor(wb, engine, n.sid, n.r, n.c) || A(n.r, n.c)}</span><span className="ml-auto shrink-0 font-semibold tabular-nums text-violet-700 dark:text-violet-300">{isSpark(dv) ? "trend" : formatValue(dv, dfmt)}</span></button>; })}</div> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- audit ---------- */
function AuditPanel({ issues, onJump, onFix, onRescan, ranAt }) {
  const groups = {}; for (const it of issues) (groups[it.kind] = groups[it.kind] || []).push(it);
  const order = ["error", "cycle", "hardcode", "inconsistent", "dupid", "outlier", "magic"];
  const tone = { rose: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300", amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300", slate: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200" };
  const high = issues.filter((x) => x.sev === "high").length;
  return (
    <div>
      <PanelHead title="Smart Audit & Anomaly Guard" sub={`Scanned all sheets ${ranAt}. ${issues.length ? issues.length + " findings, " + high + " high priority." : "No findings."}`}><IconBtn icon={RotateCcw} label="Scan again" onClick={onRescan} /></PanelHead>
      <div className="space-y-4 p-3">
        <div className="grid grid-cols-2 gap-2 text-[11.5px]">
          {["hardcode", "inconsistent", "dupid", "outlier"].map((k) => <div key={k} className="rounded-md border border-slate-200 px-2 py-1.5 dark:border-slate-700"><div className="font-display text-[18px] font-bold tabular-nums text-slate-900 dark:text-white">{(groups[k] || []).length}</div><div className="text-slate-500 dark:text-slate-400">{AUDIT_KINDS[k].label}</div></div>)}
        </div>
        {!issues.length ? <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-[13px] text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"><Check size={16} /> Clean. No hardcoded numbers, inconsistent formulas, duplicate IDs or outliers found.</div> : null}
        {order.filter((k) => groups[k]).map((k) => (
          <div key={k}>
            <div className="mb-1.5 flex items-center gap-2"><span className={"rounded-full px-2 py-0.5 text-[11px] font-semibold " + tone[AUDIT_KINDS[k].tone]}>{groups[k].length}</span><span className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100">{AUDIT_KINDS[k].label}</span></div>
            <div className="space-y-1.5">{groups[k].slice(0, 40).map((it, i) => (
              <div key={i} className="rounded-md border border-slate-200 px-2.5 py-2 text-[12.5px] dark:border-slate-700">
                <div className="flex items-center gap-2"><button type="button" onClick={() => onJump(it.sid, it.addr)} className="font-mono text-[12px] font-semibold text-sky-700 hover:underline dark:text-sky-400">{it.sheetName}!{it.addr}</button>
                  {(it.kind === "hardcode" || it.kind === "inconsistent") ? <button type="button" onClick={() => onFix(it)} className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-slate-800"><Wand2 size={12} /> Use row formula</button> : null}</div>
                <div className="mt-0.5 text-slate-600 dark:text-slate-300">{it.msg}</div>
              </div>))}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- snapshots ---------- */
function SnapshotsPanel({ wb, diffId, setDiffId, onSave, onRestore, onDelete, activeSheetId, onJump, whoName }) {
  const [name, setName] = useState("");
  const active = wb.sheets.find((s) => s.id === activeSheetId);
  return (
    <div>
      <PanelHead title="Time-Travel Snapshots" sub="Save named checkpoints, compare with the live sheet, restore in one click." />
      <div className="space-y-3 p-3">
        <form onSubmit={(e) => { e.preventDefault(); onSave(name.trim() || "Checkpoint " + (wb.snapshots.length + 1)); setName(""); }} className="flex gap-2">
          <input id="snapshot-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Before Diwali rate change" />
          <Btn primary type="submit"><Camera size={14} /> Save</Btn>
        </form>
        {diffId ? <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-slate-50 px-2.5 py-2 text-[11.5px] dark:bg-slate-800/60"><span className="font-semibold text-slate-700 dark:text-slate-200">Diff on</span><span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-sm" style={{ background: DIFF_COLORS.add }} /> added</span><span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-sm" style={{ background: DIFF_COLORS.edit }} /> edited</span><span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-sm" style={{ background: DIFF_COLORS.clear }} /> cleared</span><span className="text-slate-500">Hover a cell for before/now.</span></div> : null}
        {!wb.snapshots.length ? <p className="text-[12.5px] text-slate-500">No checkpoints yet. Save one before a big change, then edit freely.</p> : null}
        {[...wb.snapshots].reverse().map((sn) => {
          const snSheet = sn.sheets ? sn.sheets.find((s) => s.id === activeSheetId) : null; const d = active && snSheet ? diffSheet(snSheet, active) : null;
          const counts = { add: 0, edit: 0, clear: 0 }; if (d) for (const x of d.values()) counts[x.kind]++;
          const on = diffId === sn.id;
          return (
            <div key={sn.id} className={"rounded-lg border p-2.5 " + (on ? "border-amber-400 bg-amber-50/60 dark:border-amber-600 dark:bg-amber-900/10" : "border-slate-200 dark:border-slate-700")}>
              <div className="flex items-baseline gap-2"><span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">{sn.name}</span><span className="ml-auto text-[11px] text-slate-400">{new Date(sn.ts).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span></div>
              <div className="mt-0.5 text-[11.5px] text-slate-500">{!sn.sheets ? "Stored in the team workspace. Diff or Restore loads it." : d ? (d.size ? `This sheet: ${counts.add} added, ${counts.edit} edited, ${counts.clear} cleared` : "This sheet matches the checkpoint") : "This sheet did not exist then"}{sn.by && whoName ? " · saved by " + whoName(sn.by) : ""}</div>
              <div className="mt-2 flex gap-1.5">
                <Btn onClick={() => setDiffId(on ? null : sn.id)} className={on ? "!border-amber-500 !text-amber-800 dark:!text-amber-300" : ""}><GitCompare size={13} /> {on ? "Hide diff" : "Diff"}</Btn>
                <Btn onClick={() => onRestore(sn.id)}><RotateCcw size={13} /> Restore</Btn>
                <button type="button" onClick={() => onDelete(sn.id)} aria-label={"Delete " + sn.name} className="ml-auto rounded p-1.5 text-slate-400 hover:text-rose-600"><Trash2 size={14} /></button>
              </div>
            </div>
          );
        })}
        <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="mb-1.5 flex items-center gap-2"><ListOrdered size={14} className="text-amber-600" /><span className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100">Recent edits</span><span className="ml-auto text-[11px] text-slate-400">last {Math.min(60, (wb.log || []).length)}</span></div>
          {!(wb.log || []).length ? <p className="text-[12.5px] text-slate-500">Edits you make are listed here with the old and new value.</p> :
            <div className="space-y-1">{[...(wb.log || [])].reverse().slice(0, 60).map((x, i) => { const sh = wb.sheets.find((s) => s.id === x.sid); return (
              <button key={i} type="button" disabled={!x.addr || !sh} onClick={() => x.addr && sh && onJump(x.sid, x.addr)} className="flex w-full items-baseline gap-2 rounded px-1.5 py-1 text-left text-[12px] hover:bg-slate-50 disabled:hover:bg-transparent dark:hover:bg-slate-800">
                <span className="w-[42px] shrink-0 tabular-nums text-slate-400">{new Date(x.ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>{x.by && whoName ? <span className="max-w-[70px] shrink-0 truncate font-medium text-slate-500 dark:text-slate-400">{whoName(x.by)}</span> : null}
                {x.ev ? <span className="min-w-0 flex-1 truncate italic text-slate-600 dark:text-slate-300">{x.a}</span> : <><span className="shrink-0 font-mono text-sky-700 dark:text-sky-400">{x.sid === activeSheetId ? "" : (sh ? sh.name : "?") + "!"}{x.addr}</span><span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300"><span className="text-rose-600 line-through decoration-rose-300 dark:text-rose-400">{x.b || "(blank)"}</span> → {x.a || "(blank)"}</span></>}
              </button>); })}</div>}
        </div>
      </div>
    </div>
  );
}

function NoteModal({ addr, current, onSave, onClose, whoName }) {
  const [t, setT] = useState(current ? current.t : "");
  return (
    <Modal title={"Note · " + addr} icon={StickyNote} onClose={onClose} footer={<>{current ? <Btn onClick={() => { onSave(""); onClose(); }}>Delete note</Btn> : null}<Btn primary onClick={() => { onSave(t); onClose(); }}>Save note</Btn></>}>
      <textarea id="note-text" autoFocus value={t} onChange={(e) => setT(e.target.value)} rows={5} className={inputCls + " h-auto py-2"} placeholder="e.g. Rate dropped after the Diwali promo ended" />
      <div className="mt-1.5 text-[11.5px] text-slate-500">{current && current.ts ? "Last edited " + (current.by && whoName ? "by " + whoName(current.by) + " " : "") + new Date(current.ts).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) + ". " : ""}Notes show as a gold corner on the cell and export to Excel as comments.</div>
    </Modal>
  );
}
function CellHistoryModal({ addr, entries, onRestore, onClose, whoName }) {
  return (
    <Modal title={"Edit history · " + addr} icon={ListOrdered} onClose={onClose}>
      {!entries.length ? <p className="text-[13px] text-slate-500">No edits recorded for this cell in this browser yet.</p> :
        <div className="space-y-1.5">{[...entries].reverse().map((x, i) => (
          <div key={i} className="flex items-center gap-2 rounded-md border border-slate-200 px-2.5 py-1.5 text-[12.5px] dark:border-slate-700">
            <span className="w-[92px] shrink-0 tabular-nums text-slate-400">{new Date(x.ts).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>{x.by && whoName ? <span className="w-[72px] shrink-0 truncate font-medium text-slate-500">{whoName(x.by)}</span> : null}
            <span className="min-w-0 flex-1 break-all"><span className="text-rose-600 line-through decoration-rose-300 dark:text-rose-400">{x.b || "(blank)"}</span> → <span className="font-medium">{x.a || "(blank)"}</span></span>
            <button type="button" onClick={() => onRestore(x.b)} className="shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-semibold text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-slate-800">Restore old</button>
          </div>))}</div>}
      <p className="mt-3 text-[11.5px] text-slate-500">Last 500 edits across all sheets. In the team workspace this includes everyone's edits from the last 14 days.</p>
    </Modal>
  );
}

/* ---------- formula x-ray ---------- */
function xraySteps(engine, sid, raw) {
  const body = raw.slice(1); const ast = parseCached(body);
  if (ast.type === "perr") return [{ text: body, value: ast.err }];
  const nodes = [];
  const walk = (n) => { if (!n) return; if (n.type === "bin") { walk(n.l); walk(n.r); } else if (n.type === "un" || n.type === "pct") walk(n.a); else if (n.type === "call") n.args.forEach(walk); if (["call", "bin", "un", "pct", "name", "ref", "range"].includes(n.type)) nodes.push(n); };
  walk(ast);
  const seen = new Set(); const out = [];
  for (const n of nodes) { const text = body.slice(n.s, n.e).trim(); if (seen.has(text)) continue; seen.add(text); out.push({ text, value: engine.evalExpr(n, sid), kind: n.type }); }
  return out.slice(-18);
}
const showVal = (v) => { if (isArr(v)) { const flatv = v.flat(); return `[${v.length}×${v[0].length}] ` + flatv.slice(0, 4).map((x) => formatValue(x)).join(", ") + (flatv.length > 4 ? ", …" : ""); } if (isSpark(v)) return `sparkline of ${v.spark.length} points`; if (typeof v === "string") return '"' + v + '"'; return formatValue(v); };
function XRayPanel({ wb, engine, sid, addr, raw, prec, deps, graph, onJump, onClose }) {
  const steps = useMemo(() => (isFormula(raw) ? xraySteps(engine, sid, raw) : []), [engine, sid, raw]);
  const directDeps = [...deps.entries()].filter(([, d]) => d === 1).map(([k]) => graph.get(k)).filter(Boolean);
  const ext = prec.direct.filter((rf) => rf.sid !== sid || rf.viaName);
  return (
    <div className="border-b border-slate-200 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200"><ScanEye size={14} className="text-amber-600" /> Formula X-Ray · {addr}</span>
        <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-sm" style={{ background: XR_COLORS.p1 }} /> precedents (feeds this cell)</span>
        <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-sm" style={{ background: XR_COLORS.d1 }} /> dependents (uses this cell)</span>
        <span className="text-slate-500">Lighter shade = indirect</span>
        <button type="button" onClick={onClose} className="ml-auto text-slate-400 hover:text-slate-700" aria-label="Close X-Ray"><X size={14} /></button>
      </div>
      <div className="mt-1.5 grid gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="max-h-[132px] overflow-auto rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 hm-scroll">
          {!isFormula(raw) ? <div className="px-2.5 py-2 text-[12px] text-slate-500">This cell holds a typed value. {deps.size ? `${deps.size} formula cells depend on it.` : "No formulas use it."}</div> :
            <table className="w-full text-[12px]"><tbody>{steps.map((s, i) => <tr key={i} className="border-b border-slate-100 last:border-0 dark:border-slate-800"><td className="w-6 px-2 py-1 text-right tabular-nums text-slate-400">{i + 1}</td><td className="px-2 py-1 font-mono text-[11.5px] text-sky-800 dark:text-sky-300 break-all">{s.text}</td><td className={"whitespace-nowrap px-2 py-1 text-right font-semibold tabular-nums " + (isErr(s.value) ? "text-rose-600" : "text-slate-800 dark:text-slate-100")}>{showVal(s.value)}</td></tr>)}</tbody></table>}
        </div>
        <div className="max-h-[132px] space-y-1 overflow-auto text-[11.5px] hm-scroll">
          {ext.length ? <div><span className="font-semibold text-blue-700 dark:text-blue-400">Inputs elsewhere: </span>{ext.map((rf, i) => <button key={i} type="button" onClick={() => onJump(rf.sid, A(rf.r1, rf.c1))} className="mr-1.5 font-mono text-sky-700 hover:underline dark:text-sky-400">{rf.viaName ? rf.viaName : refLabel(wb, rf.sid, rangeA1(rf), sid)}</button>)}</div> : null}
          <div><span className="font-semibold text-violet-700 dark:text-violet-400">Used by: </span>{directDeps.length ? directDeps.slice(0, 14).map((n, i) => <button key={i} type="button" onClick={() => onJump(n.sid, A(n.r, n.c))} className="mr-1.5 font-mono text-violet-700 hover:underline dark:text-violet-300">{refLabel(wb, n.sid, A(n.r, n.c), sid)}</button>) : <span className="text-slate-500">no formulas</span>}{deps.size > directDeps.length ? <span className="text-slate-500"> +{deps.size - directDeps.length} indirect</span> : null}</div>
        </div>
      </div>
    </div>
  );
}

/* ---------- modals ---------- */
function GoalSeekModal({ wb, sid, defaults, onApply, onClose }) {
  const sh = wb.sheets.find((s) => s.id === sid);
  const [setCellTxt, setSetCell] = useState(defaults.target || ""); const [toVal, setToVal] = useState(defaults.value || ""); const [chg, setChg] = useState(defaults.changing || "");
  const [res, setRes] = useState(null);
  const solve = () => {
    const t = parseTargetRef(wb, setCellTxt, sid); const c = parseTargetRef(wb, chg, sid); const goal = parseLiteral(String(toVal).replace(/₹/g, ""));
    if (!t) return setRes({ ok: false, message: "Set cell is not a valid address." });
    if (!c) return setRes({ ok: false, message: "Changing cell is not a valid address or name." });
    if (typeof goal !== "number") return setRes({ ok: false, message: "Target value must be a number. 85% and 2,50,000 both work." });
    const tsh = wb.sheets.find((s) => s.id === t.sid); const csh = wb.sheets.find((s) => s.id === c.sid);
    if (!tsh.cells[t.addr] || !isFormula(tsh.cells[t.addr].v)) return setRes({ ok: false, message: "Set cell must contain a formula." });
    if (csh.cells[c.addr] && isFormula(csh.cells[c.addr].v)) return setRes({ ok: false, message: "Changing cell must hold a typed number, not a formula." });
    const r = goalSeek(wb, t.sid, t.addr, goal, c.sid, c.addr); setRes({ ...r, t, c, goal });
  };
  const cfmt = res && res.c ? (((wb.sheets.find((s) => s.id === res.c.sid).cells[res.c.addr] || {}).s || {}).fmt) : undefined;
  const tfmt = res && res.t ? (((wb.sheets.find((s) => s.id === res.t.sid).cells[res.t.addr] || {}).s || {}).fmt) : undefined;
  return (
    <Modal title="Goal Seek" icon={Target} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn onClick={solve}><Calculator size={14} /> Solve</Btn><Btn primary disabled={!res || !res.ok} onClick={() => { onApply(res.c.sid, res.c.addr, res.x); onClose(); }}><Check size={14} /> Apply</Btn></>}>
      <p className="mb-3 text-[12.5px] text-slate-500 dark:text-slate-400">Find the input that makes a formula hit your target. Solved with the secant method, with a bracketing bisection fallback.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Set cell" hint="Formula cell"><input id="gs-set" className={inputCls} value={setCellTxt} onChange={(e) => setSetCell(e.target.value)} /></Field>
        <Field label="To value"><input id="gs-to" className={inputCls} value={toVal} onChange={(e) => setToVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && solve()} autoFocus /></Field>
        <Field label="By changing" hint="Cell or Named Variable"><input id="gs-chg" className={inputCls} value={chg} onChange={(e) => setChg(e.target.value)} /></Field>
      </div>
      <div className="mt-1 text-[11.5px] text-slate-500">On sheet {sh ? sh.name : ""}. Use 'Sheet Name'!B5 for other sheets.</div>
      {res ? (res.ok ? (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-900/20">
          <div className="text-[12px] text-emerald-800 dark:text-emerald-300">Solved in {res.iterations} evaluations</div>
          <div className="mt-1 text-[13px] text-slate-800 dark:text-slate-100">Set <b>{refLabel(wb, res.c.sid, res.c.addr, sid)}</b> to <b className="font-display text-[17px] tabular-nums">{formatValue(res.x, cfmt, cfmt === "pct" ? 2 : undefined)}</b></div>
          <div className="text-[12px] text-slate-600 dark:text-slate-300">{refLabel(wb, res.t.sid, res.t.addr, sid)} becomes {formatValue(res.achieved, tfmt)}</div>
          {cfmt === "pct" && (res.x > 1 || res.x < 0) ? <div className="mt-1 flex items-center gap-1 text-[12px] text-amber-700 dark:text-amber-400"><AlertTriangle size={13} /> This needs a rate outside 0 to 100%. The target may not be reachable in practice.</div> : null}
        </div>) : <div className="mt-4 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-[12.5px] text-rose-800 dark:bg-rose-900/30 dark:text-rose-300"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{res.message}</div>) : null}
    </Modal>
  );
}
function SliderModal({ addr, value, fmt, existing, onSave, onClose }) {
  const isPct = fmt === "pct" || (typeof value === "number" && value > 0 && value <= 1);
  const base = typeof value === "number" ? value : 0;
  const d = existing || (isPct ? { min: 0, max: 1, step: 0.01 } : { min: Math.min(0, base), max: base === 0 ? 100 : +(Math.abs(base) * 2).toPrecision(3), step: base === 0 ? 1 : +(Math.pow(10, Math.floor(Math.log10(Math.abs(base) || 1)) - 1)).toPrecision(1) });
  const [mn, setMn] = useState(String(d.min)); const [mx, setMx] = useState(String(d.max)); const [st, setSt] = useState(String(d.step));
  const a = parseLiteral(mn), b = parseLiteral(mx), s = parseLiteral(st);
  const ok = typeof a === "number" && typeof b === "number" && typeof s === "number" && b > a && s > 0;
  return (
    <Modal title={"Live slider · " + addr} icon={SlidersHorizontal} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn primary disabled={!ok} onClick={() => { onSave({ min: a, max: b, step: s }); onClose(); }}><Check size={14} /> {existing ? "Update slider" : "Create slider"}</Btn></>}>
      <p className="mb-3 text-[12.5px] text-slate-500 dark:text-slate-400">Current value {formatValue(base, fmt)}. {isPct ? "Percent values are fractions: 0.75 means 75%." : ""}</p>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Min"><input id="sl-min" className={inputCls} value={mn} onChange={(e) => setMn(e.target.value)} autoFocus /></Field>
        <Field label="Max"><input id="sl-max" className={inputCls} value={mx} onChange={(e) => setMx(e.target.value)} /></Field>
        <Field label="Step"><input id="sl-step" className={inputCls} value={st} onChange={(e) => setSt(e.target.value)} /></Field>
      </div>
      {!ok ? <div className="mt-2 text-[12px] text-rose-600">Max must be above Min, and Step above 0.</div> : null}
    </Modal>
  );
}
function CFModal({ sheet, range, onAdd, onDelete, onClose }) {
  const [type, setType] = useState("gt"); const [val, setVal] = useState(""); const [color, setColor] = useState("amber"); const [rng, setRng] = useState(range);
  const needs = ["gt", "lt", "eq", "contains", "top", "bottom"].includes(type);
  const types = [["gt", "Greater than"], ["lt", "Less than"], ["eq", "Equal to"], ["contains", "Text contains"], ["dup", "Duplicate values"], ["top", "Top N"], ["bottom", "Bottom N"], ["heat", "Heatmap (colour scale)"], ["bar", "In-cell data bars"]];
  return (
    <Modal title="Conditional formatting" icon={Highlighter} onClose={onClose} footer={<><Btn onClick={onClose}>Done</Btn><Btn primary disabled={!parseRangeA1(rng) || (needs && val === "")} onClick={() => { onAdd({ id: uid(), range: rangeA1(parseRangeA1(rng)), type, value: val, color }); setVal(""); }}><Plus size={14} /> Add rule</Btn></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Apply to"><input id="cf-range" className={inputCls} value={rng} onChange={(e) => setRng(e.target.value)} /></Field>
        <Field label="Rule"><select id="cf-type" className={selectCls} value={type} onChange={(e) => setType(e.target.value)}>{types.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        {needs ? <Field label={type === "top" || type === "bottom" ? "N" : "Value"} hint={type === "gt" || type === "lt" ? "For percent cells use 0.6 or 60%" : ""}><input id="cf-value" className={inputCls} value={val} onChange={(e) => setVal(e.target.value)} /></Field> : <div />}
        <Field label="Colour"><div className="flex gap-1.5 pt-1">{Object.entries(CF_COLORS).map(([k, rgb]) => <button key={k} type="button" aria-label={k} onClick={() => setColor(k)} className={"h-6 w-6 rounded-full ring-offset-2 dark:ring-offset-slate-900 " + (color === k ? "ring-2 ring-slate-900 dark:ring-white" : "")} style={{ background: `rgb(${rgb.join(",")})` }} />)}</div></Field>
      </div>
      <div className="mt-4">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Rules on this sheet</div>
        {!(sheet.cf || []).length ? <div className="text-[12.5px] text-slate-500">None yet.</div> : (sheet.cf || []).map((r) => <div key={r.id} className="flex items-center gap-2 border-b border-slate-100 py-1.5 text-[12.5px] dark:border-slate-800"><span className="h-3 w-3 rounded-full" style={{ background: `rgb(${(CF_COLORS[r.color] || CF_COLORS.amber).join(",")})` }} /><span className="font-mono">{r.range}</span><span className="text-slate-500">{(types.find((t) => t[0] === r.type) || [0, r.type])[1]} {r.value}</span><button type="button" onClick={() => onDelete(r.id)} className="ml-auto text-slate-400 hover:text-rose-600" aria-label="Delete rule"><Trash2 size={13} /></button></div>)}
      </div>
    </Modal>
  );
}
function FindModal({ wb, sid, onJump, onReplace, onClose }) {
  const [find, setFind] = useState(""); const [rep, setRep] = useState(""); const [all, setAll] = useState(false); const [mc, setMc] = useState(false); const [idx, setIdx] = useState(0);
  const matches = useMemo(() => {
    if (!find) return []; const out = []; const f = mc ? find : find.toLowerCase();
    for (const sh of wb.sheets) { if (!all && sh.id !== sid) continue; for (const [addr, cell] of Object.entries(sh.cells)) { const t = String(cell.v ?? ""); if ((mc ? t : t.toLowerCase()).includes(f)) out.push({ sid: sh.id, sheet: sh.name, addr, text: t }); } }
    return out.sort((a, b) => (a.sid === b.sid ? (parseA1(a.addr).r - parseA1(b.addr).r) || (parseA1(a.addr).c - parseA1(b.addr).c) : 0));
  }, [find, all, mc, wb, sid]);
  const next = () => { if (!matches.length) return; const m = matches[idx % matches.length]; onJump(m.sid, m.addr); setIdx((i) => i + 1); };
  return (
    <Modal title="Find & Replace" icon={Replace} onClose={onClose} footer={<><Btn onClick={next} disabled={!matches.length}>Find next</Btn><Btn primary disabled={!matches.length} onClick={() => onReplace(find, rep, mc, all)}>Replace all ({matches.length})</Btn></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Find"><input id="find-text" className={inputCls} value={find} onChange={(e) => { setFind(e.target.value); setIdx(0); }} onKeyDown={(e) => e.key === "Enter" && next()} autoFocus /></Field>
        <Field label="Replace with"><input id="replace-text" className={inputCls} value={rep} onChange={(e) => setRep(e.target.value)} /></Field>
      </div>
      <div className="mt-2 flex gap-4 text-[12.5px]"><label className="inline-flex items-center gap-1.5"><input type="checkbox" id="find-all" checked={all} onChange={(e) => setAll(e.target.checked)} /> All sheets</label><label className="inline-flex items-center gap-1.5"><input type="checkbox" id="find-case" checked={mc} onChange={(e) => setMc(e.target.checked)} /> Match case</label></div>
      <div className="mt-3 max-h-48 overflow-auto rounded-md border border-slate-200 dark:border-slate-700 hm-scroll">{matches.slice(0, 200).map((m, i) => <button key={i} type="button" onClick={() => onJump(m.sid, m.addr)} className="flex w-full gap-2 border-b border-slate-100 px-2 py-1 text-left text-[12px] last:border-0 hover:bg-amber-50 dark:border-slate-800 dark:hover:bg-slate-800"><span className="w-28 shrink-0 truncate font-mono text-sky-700 dark:text-sky-400">{all ? m.sheet + "!" : ""}{m.addr}</span><span className="truncate">{m.text}</span></button>)}{find && !matches.length ? <div className="p-2 text-[12px] text-slate-500">No matches.</div> : null}</div>
    </Modal>
  );
}
function ValidationModal({ range, current, onSave, onClear, onClose }) {
  const [opts, setOpts] = useState(current ? current.join(", ") : "Active, Review, Paused");
  const list = opts.split(",").map((s) => s.trim()).filter(Boolean);
  return (
    <Modal title={"Dropdown list · " + range} icon={ListFilter} onClose={onClose} footer={<><Btn onClick={onClear}>Remove dropdown</Btn><Btn primary disabled={!list.length} onClick={() => { onSave(list); onClose(); }}>Apply</Btn></>}>
      <Field label="Options, comma separated"><input id="dv-options" className={inputCls} value={opts} onChange={(e) => setOpts(e.target.value)} autoFocus /></Field>
      <div className="mt-2 flex flex-wrap gap-1.5">{list.map((o) => <span key={o} className={"rounded-full px-2 py-0.5 text-[11.5px] font-semibold " + statusTone(o)}>{o}</span>)}</div>
    </Modal>
  );
}
function SplitModal({ sample, onApply, onClose }) {
  const [d, setD] = useState(","); const [custom, setCustom] = useState("");
  const delim = d === "custom" ? custom : d;
  const parts = sample && delim ? String(sample).split(delim).map((x) => x.trim()) : [];
  return (
    <Modal title="Split column" icon={Split} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn primary disabled={!delim} onClick={() => { onApply(delim); onClose(); }}>Split</Btn></>}>
      <Field label="Split on"><div className="flex flex-wrap gap-1.5">{[[",", "Comma"], [" ", "Space"], ["-", "Dash"], ["/", "Slash"], ["|", "Pipe"], ["custom", "Custom"]].map(([k, l]) => <button key={k} type="button" onClick={() => setD(k)} className={"rounded-md border px-2.5 py-1 text-[12px] " + (d === k ? "border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200" : "border-slate-300 dark:border-slate-600")}>{l}</button>)}</div></Field>
      {d === "custom" ? <div className="mt-2"><input id="split-custom" className={inputCls} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Delimiter" /></div> : null}
      <div className="mt-3 text-[12px] text-slate-500">Preview of first cell: {parts.length ? parts.map((p, i) => <span key={i} className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-800 dark:bg-slate-800 dark:text-slate-100">{p || "(blank)"}</span>) : "—"}</div>
      <div className="mt-2 text-[12px] text-amber-700 dark:text-amber-400">Parts are written into the columns to the right and overwrite what is there.</div>
    </Modal>
  );
}
function WhatsAppModal({ text, onClose, onCopy }) {
  const html = text.split("\n").map((l) => l.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch])).replace(/\*(.+?)\*/g, "<b>$1</b>").replace(/_(.+?)_/g, "<i>$1</i>")).join("<br/>");
  return (
    <Modal title="WhatsApp management summary" icon={MessageCircle} onClose={onClose} footer={<><Btn onClick={onClose}>Close</Btn><Btn primary onClick={onCopy}><Copy size={14} /> Copy for WhatsApp</Btn></>}>
      {!text ? <p className="text-[13px] text-slate-500">No revenue column found. The summary needs a sheet with a Revenue column (and ideally Occupancy, ARR and Property).</p> : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-[#e5ddd5] p-3 dark:bg-[#0b141a]"><div className="ml-auto max-w-[92%] rounded-lg rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-[13px] leading-snug text-slate-900 shadow-sm dark:bg-[#005c4b] dark:text-[#e9edef]" dangerouslySetInnerHTML={{ __html: html }} /></div>
          <textarea id="wa-text" readOnly value={text} className="h-full min-h-[220px] w-full rounded-md border border-slate-300 bg-slate-50 p-2 font-mono text-[11.5px] dark:border-slate-600 dark:bg-slate-800" onFocus={(e) => e.target.select()} />
        </div>)}
    </Modal>
  );
}
function ConfirmModal({ title, body, confirm, danger, onConfirm, onClose }) {
  return <Modal title={title} icon={AlertTriangle} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn danger={danger} primary={!danger} onClick={() => { onConfirm(); onClose(); }}>{confirm}</Btn></>}><p>{body}</p></Modal>;
}
function NameModal({ addr, current, onSave, onRemove, onClose, existing }) {
  const [n, setN] = useState(current || "");
  const valid = /^[A-Za-z_][A-Za-z0-9_]*$/.test(n) && !/^[A-Za-z]{1,3}\d+$/.test(n) && !FUNCS[n.toUpperCase()] && !/^(TRUE|FALSE)$/i.test(n);
  const taken = n && existing.some((x) => x.toLowerCase() === n.toLowerCase() && x !== current);
  return (
    <Modal title={"Named Variable · " + addr} icon={Tag} onClose={onClose} footer={<>{current ? <Btn onClick={() => { onRemove(); onClose(); }}>Remove name</Btn> : null}<Btn primary disabled={!valid || taken} onClick={() => { onSave(n); onClose(); }}>Save</Btn></>}>
      <Field label="Name" hint="Letters, digits and underscores. Use it in any formula, e.g. =J2*OTACommission"><input id="name-input" className={inputCls} value={n} onChange={(e) => setN(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && valid && !taken) { onSave(n); onClose(); } }} autoFocus /></Field>
      {n && !valid ? <div className="mt-2 text-[12px] text-rose-600">Not a valid name. It cannot look like a cell address or a function.</div> : null}
      {taken ? <div className="mt-2 text-[12px] text-rose-600">That name is already used.</div> : null}
    </Modal>
  );
}

/* ---------- boss / present mode ---------- */
function PresentCell({ v, s, raw }) {
  let fmt = s.fmt; if (!fmt && typeof raw === "string" && DATE_FN_RE.test(raw)) fmt = "date";
  if (isSpark(v)) return <Sparkline data={v.spark} kind={v.kind} w={96} h={18} />;
  if (s.type === "checkbox") return v === true ? <Check size={15} className="mx-auto text-emerald-600" /> : <span className="text-slate-300">–</span>;
  if (s.type === "status" && v) return <span className={"rounded-full px-2 py-[1px] text-[11px] font-semibold " + statusTone(v)}>{toStr(v)}</span>;
  if (s.type === "progress" && typeof v === "number") { const pc = Math.max(0, Math.min(1, Math.abs(v) > 1 ? v / 100 : v)); return <span className="flex items-center gap-1.5"><span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><span className="block h-full bg-amber-500" style={{ width: pc * 100 + "%" }} /></span><span className="text-[11px]">{(pc * 100).toFixed(0)}%</span></span>; }
  return formatValue(v, fmt, s.dec);
}
function PresentMode({ wb, engine, dark, customLogo, onExit, onExportHtml, startSheet }) {
  const [sid, setSid] = useState(startSheet);
  const ref = useRef(null);
  const sheet = wb.sheets.find((s) => s.id === sid) || wb.sheets[0];
  const comp = useMemo(() => engine.computeSheet(sheet.id), [engine, sheet.id]);
  const kpi = useMemo(() => extractKPIs({ ...wb, activeSheet: sheet.id }, engine), [wb, engine, sheet.id]);
  useEffect(() => { const k = (e) => { if (e.key === "Escape") onExit(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onExit]);
  let r2 = -1, c2 = -1; for (const [addr, v] of comp.values) { if (v === null || v === "") continue; const p = parseA1(addr); r2 = Math.max(r2, p.r); c2 = Math.max(c2, p.c); }
  const rows = []; for (let r = 0; r <= r2; r++) rows.push(r);
  const isHeadRow = (r) => { let n = 0, h = 0; for (let c = 0; c <= c2; c++) { const s = (sheet.cells[A(r, c)] || {}).s || {}; if (comp.values.get(A(r, c)) !== undefined && comp.values.get(A(r, c)) !== null) { n++; if (s.bg === "head") h++; } } return n > 0 && h / n > 0.5; };
  const today = longDate(new Date());
  const cards = kpi ? [
    ["Total " + kpi.revLabel, fmtLakh(kpi.total), formatValue(kpi.total, "inr")],
    kpi.avgOcc !== null ? [kpi.occLabel.replace(" (room-weighted)", ""), formatValue(kpi.avgOcc, "pct", 1), "room-weighted"] : null,
    kpi.avgArr !== null ? ["Avg ARR", formatValue(kpi.avgArr, "inr", 0), "per occupied room"] : null,
    kpi.revpar !== null ? ["RevPAR", formatValue(kpi.revpar, "inr", 0), "ARR × Occupancy"] : null,
    ["Top Property", kpi.top, fmtLakh(kpi.topValue)],
  ].filter(Boolean) : [];
  return (
    <div className="fixed inset-0 z-[95] overflow-auto bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100 hm-scroll" role="dialog" aria-label="Boss mode presentation">
      <div className="no-print sticky top-0 z-10 flex items-center gap-2 border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95" style={{ paddingLeft: "max(16px, env(safe-area-inset-left, 0px))", paddingRight: "max(16px, env(safe-area-inset-right, 0px))" }}>
        <Presentation size={16} className="text-amber-600" /><span className="text-[12.5px] font-semibold">Boss Mode</span>
        <div className="ml-3 flex gap-1 overflow-x-auto">{wb.sheets.map((s) => <button key={s.id} type="button" onClick={() => setSid(s.id)} className={"shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold " + (s.id === sheet.id ? "bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800")}>{s.name}</button>)}</div>
        <div className="ml-auto flex gap-2"><Btn onClick={() => onExportHtml(ref.current)}><Download size={14} /> Report (.html)</Btn><Btn primary onClick={onExit}><X size={14} /> Exit <kbd className="ml-1 text-[10px] opacity-70">Esc</kbd></Btn></div>
      </div>
      <div ref={ref} className="hm-report mx-auto max-w-6xl py-8" style={{ paddingLeft: "max(16px, env(safe-area-inset-left, 0px))", paddingRight: "max(16px, env(safe-area-inset-right, 0px))" }}>
        <header className="flex flex-wrap items-end gap-4 border-b-2 border-amber-500 pb-5">
          <div>{customLogo ? <img src={customLogo} alt="Hospitality Minds" className="h-12 max-w-[220px] object-contain" /> : <HMWordmarkLarge dark={dark} />}</div>
          <div className="ml-auto text-right">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-400">Executive Report</div>
            <h1 className="font-display text-[24px] font-extrabold leading-tight tracking-tight" style={{ textWrap: "balance" }}>{wb.title}</h1>
            <div className="text-[12.5px] text-slate-500 dark:text-slate-400">{sheet.name} · {today}</div>
          </div>
        </header>
        {cards.length ? <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">{cards.map(([l, v, sub], i) => <div key={i} className="min-w-0 rounded-lg border border-slate-200 p-3 dark:border-slate-800"><div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{l}</div><div className={"mt-1 font-display font-extrabold tabular-nums text-slate-900 dark:text-white " + (i === cards.length - 1 ? "text-[15px] leading-snug" : "text-[22px]")}>{v}</div><div className="text-[11.5px] text-slate-500">{sub}</div></div>)}</section> : null}
        {(sheet.charts || []).length ? <section className="mt-6 grid gap-4 md:grid-cols-2">{sheet.charts.map((ch) => { const data = chartData(sheet, comp.values, ch); return <div key={ch.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"><div className="mb-1 font-display text-[14px] font-bold">{ch.title}</div><ChartView data={data} chart={ch} dark={dark} height={240} /></div>; })}</section> : null}
        <section className="mt-6 overflow-x-auto hm-scroll">
          {r2 < 0 ? <p className="text-slate-500">This sheet is empty.</p> :
            <table className="w-full border-collapse text-[12.5px] tabular-nums">
              <tbody>{rows.map((r) => { const head = isHeadRow(r); let anyV = false; for (let c = 0; c <= c2; c++) { const v = comp.values.get(A(r, c)); if (v !== undefined && v !== null && v !== "") anyV = true; } if (!anyV) return <tr key={r}><td className="h-3" colSpan={c2 + 1} /></tr>;
                return <tr key={r} className={head ? "border-b-2 border-slate-300 dark:border-slate-700" : "border-b border-slate-100 dark:border-slate-800/70"}>{Array.from({ length: c2 + 1 }, (_, c) => { const cell = sheet.cells[A(r, c)]; const s = (cell && cell.s) || {}; const v = comp.values.get(A(r, c)) ?? null; const isNum = typeof v === "number" && !s.type; return <td key={c} className={"whitespace-nowrap px-2.5 py-1.5 " + (head ? "text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 " : "") + (s.b && !head ? "font-semibold " : "") + (s.bg === "total" ? "bg-amber-50 dark:bg-amber-900/20 " : "") + (s.size === "lg" ? "font-display text-[17px] font-bold " : "") + (isNum || s.al === "r" ? "text-right" : s.al === "c" || s.type === "checkbox" ? "text-center" : "text-left")}><PresentCell v={v} s={s} raw={cell && cell.v} /></td>; })}</tr>; })}</tbody>
            </table>}
        </section>
        <footer className="mt-8 flex items-center gap-3 border-t border-slate-200 pt-3 text-[11.5px] text-slate-500 dark:border-slate-800"><HMEmblem size={18} /> Hospitality Minds · Born for Hotels. Built for Their Growth.<span className="ml-auto">Prepared with HM Sheets · Confidential</span></footer>
      </div>
    </div>
  );
}
function HMWordmarkLarge({ dark }) {
  return (<div className="flex items-center gap-3"><HMEmblem size={46} /><div><div className={"font-display text-[22px] font-extrabold leading-none tracking-tight " + (dark ? "text-white" : "text-slate-900")}>Hospitality <span className="text-amber-600 dark:text-amber-400">Minds</span></div><div className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">Born for Hotels. Built for Their Growth.</div></div></div>);
}
