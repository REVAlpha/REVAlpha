/* =====================================================================
 * Section 6d: Excel-class features — tables & slicers, formats, name
 * manager, forecast sheet, solver, data tables, scenarios, transforms,
 * flash fill, python bridge, protected ranges, comments, macros
 * ===================================================================== */

/* ---------- tables ---------- */
const TABLE_NAME_RE = /^[A-Za-z_][A-Za-z0-9_.]*$/;
const tableGeom = (t) => { const g = parseRangeA1(t.range); return g ? { ...g, dr1: g.r1 + 1, dr2: g.r2 - (t.totals ? 1 : 0) } : null; };
const sliceKey = (v) => (v === null || v === undefined || v === "" ? "(blank)" : toStr(v));
const monthKey = (serial) => { const t = ymd(serial); return MONTHS[t.m] + " " + t.y; };
function tableColumns(sheet, values, t) { const g = tableGeom(t); if (!g) return []; const out = []; for (let c = g.c1; c <= g.c2; c++) out.push({ c, name: toStr(values.get(A(g.r1, c)) ?? "") || colName(c), date: ((sheet.cells[A(g.dr1, c)] || {}).s || {}).fmt === "date" }); return out; }
function tableRowKey(sheet, values, r, c) { const s = ((sheet.cells[A(r, c)] || {}).s || {}); const v = values.get(A(r, c)); if (s.fmt === "date" && typeof v === "number") return monthKey(v); return sliceKey(v); }
function computeTableHidden(sheet, values) {
  const hid = new Set(); const slice = sheet.slice || {};
  for (const t of sheet.tables || []) {
    const sel = slice[t.name]; if (!sel) continue; const g = tableGeom(t); if (!g) continue;
    const active = Object.entries(sel).filter(([, list]) => Array.isArray(list) && list.length);
    if (!active.length) continue;
    for (let r = g.dr1; r <= g.dr2; r++) if (!active.every(([c, list]) => list.includes(tableRowKey(sheet, values, r, +c)))) hid.add(r);
  }
  return hid;
}
function buildTableMap(sheet) {
  const m = new Map(); const slice = sheet.slice || {};
  for (const t of sheet.tables || []) {
    const g = tableGeom(t); if (!g) continue;
    for (let c = g.c1; c <= g.c2; c++) {
      const filtered = !!(slice[t.name] && slice[t.name][c] && slice[t.name][c].length);
      m.set(A(g.r1, c), { k: "th", t: t.name, filtered });
      for (let r = g.dr1; r <= g.dr2; r++) if (t.banded !== false && (r - g.dr1) % 2 === 1) m.set(A(r, c), { k: "band", t: t.name });
      if (t.totals) m.set(A(g.r2, c), { k: "tot", t: t.name });
    }
  }
  return m;
}
function CreateTableModal({ sheet, range, existing, onCreate, onClose }) {
  let n = 1; while (existing.includes("Table" + n)) n++;
  const [name, setName] = useState("Table" + n); const [rng, setRng] = useState(range); const [totals, setTotals] = useState(false); const [banded, setBanded] = useState(true);
  const g = parseRangeA1(rng); const okName = TABLE_NAME_RE.test(name) && !/^[A-Za-z]{1,3}\d+$/.test(name) && !existing.some((x) => x.toLowerCase() === name.toLowerCase());
  const overlap = g && (sheet.tables || []).some((t) => { const h = parseRangeA1(t.range); return h && !(g.r2 < h.r1 || g.r1 > h.r2 || g.c2 < h.c1 || g.c1 > h.c2); });
  return (
    <Modal title="Format as table" icon={Table2} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn primary disabled={!g || !okName || overlap || g.r2 <= g.r1} onClick={() => { onCreate({ name, range: rangeA1(g), totals, banded }); onClose(); }}><Check size={14} /> Create table</Btn></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Table name" hint="Use it in formulas: =SUM(Name[Column])"><input id="tbl-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Range (first row = headers)"><input id="tbl-range" className={inputCls} value={rng} onChange={(e) => setRng(e.target.value)} /></Field>
      </div>
      <div className="mt-3 flex gap-5 text-[12.5px]"><label className="inline-flex items-center gap-1.5"><input type="checkbox" id="tbl-totals" checked={totals} onChange={(e) => setTotals(e.target.checked)} /> Add a total row</label><label className="inline-flex items-center gap-1.5"><input type="checkbox" id="tbl-band" checked={banded} onChange={(e) => setBanded(e.target.checked)} /> Banded rows</label></div>
      {!okName && name ? <div className="mt-2 text-[12px] text-rose-600">Use letters, digits and underscores, start with a letter, and pick a name not already used.</div> : null}
      {overlap ? <div className="mt-2 text-[12px] text-rose-600">That range overlaps another table.</div> : null}
    </Modal>
  );
}
function SlicerBar({ sheet, values, onToggle, onClear, onRemoveSlicer }) {
  const items = [];
  for (const t of sheet.tables || []) {
    const g = tableGeom(t); if (!g) continue; const cols = tableColumns(sheet, values, t);
    for (const c of t.slicers || []) {
      const col = cols.find((x) => x.c === c); if (!col) continue;
      const seen = new Map(); for (let r = g.dr1; r <= g.dr2; r++) { const k = tableRowKey(sheet, values, r, c); const v = values.get(A(r, c)); if (!seen.has(k)) seen.set(k, typeof v === "number" && col.date ? v : k); }
      let keys = [...seen.keys()]; if (col.date) keys.sort((a, b) => seen.get(a) - seen.get(b)); else keys.sort(cmp);
      items.push({ t, c, col, keys, sel: ((sheet.slice || {})[t.name] || {})[c] || [] });
    }
  }
  if (!items.length) return null;
  return (
    <div className="hm-gutter flex items-start gap-3 overflow-x-auto border-b border-slate-200 bg-white py-1.5 dark:border-slate-800 dark:bg-slate-950 hm-scroll" aria-label="Slicers">
      {items.map(({ t, c, col, keys, sel }) => (
        <div key={t.name + c} className="shrink-0 rounded-lg border border-slate-200 px-2 py-1 dark:border-slate-700">
          <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">{col.date ? <CalendarDays size={11} /> : <Filter size={11} />}{col.name.replace(/\s*\(.*?\)/g, "")}<span className="font-normal normal-case text-slate-400">· {t.name}</span>
            {sel.length ? <button type="button" onClick={() => onClear(t.name, c)} className="ml-auto rounded px-1 text-[10.5px] normal-case text-amber-700 hover:bg-amber-50 dark:text-amber-400" aria-label="Clear slicer">Clear</button> : null}
            <button type="button" onClick={() => onRemoveSlicer(t.name, c)} className={(sel.length ? "" : "ml-auto ") + "text-slate-300 hover:text-rose-600"} aria-label="Remove slicer"><X size={11} /></button></div>
          <div className="flex max-w-[520px] flex-wrap gap-1">{keys.map((k) => { const on = sel.includes(k); return <button key={k} type="button" onClick={(e) => onToggle(t.name, c, k, e.ctrlKey || e.metaKey || e.shiftKey)} className={"rounded-md border px-2 py-0.5 text-[11.5px] " + (on ? "border-amber-500 bg-amber-100 font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200" : sel.length ? "border-slate-200 text-slate-400 dark:border-slate-700" : "border-slate-200 text-slate-700 hover:border-amber-400 dark:border-slate-700 dark:text-slate-200")}>{k}</button>; })}</div>
        </div>
      ))}
      <span className="shrink-0 self-center text-[11px] text-slate-400">Click to filter · Ctrl+click to pick several · only on your screen</span>
    </div>
  );
}
function TableFilterPopover({ x, y, sheet, values, table, c, onApply, onSort, onAddSlicer, onClose }) {
  const g = tableGeom(table); const keys = []; const seen = new Set();
  for (let r = g.dr1; r <= g.dr2; r++) { const k = tableRowKey(sheet, values, r, c); if (!seen.has(k)) { seen.add(k); keys.push(k); } }
  keys.sort(cmp);
  const cur = ((sheet.slice || {})[table.name] || {})[c] || [];
  const [picked, setPicked] = useState(() => new Set(cur.length ? cur : keys)); const [q, setQ] = useState("");
  const ref = useRef(null);
  useEffect(() => { const close = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); }; const key = (e) => { if (e.key === "Escape") onClose(); }; window.addEventListener("mousedown", close, true); window.addEventListener("keydown", key, true); return () => { window.removeEventListener("mousedown", close, true); window.removeEventListener("keydown", key, true); }; }, [onClose]);
  const shown = keys.filter((k) => k.toLowerCase().includes(q.toLowerCase()));
  return (
    <div ref={ref} className="fixed z-[90] w-64 rounded-lg border border-slate-200 bg-white p-2 text-[12.5px] shadow-xl dark:border-slate-700 dark:bg-slate-900" style={{ left: Math.min(x, window.innerWidth - 270), top: Math.min(y, window.innerHeight - 380) }} role="dialog" aria-label="Filter column">
      <button type="button" onClick={() => { onSort("asc"); onClose(); }} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-amber-50 dark:hover:bg-slate-800"><ArrowDownAZ size={14} /> Sort A → Z / small → big</button>
      <button type="button" onClick={() => { onSort("desc"); onClose(); }} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-amber-50 dark:hover:bg-slate-800"><ArrowUpAZ size={14} /> Sort Z → A / big → small</button>
      <button type="button" onClick={() => { onAddSlicer(); onClose(); }} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-amber-50 dark:hover:bg-slate-800"><Filter size={14} /> Add a slicer for this column</button>
      <div className="my-1 h-px bg-slate-200 dark:bg-slate-700" />
      <input aria-label="Search values" id="tf-search" className={inputCls + " !h-7"} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <label className="mt-1 flex items-center gap-2 px-1 py-1 font-semibold"><input type="checkbox" checked={picked.size === keys.length} onChange={(e) => setPicked(new Set(e.target.checked ? keys : []))} /> (Select all)</label>
      <div className="max-h-48 overflow-auto hm-scroll">{shown.map((k) => <label key={k} className="flex items-center gap-2 px-1 py-0.5"><input type="checkbox" checked={picked.has(k)} onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(k); else n.delete(k); setPicked(n); }} /> <span className="truncate">{k}</span></label>)}</div>
      <div className="mt-2 flex justify-end gap-2"><Btn onClick={onClose}>Cancel</Btn><Btn primary disabled={!picked.size} onClick={() => { onApply(picked.size === keys.length ? [] : [...picked]); onClose(); }}>OK</Btn></div>
    </div>
  );
}

/* ---------- custom number formats ---------- */
const NF_PRESETS = [
  ['"₹"#,##,##0', "₹ Indian, no decimals"], ['"₹"#,##,##0.00', "₹ Indian, 2 decimals"], ['"₹"#,##,##0;[Red]-"₹"#,##,##0', "₹ with red negatives"], ['#,##0.00;[Red](#,##0.00)', "Accounting style (brackets)"],
  ["0.0%", "Percent, 1 decimal"], ['0.0%;[Red]-0.0%', "Percent, red negatives"], ["dd-mmm-yyyy", "Date 29-Nov-2026"], ["ddd dd-mmm", "Day and date (Sun 29-Nov)"], ["mmm-yy", "Month (Nov-26)"],
  ['[Green]▲ 0.0%;[Red]▼ 0.0%;0.0%', "Change arrows ▲ ▼"], ['0" rooms"', "Number with unit"], ['"₹"#,##0,"K"', "Thousands (₹12K)"],
];
function NumberFormatModal({ sample, current, onApply, onClose }) {
  const [code, setCode] = useState(current || NF_PRESETS[0][0]);
  const pv = (v) => { const r = formatCustom(v, code); return <span className={r.color && TEXT_COLORS[r.color] ? TEXT_COLORS[r.color] : ""}>{r.t}</span>; };
  const s0 = typeof sample === "number" ? sample : 1234567.5;
  return (
    <Modal title="Custom number format" icon={Hash} onClose={onClose} width="max-w-xl" footer={<><Btn onClick={() => { onApply(null); onClose(); }}>Clear custom format</Btn><Btn primary onClick={() => { onApply(code); onClose(); }}>Apply</Btn></>}>
      <Field label="Format code" hint='Sections: positive;negative;zero;text. Use "text" in quotes, [Red]/[Green]/[Blue] for colour, #,##,##0 for Indian grouping, 0.0% for percent, dd-mmm-yyyy for dates.'><input id="nf-code" className={inputCls + " font-mono"} value={code} onChange={(e) => setCode(e.target.value)} autoFocus /></Field>
      <div className="mt-3 grid grid-cols-3 gap-2 rounded-md bg-slate-50 p-2.5 text-[13px] tabular-nums dark:bg-slate-800/60"><div><div className="text-[11px] text-slate-400">This cell</div>{pv(s0)}</div><div><div className="text-[11px] text-slate-400">Negative</div>{pv(-Math.abs(s0 || 1234))}</div><div><div className="text-[11px] text-slate-400">Zero</div>{pv(0)}</div></div>
      <div className="mt-3 grid grid-cols-2 gap-1.5">{NF_PRESETS.map(([c, l]) => <button key={c} type="button" onClick={() => setCode(c)} className={"rounded-md border px-2 py-1.5 text-left text-[12px] " + (code === c ? "border-amber-500 bg-amber-50 dark:bg-amber-500/10" : "border-slate-200 hover:border-amber-400 dark:border-slate-700")}><div className="font-medium">{l}</div><div className="font-mono text-[11px] text-slate-400">{c}</div></button>)}</div>
    </Modal>
  );
}
const BORDER_PRESETS = [["all", "All borders"], ["outer", "Outside borders"], ["thickouter", "Thick outside"], ["bottom", "Bottom border"], ["thickbottom", "Thick bottom"], ["top", "Top border"], ["topbottom", "Top and bottom"], ["none", "No borders"]];

/* ---------- name manager (named ranges, formulas, LAMBDA functions) ---------- */
function NameManagerModal({ wb, sid, engine, onSave, onDelete, onClose }) {
  const [name, setName] = useState(""); const [def, setDef] = useState("=LAMBDA(arr, occ, arr * occ)"); const [desc, setDesc] = useState("");
  const list = Object.entries(wb.names || {}).sort((a, b) => a[0].localeCompare(b[0]));
  const shName = (id) => (wb.sheets.find((s) => s.id === id) || {}).name || "?";
  const valid = /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) && !/^[A-Za-z]{1,3}\d+$/.test(name) && !/^(TRUE|FALSE)$/i.test(name) && !FUNCS[name.toUpperCase()];
  let preview = null; try { if (def.trim()) { const v = engine.evalFormulaText(def.trim().startsWith("=") ? def.trim() : "=" + def.trim(), sid); preview = isLambda(v) ? (v.lambda ? "Function of (" + v.params.join(", ") + ")" : "Function " + v.fnref) : showVal(v); } } catch (e) { preview = "—"; }
  return (
    <Modal title="Name Manager" icon={Tag} width="max-w-2xl" onClose={onClose}>
      <p className="mb-3 text-[12.5px] text-slate-500">Names work in every formula. A name can point at a cell or range, hold a formula, or define your own function with LAMBDA, e.g. <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">REVPAR = LAMBDA(arr, occ, arr*occ)</code> then <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">=REVPAR(F2, E2)</code>.</p>
      <div className="max-h-56 overflow-auto rounded-md border border-slate-200 dark:border-slate-700 hm-scroll">
        <table className="w-full text-[12.5px]"><thead><tr className="bg-slate-50 text-left text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-800"><th className="px-2 py-1.5">Name</th><th className="px-2 py-1.5">Refers to</th><th className="px-2 py-1.5">Value</th><th /></tr></thead>
          <tbody>{list.map(([n, d]) => { let v; try { v = d.formula ? engine.evalFormulaText(d.formula, sid) : engine.evalFormulaText("=" + n, sid); } catch (e) { v = null; } return (
            <tr key={n} className="border-t border-slate-100 dark:border-slate-800"><td className="px-2 py-1 font-mono font-semibold text-amber-700 dark:text-amber-400">{n}</td><td className="max-w-[260px] truncate px-2 py-1 font-mono text-[11.5px]" title={d.formula || ""}>{d.formula ? d.formula : quoteSheet(shName(d.sheet)) + "!" + d.ref}</td><td className="px-2 py-1 text-slate-500">{isLambda(v) ? "function" : showVal(v)}</td>
              <td className="px-1 text-right"><button type="button" onClick={() => { setName(n); setDef(d.formula || "=" + quoteSheet(shName(d.sheet)) + "!" + d.ref); setDesc(d.desc || ""); }} className="rounded p-1 text-slate-400 hover:text-slate-700" aria-label={"Edit " + n}><Pencil size={13} /></button><button type="button" onClick={() => onDelete(n)} className="rounded p-1 text-slate-400 hover:text-rose-600" aria-label={"Delete " + n}><Trash2 size={13} /></button></td></tr>); })}</tbody></table>
      </div>
      <div className="mt-4 grid grid-cols-[180px_minmax(0,1fr)] gap-3">
        <Field label="Name"><input id="nm-name" className={inputCls + " font-mono"} value={name} onChange={(e) => setName(e.target.value)} placeholder="NETREV" /></Field>
        <Field label="Refers to" hint={preview ? "Result: " + preview : "A cell (='Management Summary'!B4), a formula, or =LAMBDA(…)"}><input id="nm-def" className={inputCls + " font-mono"} value={def} onChange={(e) => setDef(e.target.value)} /></Field>
      </div>
      <div className="mt-2"><Field label="Description (optional)"><input id="nm-desc" className={inputCls} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Net revenue after OTA commission" /></Field></div>
      <div className="mt-3 flex justify-end gap-2"><Btn primary disabled={!valid || !def.trim()} onClick={() => { onSave(name, def.trim().startsWith("=") ? def.trim() : "=" + def.trim(), desc); setName(""); }}><Check size={14} /> Save name</Btn></div>
      {name && !valid ? <div className="mt-1 text-right text-[12px] text-rose-600">Names start with a letter, can't look like a cell (A1) and can't reuse a built-in function name.</div> : null}
    </Modal>
  );
}

/* ---------- forecast sheet ---------- */
function ForecastModal({ sheet, values, defaults, onCreate, onClose }) {
  const [tl, setTl] = useState(defaults.timeline || ""); const [vr, setVr] = useState(defaults.values || ""); const [periods, setPeriods] = useState("30"); const [season, setSeason] = useState("auto"); const [conf, setConf] = useState("0.95");
  const gT = parseRangeA1(tl), gV = parseRangeA1(vr);
  const ok = gT && gV && (gT.r2 - gT.r1) === (gV.r2 - gV.r1) && gT.r2 - gT.r1 >= 4 && +periods > 0 && +periods <= 730;
  return (
    <Modal title="Forecast Sheet" icon={LineIcon} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn primary disabled={!ok} onClick={() => { onCreate({ tl: rangeA1(gT), vr: rangeA1(gV), periods: +periods, season: season === "auto" ? 1 : season === "none" ? 0 : +season, conf: +conf }); onClose(); }}><Plus size={14} /> Create forecast sheet</Btn></>}>
      <p className="mb-3 text-[12.5px] text-slate-500">Exponential smoothing (FORECAST.ETS) with automatic seasonality, like Excel's Forecast Sheet. Dates should be evenly spaced (daily, weekly or monthly).</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Timeline (dates)"><input id="fc-tl" className={inputCls} value={tl} onChange={(e) => setTl(e.target.value)} placeholder="A2:A120" /></Field>
        <Field label="Values"><input id="fc-vr" className={inputCls} value={vr} onChange={(e) => setVr(e.target.value)} placeholder="B2:B120" /></Field>
        <Field label="Periods to forecast"><input id="fc-n" className={inputCls} value={periods} onChange={(e) => setPeriods(e.target.value)} /></Field>
        <Field label="Seasonality"><select id="fc-season" className={selectCls} value={season} onChange={(e) => setSeason(e.target.value)}><option value="auto">Detect automatically</option><option value="none">None</option><option value="7">Weekly (7)</option><option value="12">Monthly over a year (12)</option><option value="52">Weekly over a year (52)</option></select></Field>
        <Field label="Confidence interval"><select id="fc-conf" className={selectCls} value={conf} onChange={(e) => setConf(e.target.value)}><option value="0.8">80%</option><option value="0.9">90%</option><option value="0.95">95%</option><option value="0.99">99%</option></select></Field>
      </div>
      {gT && gV && (gT.r2 - gT.r1) !== (gV.r2 - gV.r1) ? <div className="mt-2 text-[12px] text-rose-600">Timeline and values need the same number of rows.</div> : null}
    </Modal>
  );
}

/* ---------- solver ---------- */
function runSolver(wb, spec) {
  // spec: { sid, obj:{sid,r,c}, goal:"max"|"min"|"value", target, vars:[{sid,r,c,x0}], cons:[{sid,r,c,op,rhs:number|{sid,r,c}}], nonneg }
  const keys = spec.vars.map((v) => keyOf(v.sid, v.r, v.c));
  const lo = spec.vars.map(() => (spec.nonneg ? 0 : -Infinity)); const hi = spec.vars.map(() => Infinity);
  spec.cons.forEach((c) => { const i = spec.vars.findIndex((v) => v.sid === c.sid && v.r === c.r && v.c === c.c); if (i >= 0 && typeof c.rhs === "number") { if (c.op === "<=") hi[i] = Math.min(hi[i], c.rhs); if (c.op === ">=") lo[i] = Math.max(lo[i], c.rhs); if (c.op === "=") { lo[i] = c.rhs; hi[i] = c.rhs; } } });
  const clamp = (x) => x.map((v, i) => Math.min(hi[i], Math.max(lo[i], v)));
  let evals = 0;
  const evalAt = (x) => {
    evals++; const ov = new Map(keys.map((k, i) => [k, String(x[i])])); const eng = createEngine(wb, ov);
    const num = (ref) => { const v = eng.sheetValue(ref.sid, ref.r, ref.c); return typeof v === "number" ? v : NaN; };
    const o = num(spec.obj); let viol = 0; const detail = [];
    for (const c of spec.cons) { const lhs = num(c); const rhs = typeof c.rhs === "number" ? c.rhs : num(c.rhs); const d = c.op === "<=" ? Math.max(0, lhs - rhs) : c.op === ">=" ? Math.max(0, rhs - lhs) : Math.abs(lhs - rhs); viol += d * d; detail.push({ lhs, rhs, ok: d <= 1e-6 * Math.max(1, Math.abs(rhs)) }); }
    return { o, viol, detail };
  };
  const x0 = clamp(spec.vars.map((v) => v.x0)); const base = evalAt(x0);
  if (!Number.isFinite(base.o)) return { ok: false, message: "The objective cell doesn't return a number." };
  const scale = Math.max(1, Math.abs(base.o)); const P = 1e4 * scale;
  const score = (x) => { const r = evalAt(clamp(x)); if (!Number.isFinite(r.o)) return 1e300; const main = spec.goal === "max" ? -r.o : spec.goal === "min" ? r.o : (r.o - spec.target) ** 2 / scale; return main + P * r.viol / Math.max(1e-9, scale * 1e-4 + 1); };
  const n = x0.length; let best = { x: x0, f: score(x0) };
  for (let restart = 0; restart < 3 && evals < 2500; restart++) {
    const start = restart === 0 ? x0 : best.x.map((v, i) => v + (Number.isFinite(hi[i]) && Number.isFinite(lo[i]) ? (Math.random() - 0.5) * (hi[i] - lo[i]) * 0.3 : (Math.random() - 0.5) * Math.max(1, Math.abs(v)) * 0.4));
    let simplex = [start.slice()]; for (let i = 0; i < n; i++) { const p = start.slice(); const span = Number.isFinite(hi[i]) && Number.isFinite(lo[i]) ? (hi[i] - lo[i]) * 0.1 : Math.max(Math.abs(p[i]) * 0.1, 0.05); p[i] += span || 0.05; simplex.push(p); }
    let fs = simplex.map(score);
    for (let it = 0; it < 400 && evals < 2500; it++) {
      const idx = fs.map((f, i) => i).sort((a, b) => fs[a] - fs[b]); simplex = idx.map((i) => simplex[i]); fs = idx.map((i) => fs[i]);
      if (Math.abs(fs[n] - fs[0]) <= 1e-10 * (Math.abs(fs[0]) + 1e-12) && it > 20) break;
      const cen = Array(n).fill(0); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cen[j] += simplex[i][j] / n;
      const xr = cen.map((c, j) => c + (c - simplex[n][j])); const fr = score(xr);
      if (fr < fs[0]) { const xe = cen.map((c, j) => c + 2 * (c - simplex[n][j])); const fe = score(xe); if (fe < fr) { simplex[n] = xe; fs[n] = fe; } else { simplex[n] = xr; fs[n] = fr; } }
      else if (fr < fs[n - 1]) { simplex[n] = xr; fs[n] = fr; }
      else { const xc = cen.map((c, j) => c + 0.5 * (simplex[n][j] - c)); const fc2 = score(xc); if (fc2 < fs[n]) { simplex[n] = xc; fs[n] = fc2; } else { for (let i = 1; i <= n; i++) { simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j])); fs[i] = score(simplex[i]); } } }
    }
    const bi = fs.indexOf(Math.min(...fs)); if (fs[bi] < best.f) best = { x: simplex[bi], f: fs[bi] };
  }
  const xb = clamp(best.x); const res = evalAt(xb);
  return { ok: true, x: xb, obj: res.o, before: base.o, feasible: res.detail.every((d) => d.ok), detail: res.detail, evals };
}
function SolverModal({ wb, sid, defaults, onApply, onSaveScenario, onClose }) {
  const [obj, setObj] = useState(defaults.obj || ""); const [goal, setGoal] = useState("max"); const [target, setTarget] = useState(""); const [vars, setVars] = useState(defaults.vars || "");
  const [cons, setCons] = useState(defaults.cons || [{ ref: "", op: "<=", rhs: "" }]); const [nonneg, setNonneg] = useState(true); const [res, setRes] = useState(null); const [busy, setBusy] = useState(false);
  const expandRefs = (txt) => { const out = []; for (const part of String(txt).split(",").map((x) => x.trim()).filter(Boolean)) { const t = parseTargetRef(wb, part.split(":")[0], sid); const g2 = parseRangeA1(part.replace(/^.*!/, "")); if (!t) return null; if (g2 && part.includes(":")) { for (let r = g2.r1; r <= g2.r2; r++) for (let c = g2.c1; c <= g2.c2; c++) out.push({ sid: t.sid, r, c }); } else { const p = parseA1(t.addr); out.push({ sid: t.sid, r: p.r, c: p.c }); } } return out; };
  const solve = () => {
    const o = parseTargetRef(wb, obj, sid); const vs = expandRefs(vars);
    if (!o) return setRes({ ok: false, message: "Objective must be a cell with a formula." }); if (!vs || !vs.length) return setRes({ ok: false, message: "Add the variable cells to change, e.g. B4:B6." });
    for (const v of vs) { const shx = wb.sheets.find((s) => s.id === v.sid); const cl = shx.cells[A(v.r, v.c)]; if (cl && isFormula(cl.v)) return setRes({ ok: false, message: A(v.r, v.c) + " holds a formula. Variable cells must hold typed numbers." }); }
    const cl = []; for (const c of cons) { if (!c.ref.trim()) continue; const refs = expandRefs(c.ref); if (!refs) return setRes({ ok: false, message: "Bad constraint cell " + c.ref }); const rhsN = parseLiteral(String(c.rhs).replace(/₹/g, "")); const rhsRef = typeof rhsN === "number" ? null : parseTargetRef(wb, c.rhs, sid); if (typeof rhsN !== "number" && !rhsRef) return setRes({ ok: false, message: "Constraint limit must be a number or a cell: " + c.rhs }); for (const r of refs) cl.push({ ...r, op: c.op, rhs: typeof rhsN === "number" ? rhsN : (() => { const p = parseA1(rhsRef.addr); return { sid: rhsRef.sid, r: p.r, c: p.c }; })() }); }
    const op = parseA1(o.addr); const tg = parseLiteral(String(target).replace(/₹/g, ""));
    if (goal === "value" && typeof tg !== "number") return setRes({ ok: false, message: "Enter the target value." });
    setBusy(true); setRes(null);
    setTimeout(() => { const spec = { sid, obj: { sid: o.sid, r: op.r, c: op.c }, goal, target: tg, vars: vs.map((v) => { const shx = wb.sheets.find((s) => s.id === v.sid); const lit = parseLiteral((shx.cells[A(v.r, v.c)] || {}).v); return { ...v, x0: typeof lit === "number" ? lit : 0 }; }), cons: cl, nonneg }; const r = runSolver(wb, spec); setRes({ ...r, spec }); setBusy(false); }, 30);
  };
  const shN = (id) => (wb.sheets.find((s) => s.id === id) || {}).name;
  return (
    <Modal title="Solver" icon={Target} width="max-w-2xl" onClose={onClose} footer={<><Btn onClick={onClose}>Close</Btn><Btn onClick={solve} disabled={busy}><Calculator size={14} /> {busy ? "Solving…" : "Solve"}</Btn>{res && res.ok ? <Btn onClick={() => onSaveScenario(res)}><Save size={14} /> Save as scenario</Btn> : null}<Btn primary disabled={!res || !res.ok} onClick={() => { onApply(res); onClose(); }}><Check size={14} /> Keep solution</Btn></>}>
      <p className="mb-3 text-[12.5px] text-slate-500">Changes several input cells at once to maximise, minimise or hit a target, while respecting your constraints. Uses a Nelder–Mead search with penalties (like Solver's non-linear method).</p>
      <div className="grid grid-cols-[minmax(0,1fr)_150px_minmax(0,1fr)] gap-3">
        <Field label="Objective cell"><input id="sv-obj" className={inputCls} value={obj} onChange={(e) => setObj(e.target.value)} placeholder="B16" /></Field>
        <Field label="Goal"><select id="sv-goal" className={selectCls} value={goal} onChange={(e) => setGoal(e.target.value)}><option value="max">Maximise</option><option value="min">Minimise</option><option value="value">Reach value</option></select></Field>
        {goal === "value" ? <Field label="Target"><input id="sv-target" className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)} /></Field> : <div />}
      </div>
      <div className="mt-3"><Field label="By changing cells" hint="Comma-separated cells or ranges, or Named Variables. Each must hold a typed number."><input id="sv-vars" className={inputCls} value={vars} onChange={(e) => setVars(e.target.value)} placeholder="B5, 'Portfolio Tracker'!F2:F11" /></Field></div>
      <div className="mt-3"><div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Constraints</div>
        {cons.map((c, i) => (<div key={i} className="mb-1.5 flex gap-2"><input aria-label="Constraint cell" className={inputCls} value={c.ref} onChange={(e) => setCons(cons.map((x, j) => (j === i ? { ...x, ref: e.target.value } : x)))} placeholder="B5" /><select aria-label="Constraint operator" className={selectCls + " !w-20"} value={c.op} onChange={(e) => setCons(cons.map((x, j) => (j === i ? { ...x, op: e.target.value } : x)))}><option>{"<="}</option><option>{">="}</option><option>=</option></select><input aria-label="Constraint limit" className={inputCls} value={c.rhs} onChange={(e) => setCons(cons.map((x, j) => (j === i ? { ...x, rhs: e.target.value } : x)))} placeholder="0.9 or C5" /><button type="button" onClick={() => setCons(cons.filter((_, j) => j !== i))} className="px-1 text-slate-400 hover:text-rose-600" aria-label="Remove constraint"><X size={14} /></button></div>))}
        <div className="flex items-center gap-4"><button type="button" onClick={() => setCons([...cons, { ref: "", op: "<=", rhs: "" }])} className="text-[12px] font-semibold text-amber-700 hover:underline dark:text-amber-400">+ Add constraint</button><label className="inline-flex items-center gap-1.5 text-[12.5px]"><input type="checkbox" checked={nonneg} onChange={(e) => setNonneg(e.target.checked)} /> Variables can't go below zero</label></div>
      </div>
      {res ? (res.ok ? (
        <div className={"mt-4 rounded-lg border p-3 " + (res.feasible ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20" : "border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20")}>
          <div className="text-[12.5px] font-semibold">{res.feasible ? "Solution found" : "Best found, but some constraints are not met"} · {res.evals} evaluations</div>
          <div className="mt-1 text-[13px]">Objective: {formatValue(res.before)} → <b className="font-display text-[16px] tabular-nums">{formatValue(+res.obj.toPrecision(10))}</b></div>
          <div className="mt-1 grid grid-cols-2 gap-x-4 text-[12px] tabular-nums sm:grid-cols-3">{res.spec.vars.map((v, i) => <div key={i}><span className="font-mono text-slate-500">{v.sid === sid ? "" : shN(v.sid) + "!"}{A(v.r, v.c)}</span> {formatValue(+v.x0.toPrecision(8))} → <b>{formatValue(+res.x[i].toPrecision(8))}</b></div>)}</div>
        </div>) : <div className="mt-4 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-[12.5px] text-rose-800 dark:bg-rose-900/30 dark:text-rose-300"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{res.message}</div>) : null}
    </Modal>
  );
}

/* ---------- data table ---------- */
function DataTableModal({ defaults, onInsert, onClose }) {
  const [res, setRes] = useState(defaults.result || ""); const [in1, setIn1] = useState(defaults.input || ""); const [v1, setV1] = useState("0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9"); const [in2, setIn2] = useState(""); const [v2, setV2] = useState("");
  const arr = (txt, col) => { const items = txt.split(",").map((x) => x.trim()).filter(Boolean).map((x) => { const n = parseLiteral(x.replace(/₹/g, "")); return typeof n === "number" ? String(n) : '"' + x.replace(/"/g, '""') + '"'; }); return "{" + items.join(col ? ";" : ",") + "}"; };
  const formula = res && in1 && v1 ? `=DATATABLE(${res},${in1},${arr(v1, true)}${in2 && v2 ? "," + in2 + "," + arr(v2, false) : ""})` : "";
  return (
    <Modal title="What-If Data Table" icon={Table2} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn primary disabled={!formula} onClick={() => { onInsert(formula); onClose(); }}><ArrowDownToLine size={14} /> Insert at selected cell</Btn></>}>
      <p className="mb-3 text-[12.5px] text-slate-500">Shows the result formula for every value of one input, or every combination of two. It's a live formula (DATATABLE) that spills, so it updates when the model changes.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Result cell (formula)"><input id="dt-res" className={inputCls} value={res} onChange={(e) => setRes(e.target.value)} placeholder="B16" /></Field>
        <div />
        <Field label="Input cell 1 (down the rows)"><input id="dt-in1" className={inputCls} value={in1} onChange={(e) => setIn1(e.target.value)} placeholder="B5" /></Field>
        <Field label="Values for input 1"><input id="dt-v1" className={inputCls} value={v1} onChange={(e) => setV1(e.target.value)} /></Field>
        <Field label="Input cell 2 (across, optional)"><input id="dt-in2" className={inputCls} value={in2} onChange={(e) => setIn2(e.target.value)} placeholder="B4" /></Field>
        <Field label="Values for input 2"><input id="dt-v2" className={inputCls} value={v2} onChange={(e) => setV2(e.target.value)} placeholder="0.15, 0.18, 0.2" /></Field>
      </div>
      {formula ? <code className="mt-3 block break-all rounded bg-slate-50 px-2 py-1.5 font-mono text-[11.5px] text-sky-800 dark:bg-slate-800 dark:text-sky-300">{formula}</code> : null}
    </Modal>
  );
}

/* ---------- scenario manager ---------- */
function ScenarioModal({ wb, sid, engine, onSave, onApply, onDelete, onSummary, onClose }) {
  const [name, setName] = useState(""); const [cells, setCells] = useState("B4, B5, B6"); const [results, setResults] = useState("B10, B11, B13, B16");
  const list = wb.scenarios || [];
  const capture = () => { const out = []; for (const part of cells.split(",").map((x) => x.trim()).filter(Boolean)) { const t = parseTargetRef(wb, part, sid); if (!t) return null; const shx = wb.sheets.find((s) => s.id === t.sid); out.push({ sid: t.sid, addr: t.addr, v: String((shx.cells[t.addr] || {}).v ?? "") }); } return out; };
  const cap = capture();
  return (
    <Modal title="Scenario Manager" icon={Layers} width="max-w-2xl" onClose={onClose}>
      <p className="mb-3 text-[12.5px] text-slate-500">Save sets of input values (Base, Peak season, Monsoon) and switch between them, or compare them side by side in a summary sheet.</p>
      {list.length ? <div className="mb-4 space-y-1.5">{list.map((sc) => (
        <div key={sc.id} className="flex items-center gap-2 rounded-md border border-slate-200 px-2.5 py-1.5 text-[12.5px] dark:border-slate-700"><span className="font-semibold">{sc.name}</span><span className="text-slate-400">{sc.cells.map((c) => c.addr + "=" + c.v).join(", ")}</span>
          <span className="ml-auto flex gap-1"><Btn onClick={() => onApply(sc)}>Show</Btn><button type="button" onClick={() => onDelete(sc.id)} className="rounded p-1.5 text-slate-400 hover:text-rose-600" aria-label={"Delete " + sc.name}><Trash2 size={13} /></button></span></div>))}</div> : <p className="mb-4 text-[12.5px] text-slate-500">No scenarios yet.</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Scenario name"><input id="sc-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Peak season" /></Field>
        <Field label="Changing cells" hint="Their current values are saved."><input id="sc-cells" className={inputCls} value={cells} onChange={(e) => setCells(e.target.value)} /></Field>
      </div>
      <div className="mt-2 flex justify-end"><Btn primary disabled={!name.trim() || !cap || !cap.length} onClick={() => { onSave({ id: uid(), name: name.trim(), cells: cap }); setName(""); }}><Save size={14} /> Save current values as scenario</Btn></div>
      {list.length ? <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-700"><Field label="Result cells for the summary"><input id="sc-results" className={inputCls} value={results} onChange={(e) => setResults(e.target.value)} /></Field><div className="mt-2 flex justify-end"><Btn onClick={() => onSummary(results)}><FilePlus2 size={14} /> Create scenario summary sheet</Btn></div></div> : null}
    </Modal>
  );
}

/* ---------- transform steps (Power Query style) ---------- */
const TX_STEPS = [["removeCols", "Remove columns"], ["keepCols", "Keep only columns"], ["rename", "Rename column"], ["filter", "Filter rows"], ["type", "Change type"], ["trim", "Trim text"], ["replace", "Replace values"], ["split", "Split column"], ["unpivot", "Unpivot other columns"], ["groupBy", "Group by"], ["merge", "Merge with another table"], ["sort", "Sort"], ["dedupe", "Remove duplicates"], ["addCol", "Add custom column"]];
function txSource(wb, engine, src) {
  const sh = wb.sheets.find((s) => s.id === src.sid); if (!sh) return { head: [], rows: [], error: "Source sheet not found" };
  let g; if (src.table) { const t = (sh.tables || []).find((x) => x.name === src.table); g = t && parseRangeA1(t.range); } else g = parseRangeA1(src.range);
  if (!g) return { head: [], rows: [], error: "Source range not found" };
  const vals = []; for (let r = g.r1; r <= g.r2; r++) { const row = []; for (let c = g.c1; c <= g.c2; c++) { const v = engine.sheetValue(sh.id, r, c); row.push(isSpark(v) || isErr(v) ? (isErr(v) ? v.err : null) : v); } vals.push(row); }
  const head = vals[0].map((h, i) => toStr(h) || "Column" + (i + 1)); return { head, rows: vals.slice(1).filter((r) => r.some((v) => v !== null && v !== "")) };
}
function runTransform(wb, engine, q) {
  let { head, rows, error } = txSource(wb, engine, q.source); if (error) return { head: [], rows: [], error, failedAt: -1 };
  const ci = (n) => { const i = head.findIndex((h) => h.toLowerCase() === String(n).toLowerCase()); if (i < 0) throw new Error("No column \"" + n + "\""); return i; };
  for (let k = 0; k < q.steps.length; k++) {
    const st = q.steps[k];
    try {
      switch (st.type) {
        case "removeCols": { const drop = new Set(st.cols.map(ci)); head = head.filter((_, i) => !drop.has(i)); rows = rows.map((r) => r.filter((_, i) => !drop.has(i))); break; }
        case "keepCols": { const keep = st.cols.map(ci); head = keep.map((i) => head[i]); rows = rows.map((r) => keep.map((i) => r[i])); break; }
        case "rename": { head = head.map((h, i) => (i === ci(st.col) ? st.to : h)); break; }
        case "filter": { const i = ci(st.col); const f = makeCriterion((st.op === "=" ? "" : st.op === "contains" ? "=" : st.op) + (st.op === "contains" ? "*" + st.value + "*" : st.value)); rows = rows.filter((r) => f(r[i])); break; }
        case "type": { const i = ci(st.col); rows = rows.map((r) => { const o = [...r]; const v = o[i]; o[i] = st.to === "number" ? (typeof v === "number" ? v : typeof parseLiteral(toStr(v)) === "number" ? parseLiteral(toStr(v)) : null) : st.to === "date" ? (() => { const d = toDate(v); return isErr(d) ? null : d; })() : toStr(v); return o; }); break; }
        case "trim": { rows = rows.map((r) => r.map((v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : v))); break; }
        case "replace": { const i = ci(st.col); rows = rows.map((r) => { const o = [...r]; if (toStr(o[i]) === st.find) o[i] = parseLiteral(st.with) ?? st.with; else if (typeof o[i] === "string" && st.find && o[i].includes(st.find)) o[i] = o[i].split(st.find).join(st.with); return o; }); break; }
        case "split": { const i = ci(st.col); const parts = rows.map((r) => toStr(r[i]).split(st.delim || ",").map((x) => x.trim())); const n = Math.max(1, ...parts.map((p) => p.length)); const names = Array.from({ length: n }, (_, j) => head[i] + "." + (j + 1)); head = [...head.slice(0, i), ...names, ...head.slice(i + 1)]; rows = rows.map((r, k2) => [...r.slice(0, i), ...Array.from({ length: n }, (_, j) => (parts[k2][j] !== undefined ? parseLiteral(parts[k2][j]) ?? "" : null)), ...r.slice(i + 1)]); break; }
        case "unpivot": { const keep = st.cols.map(ci); const others = head.map((_, i) => i).filter((i) => !keep.includes(i)); const out = []; for (const r of rows) for (const o of others) out.push([...keep.map((i) => r[i]), head[o], r[o]]); head = [...keep.map((i) => head[i]), st.attr || "Attribute", st.val || "Value"]; rows = out; break; }
        case "groupBy": { const keys = st.keys.map(ci); const vi = ci(st.col); const groups = new Map(); for (const r of rows) { const k2 = keys.map((i) => toStr(r[i])).join("\u0001"); if (!groups.has(k2)) groups.set(k2, { k: keys.map((i) => r[i]), v: [] }); groups.get(k2).v.push(r[vi]); } const agg = (l) => { const n2 = l.filter((x) => typeof x === "number"); return st.fn === "count" ? l.length : !n2.length ? null : st.fn === "avg" ? n2.reduce((a, b) => a + b, 0) / n2.length : st.fn === "min" ? Math.min(...n2) : st.fn === "max" ? Math.max(...n2) : n2.reduce((a, b) => a + b, 0); }; head = [...keys.map((i) => head[i]), st.as || st.fn + " of " + head[vi]]; rows = [...groups.values()].map((g2) => [...g2.k, agg(g2.v)]); break; }
        case "merge": { const other = runTransform(wb, engine, { source: st.with, steps: [] }); if (other.error) throw new Error(other.error); const li = ci(st.left); const ri = other.head.findIndex((h) => h.toLowerCase() === String(st.right).toLowerCase()); if (ri < 0) throw new Error("No column \"" + st.right + "\" in the other table"); const take = (st.cols && st.cols.length ? st.cols : other.head.filter((_, i) => i !== ri)).map((n2) => other.head.findIndex((h) => h.toLowerCase() === n2.toLowerCase())).filter((i) => i >= 0); const idx = new Map(); for (const r of other.rows) { const k2 = toStr(r[ri]).toLowerCase(); if (!idx.has(k2)) idx.set(k2, r); } head = [...head, ...take.map((i) => other.head[i])]; rows = rows.map((r) => { const m = idx.get(toStr(r[li]).toLowerCase()); return [...r, ...take.map((i) => (m ? m[i] : null))]; }); break; }
        case "sort": { const i = ci(st.col); rows = [...rows].sort((a, b) => cmp(a[i], b[i]) * (st.dir === "desc" ? -1 : 1)); break; }
        case "dedupe": { const seen = new Set(); rows = rows.filter((r) => { const k2 = r.map(toStr).join("\u0001").toLowerCase(); if (seen.has(k2)) return false; seen.add(k2); return true; }); break; }
        case "addCol": { const out = []; for (const r of rows) { let f = st.formula.replace(/^=/, ""); f = f.replace(/\[([^\]]+)\]/g, (m, n2) => { const v = r[ci(n2)]; return typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : '"' + toStr(v).replace(/"/g, '""') + '"'; }); const v = engine.evalFormulaText("=" + f, q.source.sid); out.push([...r, isErr(v) ? v.err : isArr(v) ? v[0][0] : v]); } head = [...head, st.name || "Custom"]; rows = out; break; }
        default: break;
      }
    } catch (e) { return { head, rows, error: (e && e.message) || String(e), failedAt: k }; }
  }
  return { head, rows };
}
function TransformModal({ wb, engine, sid, initial, onLoad, onClose }) {
  const sheetsTables = wb.sheets.flatMap((s) => (s.tables || []).map((t) => ({ sid: s.id, table: t.name, label: t.name + " (" + s.name + ")" })));
  const [q, setQ] = useState(initial || { source: sheetsTables[0] ? { sid: sheetsTables[0].sid, table: sheetsTables[0].table } : { sid, range: "A1:D10" }, steps: [] });
  const [adding, setAdding] = useState("filter"); const [form, setForm] = useState({});
  const out = useMemo(() => runTransform(wb, engine, q), [wb, engine, q]);
  const srcHead = useMemo(() => runTransform(wb, engine, { ...q, steps: q.steps.slice(0, q.steps.length) }).head, [wb, engine, q]);
  const cols = out.head;
  const f = (k, v) => setForm((o) => ({ ...o, [k]: v }));
  const colPick = (k, label) => <Field label={label}><select aria-label={label} className={selectCls} value={form[k] || ""} onChange={(e) => f(k, e.target.value)}><option value="">—</option>{cols.map((h) => <option key={h}>{h}</option>)}</select></Field>;
  const multiPick = (k, label) => <Field label={label}><div className="flex max-h-24 flex-wrap gap-1 overflow-auto">{cols.map((h) => { const on = (form[k] || []).includes(h); return <button key={h} type="button" onClick={() => f(k, on ? form[k].filter((x) => x !== h) : [...(form[k] || []), h])} className={"rounded-full px-2 py-0.5 text-[11.5px] " + (on ? "bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950" : "bg-slate-100 dark:bg-slate-800")}>{h}</button>; })}</div></Field>;
  const addStep = () => {
    const st = { type: adding, ...form };
    if (adding === "merge") { const t = sheetsTables.find((x) => x.label === form.withLabel); if (!t) return; st.with = { sid: t.sid, table: t.table }; delete st.withLabel; }
    setQ({ ...q, steps: [...q.steps, st] }); setForm({});
  };
  const label = (st) => { const n = (TX_STEPS.find((x) => x[0] === st.type) || [0, st.type])[1]; const d = st.cols ? st.cols.join(", ") : st.col ? st.col + (st.op ? " " + st.op + " " + st.value : st.to ? " → " + st.to : "") : st.keys ? st.keys.join(", ") + " · " + st.fn + " " + st.col : st.formula ? st.name + " = " + st.formula : ""; return n + (d ? ": " + d : ""); };
  return (
    <Modal title="Transform data (Power Query style)" icon={Workflow} width="max-w-5xl" onClose={onClose} footer={<><Btn onClick={onClose}>Close</Btn><Btn primary disabled={!!out.error || !out.rows.length} onClick={() => { onLoad(q, out); onClose(); }}><FilePlus2 size={14} /> {initial ? "Refresh sheet" : "Load to new sheet"}</Btn></>}>
      <div className="grid gap-4 md:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-3">
          <Field label="Source"><select id="tx-src" className={selectCls} value={q.source.table ? "t:" + q.source.table : "r"} onChange={(e) => { const v = e.target.value; if (v === "r") setQ({ ...q, source: { sid, range: q.source.range || "A1:D10" } }); else { const t = sheetsTables.find((x) => "t:" + x.table === v); setQ({ ...q, source: { sid: t.sid, table: t.table } }); } }}>{sheetsTables.map((t) => <option key={t.table} value={"t:" + t.table}>Table {t.label}</option>)}<option value="r">Range on this sheet…</option></select></Field>
          {!q.source.table ? <Field label="Range (with headers)"><input id="tx-range" className={inputCls} value={q.source.range || ""} onChange={(e) => setQ({ ...q, source: { sid, range: e.target.value } })} /></Field> : null}
          <div><div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Applied steps</div>
            <ol className="space-y-1">{q.steps.map((st, i) => <li key={i} className={"flex items-center gap-1.5 rounded border px-2 py-1 text-[12px] " + (out.failedAt === i ? "border-rose-400 bg-rose-50 dark:bg-rose-900/20" : "border-slate-200 dark:border-slate-700")}><span className="text-slate-400">{i + 1}.</span><span className="min-w-0 flex-1 truncate">{label(st)}</span><button type="button" aria-label="Move up" disabled={!i} onClick={() => { const s2 = [...q.steps]; [s2[i - 1], s2[i]] = [s2[i], s2[i - 1]]; setQ({ ...q, steps: s2 }); }} className="text-slate-400 disabled:opacity-30">↑</button><button type="button" aria-label="Remove step" onClick={() => setQ({ ...q, steps: q.steps.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-rose-600"><X size={12} /></button></li>)}{!q.steps.length ? <li className="text-[12px] text-slate-400">No steps yet.</li> : null}</ol></div>
          <div className="rounded-md border border-slate-200 p-2 dark:border-slate-700">
            <Field label="Add step"><select id="tx-step" className={selectCls} value={adding} onChange={(e) => { setAdding(e.target.value); setForm({}); }}>{TX_STEPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <div className="mt-2 space-y-2">
              {["removeCols", "keepCols", "unpivot"].includes(adding) ? multiPick("cols", adding === "unpivot" ? "Keep these columns" : "Columns") : null}
              {["rename", "filter", "type", "replace", "split", "sort"].includes(adding) ? colPick("col", "Column") : null}
              {adding === "rename" ? <Field label="New name"><input aria-label="New name" className={inputCls} value={form.to || ""} onChange={(e) => f("to", e.target.value)} /></Field> : null}
              {adding === "filter" ? <div className="flex gap-2"><select aria-label="Operator" className={selectCls + " !w-28"} value={form.op || "="} onChange={(e) => f("op", e.target.value)}>{["=", "<>", ">", "<", ">=", "<=", "contains"].map((o) => <option key={o}>{o}</option>)}</select><input aria-label="Value" className={inputCls} value={form.value || ""} onChange={(e) => f("value", e.target.value)} /></div> : null}
              {adding === "type" ? <select aria-label="Type" className={selectCls} value={form.to || "number"} onChange={(e) => f("to", e.target.value)}><option value="number">Number</option><option value="text">Text</option><option value="date">Date</option></select> : null}
              {adding === "replace" ? <div className="flex gap-2"><input aria-label="Find" className={inputCls} placeholder="Find" value={form.find || ""} onChange={(e) => f("find", e.target.value)} /><input aria-label="Replace with" className={inputCls} placeholder="Replace with" value={form.with || ""} onChange={(e) => f("with", e.target.value)} /></div> : null}
              {adding === "split" ? <input aria-label="Delimiter" className={inputCls} placeholder="Delimiter, e.g. ," value={form.delim || ""} onChange={(e) => f("delim", e.target.value)} /> : null}
              {adding === "sort" ? <select aria-label="Direction" className={selectCls} value={form.dir || "asc"} onChange={(e) => f("dir", e.target.value)}><option value="asc">Ascending</option><option value="desc">Descending</option></select> : null}
              {adding === "groupBy" ? <>{multiPick("keys", "Group by")}{colPick("col", "Value column")}<select aria-label="Aggregate" className={selectCls} value={form.fn || "sum"} onChange={(e) => f("fn", e.target.value)}>{["sum", "avg", "count", "min", "max"].map((x) => <option key={x}>{x}</option>)}</select></> : null}
              {adding === "merge" ? <><Field label="Other table"><select aria-label="Other table" className={selectCls} value={form.withLabel || ""} onChange={(e) => f("withLabel", e.target.value)}><option value="">—</option>{sheetsTables.map((t) => <option key={t.label}>{t.label}</option>)}</select></Field>{colPick("left", "Match this column")}<Field label="…to column in other table"><input aria-label="Other key" className={inputCls} value={form.right || ""} onChange={(e) => f("right", e.target.value)} /></Field></> : null}
              {adding === "addCol" ? <><input aria-label="Column name" className={inputCls} placeholder="Column name" value={form.name || ""} onChange={(e) => f("name", e.target.value)} /><input aria-label="Formula" className={inputCls + " font-mono"} placeholder="=[Rooms]*[Occupancy %]*30" value={form.formula || ""} onChange={(e) => f("formula", e.target.value)} /></> : null}
              <Btn onClick={addStep} className="w-full"><Plus size={13} /> Add step</Btn>
            </div>
          </div>
        </div>
        <div className="min-w-0">
          {out.error ? <div className="mb-2 flex items-start gap-2 rounded-md bg-rose-50 p-2 text-[12.5px] text-rose-800 dark:bg-rose-900/30 dark:text-rose-300"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{out.failedAt >= 0 ? "Step " + (out.failedAt + 1) + ": " : ""}{out.error}</div> : null}
          <div className="mb-1 text-[11.5px] text-slate-500">Preview · {out.rows.length} rows × {out.head.length} columns{out.rows.length > 60 ? " (first 60 shown)" : ""}</div>
          <div className="max-h-[52vh] overflow-auto rounded-md border border-slate-200 dark:border-slate-700 hm-scroll"><table className="w-full text-[12px] tabular-nums"><thead><tr className="sticky top-0 bg-slate-100 dark:bg-slate-800">{out.head.map((h) => <th key={h} className="whitespace-nowrap px-2 py-1 text-left font-semibold">{h}</th>)}</tr></thead><tbody>{out.rows.slice(0, 60).map((r, i) => <tr key={i} className="border-t border-slate-100 dark:border-slate-800">{r.map((v, j) => <td key={j} className="whitespace-nowrap px-2 py-0.5">{formatValue(v)}</td>)}</tr>)}</tbody></table></div>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- flash fill ---------- */
function flashFillPrograms(examples) {
  // examples: [{src:[strings], out}] → list of programs (arrays of atoms) consistent with all examples
  const atomsFor = (src) => {
    const atoms = [];
    src.forEach((s, ci) => {
      if (!s) return; const words = s.split(/[^A-Za-z0-9]+/).filter(Boolean);
      const add = (kind, i, text) => { atoms.push({ ci, kind, i, cs: "as", text }); atoms.push({ ci, kind, i, cs: "up", text: text.toUpperCase() }); atoms.push({ ci, kind, i, cs: "lo", text: text.toLowerCase() }); atoms.push({ ci, kind, i, cs: "pr", text: text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() }); };
      add("all", 0, s);
      words.forEach((w, i) => { add("word", i, w); add("wordR", words.length - 1 - i, w); add("init", i, w.charAt(0)); });
    });
    return atoms;
  };
  const apply = (atom, src) => { const s = src[atom.ci]; if (!s) return null; const words = s.split(/[^A-Za-z0-9]+/).filter(Boolean); let t; if (atom.kind === "all") t = s; else if (atom.kind === "word") t = words[atom.i]; else if (atom.kind === "wordR") t = words[words.length - 1 - atom.i]; else t = words[atom.i] && words[atom.i].charAt(0); if (t === undefined || t === null) return null; return atom.cs === "up" ? t.toUpperCase() : atom.cs === "lo" ? t.toLowerCase() : atom.cs === "pr" ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : t; };
  const ex0 = examples[0]; const atoms = atomsFor(ex0.src); const progs = []; const out = ex0.out;
  const dfs = (pos, prog) => {
    if (progs.length > 400) return; if (pos === out.length) { progs.push(prog); return; }
    const cands = atoms.filter((a) => a.text && out.startsWith(a.text, pos)).sort((a, b) => b.text.length - a.text.length).slice(0, 6);
    for (const a of cands) dfs(pos + a.text.length, [...prog, a]);
    // literal: extend through non-alphanumeric run, or single char
    const m = /^[^A-Za-z0-9]+/.exec(out.slice(pos)); const lit = m ? m[0] : out[pos];
    if (!cands.length || m) { const last = prog[prog.length - 1]; if (last && last.lit) dfs(pos + lit.length, [...prog.slice(0, -1), { lit: last.lit + lit }]); else dfs(pos + lit.length, [...prog, { lit }]); }
  };
  dfs(0, []);
  const run = (prog, src) => { let s = ""; for (const a of prog) { if (a.lit !== undefined) s += a.lit; else { const t = apply(a, src); if (t === null) return null; s += t; } } return s; };
  const good = progs.filter((p) => examples.every((ex) => run(p, ex.src) === ex.out));
  good.sort((a, b) => a.filter((x) => x.lit !== undefined).reduce((n, x) => n + x.lit.length, 0) - b.filter((x) => x.lit !== undefined).reduce((n, x) => n + x.lit.length, 0) || a.length - b.length);
  return { prog: good[0] || null, run };
}

/* ---------- python in cells (Pyodide, served from the artifact's own files) ---------- */
const PY_LB = "⏎";
/* Artifacts don't serve .zip/.whl files, so Python's standard library and packages are published as base64 text parts and decoded here. */
const PY = { state: new Map(), loading: null, pkgs: null, listeners: new Set(), status: "idle", b64: {"python_stdlib.zip": ["python_stdlib.zip.b64.1.txt"], "numpy-1.26.4-cp312-cp312-pyodide_2024_0_wasm32.whl": ["numpy.whl.b64.1.txt", "numpy.whl.b64.2.txt"], "pandas-2.2.0-cp312-cp312-pyodide_2024_0_wasm32.whl": ["pandas.whl.b64.1.txt", "pandas.whl.b64.2.txt", "pandas.whl.b64.3.txt", "pandas.whl.b64.4.txt"], "python_dateutil-2.9.0.post0-py2.py3-none-any.whl": ["dateutil.whl.b64.1.txt"], "pytz-2024.1-py2.py3-none-any.whl": ["pytz.whl.b64.1.txt"], "six-1.16.0-py2.py3-none-any.whl": ["six.whl.b64.1.txt"]} };
const b64ToBytes = (txt) => { const bin = atob(txt); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
const PY_PRELUDE = `
import json
def xl(ref, headers=False):
    data = __xl_inputs[ref]
    data = [list(r) for r in data]
    if len(data) == 1 and len(data[0]) == 1:
        return data[0][0]
    try:
        import pandas as pd
        if headers:
            return pd.DataFrame(data[1:], columns=[str(c) for c in data[0]])
        return pd.DataFrame(data)
    except ImportError:
        return data
def __cell(x):
    if x is None or isinstance(x, (bool, int, float, str)):
        if isinstance(x, float) and x != x:
            return None
        return x
    try:
        import numpy as np
        if isinstance(x, np.generic):
            return __cell(x.item())
    except ImportError:
        pass
    return str(x)
def __to_grid(v):
    try:
        import pandas as pd
        if isinstance(v, pd.DataFrame):
            return [[__cell(c) for c in v.columns]] + [[__cell(x) for x in row] for row in v.astype(object).values.tolist()]
        if isinstance(v, pd.Series):
            return [[__cell(x)] for x in v.astype(object).tolist()]
    except ImportError:
        pass
    try:
        import numpy as np
        if isinstance(v, np.ndarray):
            v = v.tolist()
    except ImportError:
        pass
    if isinstance(v, (list, tuple)):
        if len(v) and isinstance(v[0], (list, tuple)):
            return [[__cell(x) for x in r] for r in v]
        return [[__cell(x)] for x in v]
    if isinstance(v, dict):
        return [[__cell(k), __cell(x)] for k, x in v.items()]
    return __cell(v)
`;
function pyNotify() { for (const f of PY.listeners) { try { f(); } catch (e) { /* ignore */ } } }
function pyLoad() {
  if (PY.loading) return PY.loading;
  PY.status = "loading"; pyNotify();
  PY.loading = (async () => {
    const base = new URL("pyodide/", document.baseURI).href;
    if (!window.__hmFetchPatched) {
      const orig = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = typeof input === "string" ? input : input ? String(input.url || input.href || input) : "";
        const m = /([^/?#]+\.(?:whl|zip))(?:[?#].*)?$/.exec(url || ""); const parts = m && PY.b64[m[1]];
        if (parts) { const texts = await Promise.all(parts.map((p) => orig(base + p).then((r) => { if (!r.ok) throw new Error("Missing " + p); return r.text(); }))); return new Response(new Blob([b64ToBytes(texts.join(""))]), { status: 200, headers: { "Content-Type": "application/octet-stream" } }); }
        if (init && init.integrity && /\/pyodide\//.test(url)) { const { integrity, ...rest } = init; return orig(input, rest); }
        return orig(input, init);
      };
      window.__hmFetchPatched = true;
    }
    if (!window.loadPyodide) await new Promise((res, rej) => { const s = document.createElement("script"); s.src = base + "pyodide.js"; s.onload = res; s.onerror = () => rej(new Error("Python isn't available in this view (its files didn't load).")); document.head.appendChild(s); });
    const py = await window.loadPyodide({ indexURL: base });
    py.runPython(PY_PRELUDE); PY.status = "ready"; pyNotify(); return py;
  })().catch((e) => { PY.status = "error"; PY.error = (e && e.message) || String(e); PY.loading = null; pyNotify(); throw e; });
  return PY.loading;
}
const pyNorm = (v) => { if (v === undefined || v === null) return null; if (typeof v === "bigint") return Number(v); if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") return v; return String(v); };
async function pyRun(key, code, inputs) {
  try {
    const py = await pyLoad();
    if (/\b(pd|np|pandas|numpy)\b|xl\(/.test(code) && !PY.pkgs) { PY.status = "packages"; pyNotify(); PY.pkgs = py.loadPackage(["numpy", "pandas"]); }
    if (PY.pkgs) await PY.pkgs;
    PY.status = "ready";
    py.globals.set("__xl_inputs", py.toPy(inputs));
    const res = await py.runPythonAsync(code.split(PY_LB).join("\n"));
    const conv = py.globals.get("__to_grid"); const grid = conv(res); conv.destroy && conv.destroy(); if (res && res.destroy) res.destroy();
    let val = grid && grid.toJs ? grid.toJs({ create_proxies: false }) : grid; if (grid && grid.destroy) grid.destroy();
    if (Array.isArray(val)) { val = val.map((row) => (Array.isArray(row) ? row.map(pyNorm) : [pyNorm(row)])); const w = Math.max(...val.map((r) => r.length)); val = val.map((r) => { while (r.length < w) r.push(null); return r; }); if (!val.length) val = null; } else val = pyNorm(val);
    PY.state.set(key, { state: "done", value: val });
  } catch (e) { const msg = String((e && e.message) || e).trim().split("\n").filter(Boolean).pop() || "Python error"; PY.state.set(key, { state: "error", msg }); }
  if (PY.state.size > 400) { const first = PY.state.keys().next().value; PY.state.delete(first); }
  pyNotify();
}
PYBRIDGE.get = (key) => PY.state.get(key) || null;
PYBRIDGE.request = (key, code, inputs) => { if (PY.state.has(key)) return; PY.state.set(key, { state: "running" }); pyRun(key, code, inputs); };
const PY_EXAMPLES = [
  ["Net revenue by city (pandas)", 'df = xl("Hotels[#All]", headers=True)⏎df.groupby("City")["Net Revenue (₹)"].sum().sort_values(ascending=False).reset_index()'],
  ["Correlation: occupancy vs ARR", 'df = xl("Hotels[#All]", headers=True)⏎round(df["Occupancy %"].astype(float).corr(df["ARR (₹)"].astype(float)), 3)'],
  ["Describe a column", 'df = xl("Hotels[#All]", headers=True)⏎df["Net Revenue (₹)"].astype(float).describe().round(0).reset_index()'],
  ["Plain Python", "sum(x * x for x in range(1, 11))"],
];
function PythonModal({ initial, onInsert, onClose, status }) {
  const [code, setCode] = useState((initial || PY_EXAMPLES[0][1]).split(PY_LB).join("\n"));
  return (
    <Modal title="Python in a cell" icon={Braces} width="max-w-2xl" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn primary disabled={!code.trim()} onClick={() => { onInsert('=PY("' + code.replace(/"/g, '""').split("\n").join(PY_LB) + '")'); onClose(); }}><ArrowDownToLine size={14} /> {initial ? "Update cell" : "Insert =PY() at selected cell"}</Btn></>}>
      <p className="mb-2 text-[12.5px] text-slate-500">Runs real Python with pandas and numpy in your browser. Read sheet data with <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">xl("A1:D20", headers=True)</code> or <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">xl("Hotels[#All]", headers=True)</code>. The last line's value goes into the cell; a DataFrame spills as a table. The first run downloads Python (about 50 MB), later runs are quick. Status: <b>{status}</b>.</p>
      <textarea id="py-code" value={code} onChange={(e) => setCode(e.target.value)} rows={9} spellCheck={false} className="w-full rounded-md border border-slate-300 bg-slate-950 p-3 font-mono text-[12.5px] leading-relaxed text-emerald-200 outline-none focus:border-amber-500 dark:border-slate-600" />
      <div className="mt-2 flex flex-wrap gap-1.5">{PY_EXAMPLES.map(([l, c]) => <button key={l} type="button" onClick={() => setCode(c.split(PY_LB).join("\n"))} className="rounded-full border border-slate-200 px-2 py-0.5 text-[11.5px] hover:border-amber-400 dark:border-slate-700">{l}</button>)}</div>
    </Modal>
  );
}

/* ---------- protected ranges ---------- */
function ProtectModal({ sheet, range, isAdmin, live, onAdd, onRemove, onClose }) {
  const [rng, setRng] = useState(range); const [note, setNote] = useState("Assumptions — owner only");
  const g = parseRangeA1(rng);
  return (
    <Modal title="Lock cells (protected ranges)" icon={Lock} onClose={onClose} footer={<><Btn onClick={onClose}>Close</Btn><Btn primary disabled={!g || !isAdmin} onClick={() => { onAdd({ id: uid(), range: rangeA1(g), note }); onClose(); }}><Lock size={14} /> Lock range</Btn></>}>
      <p className="mb-3 text-[12.5px] text-slate-500">{live ? "Locked cells can only be changed by the artifact's Owner and Editors. The team workspace enforces this on the server, so Contributors can't change them even outside this page." : "Locked cells are marked and protected from accidental edits. In the team workspace only the Owner and Editors can change them."}</p>
      {!isAdmin ? <div className="mb-3 rounded-md bg-amber-50 p-2 text-[12.5px] text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">Only the Owner or an Editor can lock or unlock ranges.</div> : null}
      <div className="grid grid-cols-2 gap-3"><Field label="Range"><input id="pr-range" className={inputCls} value={rng} onChange={(e) => setRng(e.target.value)} /></Field><Field label="Label"><input id="pr-note" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
      <div className="mt-4"><div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Locked on this sheet</div>
        {!(sheet.protect || []).length ? <div className="text-[12.5px] text-slate-500">None.</div> : sheet.protect.map((p) => <div key={p.id} className="flex items-center gap-2 border-b border-slate-100 py-1.5 text-[12.5px] dark:border-slate-800"><Lock size={13} className="text-slate-400" /><span className="font-mono">{p.range}</span><span className="text-slate-500">{p.note}</span>{isAdmin ? <button type="button" onClick={() => onRemove(p.id)} className="ml-auto text-[12px] font-semibold text-amber-700 hover:underline dark:text-amber-400">Unlock</button> : null}</div>)}</div>
    </Modal>
  );
}

/* ---------- comments with @mentions ---------- */
const MENTION_RE = /@\[([A-Za-z0-9_:\-.]+)\]/g;
function renderMentions(text, whoName) { const parts = []; let last = 0; let m; let k = 0; const re = new RegExp(MENTION_RE.source, "g"); while ((m = re.exec(text))) { if (m.index > last) parts.push(text.slice(last, m.index)); parts.push(<span key={k++} className="rounded bg-violet-100 px-1 font-semibold text-violet-800 dark:bg-violet-900/40 dark:text-violet-200">@{whoName(m[1])}</span>); last = m.index + m[0].length; } if (last < text.length) parts.push(text.slice(last)); return parts; }
function MentionInput({ value, onChange, onSubmit, searchPeople, placeholder, id }) {
  const [hits, setHits] = useState([]); const [q, setQ] = useState(null); const ref = useRef(null);
  const onInput = (v) => { onChange(v); const m = /@([^\s@\[\]]{0,30})$/.exec(v.slice(0, ref.current ? ref.current.selectionStart : v.length)); if (m) { setQ(m[1]); searchPeople(m[1]).then((h) => setHits(h.slice(0, 6))).catch(() => setHits([])); } else { setQ(null); setHits([]); } };
  const pick = (h) => { const caret = ref.current ? ref.current.selectionStart : value.length; const before = value.slice(0, caret).replace(/@([^\s@\[\]]{0,30})$/, "@[" + h.id + "] "); onChange(before + value.slice(caret)); setQ(null); setHits([]); setTimeout(() => ref.current && ref.current.focus(), 0); };
  return (
    <div className="relative">
      <textarea ref={ref} id={id} rows={2} value={value} placeholder={placeholder} onChange={(e) => onInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !hits.length) { e.preventDefault(); onSubmit(); } if (e.key === "Enter" && hits.length) { e.preventDefault(); pick(hits[0]); } }} className={inputCls + " h-auto py-1.5"} />
      {q !== null && hits.length ? <div className="absolute bottom-full left-0 z-10 mb-1 w-56 rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">{hits.map((h) => <button key={h.id} type="button" onMouseDown={(e) => { e.preventDefault(); pick(h); }} className="flex w-full items-center gap-2 px-2 py-1 text-left text-[12.5px] hover:bg-amber-50 dark:hover:bg-slate-800"><span className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white" style={{ background: h.color || "#7c3aed" }}>{(h.name || "?").slice(0, 1)}</span>{h.name || "Someone"}</button>)}</div> : null}
    </div>
  );
}
function CommentsPanel({ wb, sid, activeAddr, meId, whoName, onAdd, onReply, onResolve, onDelete, onJump, searchPeople, mentionSeen, live }) {
  const [filter, setFilter] = useState("open"); const [draft, setDraft] = useState(""); const [replies, setReplies] = useState({});
  const all = []; for (const sh of wb.sheets) for (const [tid, t] of Object.entries(sh.comments || {})) { if (!t || !t.msgs) continue; const msgs = Object.entries(t.msgs).map(([mid, m]) => ({ mid, ...m })).sort((a, b) => a.ts - b.ts); all.push({ sid: sh.id, sheet: sh.name, tid, ...t, msgs }); }
  all.sort((a, b) => (b.msgs.length ? b.msgs[b.msgs.length - 1].ts : b.ts) - (a.msgs.length ? a.msgs[a.msgs.length - 1].ts : a.ts));
  const mentionsMe = (t) => meId && t.msgs.some((m) => m.t && m.t.includes("@[" + meId + "]"));
  const shown = all.filter((t) => (filter === "open" ? !t.resolved : filter === "resolved" ? t.resolved : filter === "mine" ? mentionsMe(t) : true));
  const here = all.filter((t) => t.sid === sid && t.addr === activeAddr && !t.resolved);
  return (
    <div>
      <PanelHead title="Comments" sub={live ? "Threads on cells. Type @ to mention a teammate; they'll see it next time they open the page." : "Threads on cells. Mentions work once the workbook is shared with your team."} />
      <div className="space-y-3 p-3">
        <div className="rounded-lg border border-amber-300 bg-amber-50/50 p-2.5 dark:border-amber-700 dark:bg-amber-900/10">
          <div className="mb-1 text-[12px] font-semibold">{here.length ? "Reply on " + activeAddr : "New comment on " + activeAddr}</div>
          <MentionInput id="cm-new" value={draft} onChange={setDraft} onSubmit={() => { if (draft.trim()) { onAdd(activeAddr, draft.trim()); setDraft(""); } }} searchPeople={searchPeople} placeholder="Ask a question or @mention someone…" />
          <div className="mt-1.5 flex justify-end"><Btn primary disabled={!draft.trim()} onClick={() => { onAdd(activeAddr, draft.trim()); setDraft(""); }}><Send size={13} /> Comment</Btn></div>
        </div>
        <div className="flex gap-1">{[["open", "Open"], ["mine", "Mentions me"], ["resolved", "Resolved"], ["all", "All"]].map(([k, l]) => <button key={k} type="button" onClick={() => setFilter(k)} className={"rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold " + (filter === k ? "bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300")}>{l}{k === "mine" ? " (" + all.filter(mentionsMe).length + ")" : ""}</button>)}</div>
        {!shown.length ? <p className="text-[12.5px] text-slate-500">No comments here.</p> : null}
        {shown.map((t) => (
          <div key={t.sid + t.tid} className={"rounded-lg border p-2.5 " + (t.resolved ? "border-slate-200 opacity-70 dark:border-slate-700" : "border-slate-200 dark:border-slate-700")}>
            <div className="mb-1.5 flex items-center gap-2"><button type="button" onClick={() => onJump(t.sid, t.addr)} className="font-mono text-[12px] font-semibold text-sky-700 hover:underline dark:text-sky-400">{t.sid === sid ? "" : t.sheet + "!"}{t.addr}</button>{t.resolved ? <span className="rounded-full bg-emerald-100 px-1.5 text-[10.5px] font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">Resolved</span> : null}
              <button type="button" onClick={() => onResolve(t.sid, t.tid, !t.resolved)} className="ml-auto text-[11.5px] font-semibold text-amber-700 hover:underline dark:text-amber-400">{t.resolved ? "Reopen" : "Resolve"}</button>
              {t.by === meId || !t.by ? <button type="button" onClick={() => onDelete(t.sid, t.tid)} className="text-slate-400 hover:text-rose-600" aria-label="Delete thread"><Trash2 size={12} /></button> : null}</div>
            <div className="space-y-1.5">{t.msgs.map((m) => <div key={m.mid} className={"text-[12.5px] " + (meId && m.t.includes("@[" + meId + "]") && m.ts > mentionSeen ? "rounded bg-violet-50 px-1 dark:bg-violet-900/20" : "")}><span className="font-semibold">{whoName(m.by)}</span> <span className="text-[10.5px] text-slate-400">{new Date(m.ts).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span><div className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{renderMentions(m.t, whoName)}</div></div>)}</div>
            {!t.resolved ? <div className="mt-2"><MentionInput id={"cm-r-" + t.tid} value={replies[t.tid] || ""} onChange={(v) => setReplies((o) => ({ ...o, [t.tid]: v }))} onSubmit={() => { const v = (replies[t.tid] || "").trim(); if (v) { onReply(t.sid, t.tid, v); setReplies((o) => ({ ...o, [t.tid]: "" })); } }} searchPeople={searchPeople} placeholder="Reply…" /></div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- data validation: list, list from cells/formula (dependent dropdowns), custom rules ---------- */
const validationList = (v) => (Array.isArray(v) ? v : v && Array.isArray(v.list) ? v.list : null);
function ValidationModal2({ range, current, onSave, onClear, onClose }) {
  const cur = Array.isArray(current) ? { list: current } : current || {};
  const [tab, setTab] = useState(cur.rule ? "rule" : cur.src ? "src" : "list");
  const [opts, setOpts] = useState(cur.list ? cur.list.join(", ") : "Active, Review, Paused");
  const [src, setSrc] = useState(cur.src || "=FILTER(Hotels[Property], Hotels[City]=C2)");
  const [rule, setRule] = useState(cur.rule || "=AND(ISNUMBER(" + (range.split(":")[0] || "A1") + ")," + (range.split(":")[0] || "A1") + ">=3000)"); const [msg, setMsg] = useState(cur.msg || "ADR must be at least ₹3,000."); const [strict, setStrict] = useState(cur.strict !== false);
  const list = opts.split(",").map((s2) => s2.trim()).filter(Boolean);
  const save = () => { if (tab === "list") onSave({ list }); else if (tab === "src") onSave({ src: src.trim().startsWith("=") ? src.trim() : "=" + src.trim() }); else onSave({ rule: rule.trim().startsWith("=") ? rule.trim() : "=" + rule.trim(), msg, strict }); onClose(); };
  return (
    <Modal title={"Data validation · " + range} icon={ListFilter} width="max-w-xl" onClose={onClose} footer={<><Btn onClick={() => { onClear(); onClose(); }}>Remove validation</Btn><Btn primary onClick={save}>Apply</Btn></>}>
      <div className="mb-3 flex gap-1">{[["list", "Dropdown list"], ["src", "List from cells / formula"], ["rule", "Custom rule"]].map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={"rounded-md px-2.5 py-1 text-[12px] font-semibold " + (tab === k ? "bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950" : "bg-slate-100 dark:bg-slate-800")}>{l}</button>)}</div>
      {tab === "list" ? <><Field label="Options, comma separated"><input id="dv-options" className={inputCls} value={opts} onChange={(e) => setOpts(e.target.value)} autoFocus /></Field><div className="mt-2 flex flex-wrap gap-1.5">{list.map((o) => <span key={o} className={"rounded-full px-2 py-0.5 text-[11.5px] font-semibold " + statusTone(o)}>{o}</span>)}</div></> : null}
      {tab === "src" ? <Field label="Options come from" hint={"A range (=$A$2:$A$20) or any formula that returns a list. Write it for the first cell of " + range + "; relative references move with each row, so =FILTER(Hotels[Property], Hotels[City]=C2) gives each row only the hotels in its own city (a dependent dropdown)."}><input id="dv-src" className={inputCls + " font-mono"} value={src} onChange={(e) => setSrc(e.target.value)} /></Field> : null}
      {tab === "rule" ? <><Field label="Allow entry when this formula is TRUE" hint={"Written for the first cell of " + range + ". Refer to that cell for the value being typed."}><input id="dv-rule" className={inputCls + " font-mono"} value={rule} onChange={(e) => setRule(e.target.value)} /></Field><div className="mt-2"><Field label="Message when it fails"><input id="dv-msg" className={inputCls} value={msg} onChange={(e) => setMsg(e.target.value)} /></Field></div><label className="mt-2 inline-flex items-center gap-1.5 text-[12.5px]"><input type="checkbox" checked={strict} onChange={(e) => setStrict(e.target.checked)} /> Reject invalid entries (otherwise just warn)</label></> : null}
    </Modal>
  );
}

/* ---------- macro recorder ---------- */
function MacrosModal({ macros, recording, onStart, onStop, onRun, onDelete, onClose }) {
  const [name, setName] = useState("Clean OTA export");
  return (
    <Modal title="Macros" icon={Workflow} width="max-w-xl" onClose={onClose}>
      <p className="mb-3 text-[12.5px] text-slate-500">Record a sequence of actions (formatting, sorting, cleaning, palette commands and typed values) and replay it with one click. Macros are saved in the workbook and shared with your team.</p>
      {recording ? <div className="mb-3 flex items-center gap-2 rounded-md bg-rose-50 p-2.5 text-[12.5px] text-rose-800 dark:bg-rose-900/30 dark:text-rose-200"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" /> Recording "{recording.name}": {recording.steps.length} steps so far.<Btn danger className="ml-auto" onClick={onStop}>Stop and save</Btn></div>
        : <div className="mb-3 flex gap-2"><input id="mc-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /><Btn primary disabled={!name.trim()} onClick={() => { onStart(name.trim()); onClose(); }}><CircleDot size={13} /> Record</Btn></div>}
      {!macros.length ? <p className="text-[12.5px] text-slate-500">No macros yet.</p> : macros.map((m) => (
        <div key={m.id} className="mb-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
          <div className="flex items-center gap-2"><span className="text-[13px] font-semibold">{m.name}</span><span className="text-[11.5px] text-slate-400">{m.steps.length} steps</span><span className="ml-auto flex gap-1"><Btn onClick={() => { onRun(m); onClose(); }}><Zap size={13} /> Run</Btn><button type="button" onClick={() => onDelete(m.id)} className="rounded p-1.5 text-slate-400 hover:text-rose-600" aria-label={"Delete " + m.name}><Trash2 size={13} /></button></span></div>
          <ol className="mt-1.5 list-decimal pl-5 text-[11.5px] text-slate-500">{m.steps.slice(0, 12).map((st, i) => <li key={i}>{st.t === "set" ? `Type "${String(st.v).slice(0, 30)}" in ${st.addr}` : st.t === "action" ? (st.id.startsWith("style:") ? `Set ${({ b: "bold", i: "italic", wrap: "wrap", al: "alignment", fmt: "number format" })[st.id.slice(6)] || st.id.slice(6)} ${st.val === null ? "off" : "to " + (st.val === 1 ? "on" : st.val)} on ${st.range}` : `${(ACTION_BY_ID[st.id] || { label: st.id }).label} on ${st.range}`) : st.t === "sheet" ? `Go to sheet ${st.name}` : st.t}</li>)}{m.steps.length > 12 ? <li>…</li> : null}</ol>
        </div>))}
    </Modal>
  );
}
