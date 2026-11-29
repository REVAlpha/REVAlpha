/* =====================================================================
 * Section 5: presentational components (logo, grid, cells, charts, UI kit)
 * ===================================================================== */
const ROWHDR = 46; const COLHDR = 24; const DEFAULT_W = 100; const DEFAULT_H = 26;
const TEXT_COLORS = {
  muted: "text-slate-500 dark:text-slate-400", red: "text-rose-600 dark:text-rose-400", green: "text-emerald-700 dark:text-emerald-400",
  amber: "text-amber-700 dark:text-amber-400", blue: "text-sky-700 dark:text-sky-400", black: "text-slate-900 dark:text-slate-100", magenta: "text-fuchsia-600 dark:text-fuchsia-400", cyan: "text-cyan-600 dark:text-cyan-400", yellow: "text-yellow-600 dark:text-yellow-400", white: "text-white", purple: "text-violet-700 dark:text-violet-400", slate: "text-slate-900 dark:text-slate-100",
};
const FILLS = {
  head: "bg-slate-100 dark:bg-slate-800", total: "bg-amber-50 dark:bg-[#2a2416]", input: "bg-sky-50 dark:bg-[#11263a]", gold: "bg-amber-100 dark:bg-[#3a2f15]",
  green: "bg-emerald-50 dark:bg-[#0f2a22]", red: "bg-rose-50 dark:bg-[#33161d]", blue: "bg-sky-100 dark:bg-[#12304a]", slate: "bg-slate-200 dark:bg-slate-700",
};
const TEXT_SWATCH = [["", "Default", "bg-slate-900 dark:bg-slate-100"], ["muted", "Muted", "bg-slate-400"], ["red", "Red", "bg-rose-600"], ["green", "Green", "bg-emerald-600"], ["amber", "Gold", "bg-amber-600"], ["blue", "Blue", "bg-sky-600"], ["purple", "Purple", "bg-violet-600"]];
const FILL_SWATCH = [["", "None", "bg-white dark:bg-slate-900"], ["gold", "Gold", "bg-amber-200"], ["green", "Green", "bg-emerald-200"], ["red", "Red", "bg-rose-200"], ["blue", "Blue", "bg-sky-200"], ["slate", "Slate", "bg-slate-300"], ["head", "Header", "bg-slate-100"], ["input", "Input", "bg-sky-50"]];
const REF_COLORS = ["#2563eb", "#dc2626", "#7c3aed", "#059669", "#d97706", "#0891b2", "#db2777"];
const XR_COLORS = { p1: "rgba(37,99,235,0.22)", p2: "rgba(37,99,235,0.09)", d1: "rgba(124,58,237,0.24)", d2: "rgba(124,58,237,0.1)", self: "rgba(217,160,40,0.25)" };
const DIFF_COLORS = { add: "rgba(16,185,129,0.28)", edit: "rgba(234,179,8,0.32)", clear: "rgba(239,68,68,0.26)" };
const statusTone = (t) => {
  const s = String(t || "").toLowerCase();
  if (/active|live|done|good|on track|paid|confirmed|open|yes|complete|won/.test(s)) return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300";
  if (/review|pending|watch|hold|progress|draft|soon|risk/.test(s)) return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";
  if (/paused|closed|blocked|late|overdue|cancel|lost|no|fail|stop/.test(s)) return "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300";
  return "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200";
};

/* ---------- logo ---------- */
function HMEmblem({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="9" fill="#1e293b" />
      <rect x="1" y="1" width="38" height="38" rx="9" fill="none" stroke="#c39a3e" strokeWidth="1.5" />
      <path d="M10 30V12h3.4v7.2h6.2V12H23v18h-3.4v-7.6h-6.2V30z" fill="#f8fafc" />
      <path d="M24.5 30V12.6l3.6 6.1 3.6-6.1V30h-2.9v-9.4l-.7 1.2-.7-1.2V30z" fill="#e2c27d" />
      <path d="M8 33.5h24" stroke="#c39a3e" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
function HMWordmark({ dark, compact }) {
  return (
    <div className="flex items-center gap-2 select-none">
      <HMEmblem size={compact ? 26 : 30} />
      <div className="leading-none">
        <div className={"font-display font-extrabold tracking-tight " + (compact ? "text-[13px]" : "text-[15px]") + (dark ? " text-white" : " text-slate-900")}>Hospitality <span className="text-amber-600 dark:text-amber-400">Minds</span></div>
        {!compact && <div className={"text-[9.5px] mt-0.5 tracking-wide " + (dark ? "text-slate-400" : "text-slate-500")}>Born for Hotels. Built for Their Growth.</div>}
      </div>
    </div>
  );
}
function BrandLogo({ dark, customLogo, onUpload, compact }) {
  const [failed, setFailed] = useState({ light: false, dark: false });
  const inputRef = useRef(null);
  const src = dark ? "https://hospitalityminds.com/img/logo-white.png" : "https://hospitalityminds.com/img/logo.png";
  const key = dark ? "dark" : "light";
  const pick = (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const rd = new FileReader(); rd.onload = () => onUpload(String(rd.result)); rd.readAsDataURL(f); e.target.value = "";
  };
  return (
    <button type="button" onClick={() => inputRef.current && inputRef.current.click()} title="Hospitality Minds. Click to upload your own logo" className="shrink-0 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500">
      {customLogo ? <img src={customLogo} alt="Hospitality Minds" className={compact ? "h-7 max-w-[150px] object-contain" : "h-8 max-w-[170px] object-contain"} />
        : !failed[key] ? <img src={src} alt="Hospitality Minds" className={compact ? "h-7" : "h-8"} onError={() => setFailed((f) => ({ ...f, [key]: true }))} />
          : <HMWordmark dark={dark} compact={compact} />}
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={pick} id="logo-upload" />
    </button>
  );
}

/* ---------- sparkline ---------- */
function Sparkline({ data, kind, w = 110, h = 18, color = "#c39a3e" }) {
  if (!data || data.length < 2) return <span className="text-[10px] text-slate-400">no data</span>;
  const mn = Math.min(...data), mx = Math.max(...data); const span = mx - mn || 1;
  if (kind === "bar") {
    const bw = w / data.length;
    return <svg width={w} height={h} className="block">{data.map((v, i) => { const bh = Math.max(1.5, ((v - Math.min(0, mn)) / (mx - Math.min(0, mn) || 1)) * (h - 2)); return <rect key={i} x={i * bw + 1} y={h - bh} width={Math.max(1, bw - 2)} height={bh} fill={color} opacity={0.85} rx="1" />; })}</svg>;
  }
  const pts = data.map((v, i) => [(i / (data.length - 1)) * (w - 4) + 2, h - 2 - ((v - mn) / span) * (h - 5)]);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg width={w} height={h} className="block">
      <path d={d + ` L ${last[0]} ${h} L 2 ${h} Z`} fill={color} opacity="0.12" />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="2.2" fill={color} />
    </svg>
  );
}

/* ---------- grid cell ---------- */
const Cell = memo(function Cell(p) {
  const { r, c, text, al, b, i, tc, fill, big, type, num, bool, spark, sparkKind, cfBg, cfBar, cfBarColor, selMask, active, hlColor, hlMask, xr, diff, tip, dd, handle, editor, stickyTop, stickyLeft, z, err, slider, api, w, note, peer, cs, rs, bord, wrap, tbl, tf, cmt, lock } = p;
  const shadows = [];
  if (hlColor) { if (hlMask & 2) shadows.push(`inset 0 2px 0 ${hlColor}`); if (hlMask & 4) shadows.push(`inset -2px 0 0 ${hlColor}`); if (hlMask & 8) shadows.push(`inset 0 -2px 0 ${hlColor}`); if (hlMask & 16) shadows.push(`inset 2px 0 0 ${hlColor}`); }
  if (selMask && !active) { const sc = "#c39a3e"; if (selMask & 2) shadows.push(`inset 0 2px 0 ${sc}`); if (selMask & 4) shadows.push(`inset -2px 0 0 ${sc}`); if (selMask & 8) shadows.push(`inset 0 -2px 0 ${sc}`); if (selMask & 16) shadows.push(`inset 2px 0 0 ${sc}`); }
  if (bord) { const bw = (k) => (k === 2 ? 2 : 1); const t = bord & 3, rr = (bord >> 2) & 3, bb = (bord >> 4) & 3, l = (bord >> 6) & 3; if (t) shadows.push(`inset 0 ${bw(t)}px 0 ${BORDER_C}`); if (rr) shadows.push(`inset -${bw(rr)}px 0 0 ${BORDER_C}`); if (bb) shadows.push(`inset 0 -${bw(bb)}px 0 ${BORDER_C}`); if (l) shadows.push(`inset ${bw(l)}px 0 0 ${BORDER_C}`); }
  if (peer) shadows.push(`inset 0 0 0 2px ${peer.color}`);
  if (active) shadows.push("inset 0 0 0 2px #b7791f");
  const layers = [];
  if (diff) layers.push(DIFF_COLORS[diff]); else if (xr) layers.push(XR_COLORS[xr]);
  if (selMask && !active) layers.push("rgba(195,154,62,0.12)");
  if (cfBg) layers.push(cfBg);
  const style = { boxShadow: shadows.join(",") || undefined };
  if (layers.length) style.backgroundImage = layers.map((l) => `linear-gradient(${l},${l})`).join(",");
  if (stickyTop !== null || stickyLeft !== null) { style.position = "sticky"; if (stickyTop !== null) style.top = stickyTop; if (stickyLeft !== null) style.left = stickyLeft; style.zIndex = z; }
  if (editor) { style.overflow = "visible"; style.zIndex = 60; }
  const align = al === "c" ? "justify-center text-center" : al === "r" ? "justify-end text-right" : al === "l" ? "justify-start text-left" : typeof num === "number" && !type ? "justify-end text-right" : "justify-start text-left";
  const fillCls = fill && FILLS[fill] ? FILLS[fill] : tbl === "th" ? "bg-slate-700 dark:bg-slate-700" : tbl === "band" ? "bg-slate-50 dark:bg-slate-800/60" : tbl === "tot" ? "bg-slate-100 dark:bg-slate-800" : "bg-white dark:bg-slate-900";
  if (editor) { /* editing overlays the cell */ }
  let content;
  if (editor) content = editor;
  else if (type === "checkbox") content = (
    <span data-act="toggle" className={"inline-flex h-[15px] w-[15px] items-center justify-center rounded-[4px] border cursor-pointer " + (bool ? "bg-amber-600 border-amber-600 text-white" : "border-slate-400 bg-white dark:bg-slate-800 dark:border-slate-500")}>{bool && <Check size={11} strokeWidth={3} />}</span>
  );
  else if (type === "status" && text) content = <span className={"inline-flex items-center rounded-full px-2 py-[1px] text-[11px] font-semibold leading-4 " + statusTone(text)}>{text}</span>;
  else if (type === "progress" && typeof num === "number") { const pc = Math.max(0, Math.min(1, Math.abs(num) > 1 ? num / 100 : num)); content = (<span className="flex w-full items-center gap-1.5"><span className="h-[7px] flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><span className="block h-full rounded-full bg-amber-500" style={{ width: (pc * 100).toFixed(1) + "%" }} /></span><span className="w-9 text-right text-[11px] tabular-nums text-slate-600 dark:text-slate-300">{(pc * 100).toFixed(0)}%</span></span>); }
  else if (spark) content = <Sparkline data={spark} kind={sparkKind} w={Math.max(40, w - 14)} />;
  else if (slider && typeof num === "number") content = (
    <span className="flex w-full items-center gap-1.5">
      <input type="range" aria-label={"Slider for " + A(r, c)} min={slider.min} max={slider.max} step={slider.step} value={num} onPointerDown={(e) => { e.stopPropagation(); api.sliderStart(r, c); }} onMouseDown={(e) => e.stopPropagation()} onChange={(e) => api.sliderChange(r, c, e.target.value)} className="hm-range min-w-0 flex-1" />
      <span className="shrink-0 text-right text-[12px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">{text}</span>
    </span>
  );
  else content = <span className={(wrap ? "whitespace-normal break-words py-0.5 leading-[1.25] " : "truncate ") + (err ? "text-rose-600 dark:text-rose-400 font-semibold" : "")}>{text}</span>;
  return (
    <td data-r={r} data-c={c} title={tip || undefined} style={style} colSpan={cs > 1 ? cs : undefined} rowSpan={rs > 1 ? rs : undefined}
      className={"relative border-b border-r border-slate-200 dark:border-slate-700/80 px-1.5 text-[13px] leading-none overflow-hidden select-none " + (wrap ? "whitespace-normal align-top " : "whitespace-nowrap ") + fillCls + " " + (tc && TEXT_COLORS[tc] ? TEXT_COLORS[tc] : tbl === "th" ? "text-white" : "text-slate-800 dark:text-slate-100") + (b ? " font-semibold" : "") + (i ? " italic" : "") + (big ? " text-[16px] font-display font-bold" : "")}>
      {cfBar ? <span className="pointer-events-none absolute inset-y-[4px] left-0 rounded-r-sm" style={{ width: (cfBar * 100).toFixed(1) + "%", background: cfBarColor }} /> : null}
      <span className={"relative flex h-full gap-1 " + (wrap ? "items-start pt-1 " : "items-center ") + align}>{content}{tf ? <span data-act="tf" title="Filter and sort" className={"ml-auto shrink-0 cursor-pointer rounded p-[1px] " + (tf === 2 ? "bg-amber-400 text-slate-900" : "text-slate-300 hover:bg-slate-600 hover:text-white")}><Filter size={11} /></span> : null}{dd && !editor ? <span data-act="dd" className="ml-auto shrink-0 cursor-pointer rounded p-[1px] text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700"><ChevronDown size={12} /></span> : null}</span>
      {peer ? <span title={peer.name + (peer.editing ? " is editing" : " is here")} className="absolute right-0 top-0 z-[5] rounded-bl px-1 text-[9px] font-bold leading-[12px] text-white" style={{ background: peer.color }}>{peer.label}{peer.editing ? "…" : ""}</span> : null}
      {cmt ? <span aria-hidden="true" className={"pointer-events-none absolute left-0 top-0 h-0 w-0 border-r-[7px] border-t-[7px] border-r-transparent " + (cmt === 2 ? "border-t-violet-500" : "border-t-slate-400")} /> : null}
      {lock ? <Lock size={9} aria-hidden="true" className="pointer-events-none absolute bottom-[2px] right-[2px] text-slate-400" /> : null}
      {note ? <span aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-0 w-0 border-l-[7px] border-t-[7px] border-l-transparent border-t-amber-500" /> : null}
      {handle ? <span data-act="fill" title="Drag to fill" className="absolute bottom-[-1px] right-[-1px] z-10 h-[8px] w-[8px] cursor-crosshair border border-white bg-amber-600 dark:border-slate-900" /> : null}
    </td>
  );
});

/* ---------- grid ---------- */
const BORDER_C = "#475569";
const Grid = memo(function Grid({ peerMap, sheet, comp, sel, editing, editor, hlMap, xrMap, cfMap, diffMap, hidden, hiddenCols, api, gridRef, scrollRef, onKeyDown, fillPreview, dark, onAddRows, zoom, tableMap, groups, cmtMap, lockMap, valOpts }) {
  const rows = sheet.rows;
  const colW = (c) => sheet.colW[c] || DEFAULT_W; const rowH = (r) => sheet.rowH[r] || DEFAULT_H;
  const visCols = useMemo(() => { const o = []; for (let c = 0; c < sheet.cols; c++) if (!(hiddenCols && hiddenCols.has(c))) o.push(c); return o; }, [sheet.cols, hiddenCols]);
  const totalW = ROWHDR + visCols.reduce((a, c) => a + colW(c), 0);
  const g = { r1: Math.min(sel.ar, sel.fr), r2: Math.max(sel.ar, sel.fr), c1: Math.min(sel.ac, sel.fc), c2: Math.max(sel.ac, sel.fc) };
  const fp = fillPreview;
  const onDown = (e) => { const td = e.target.closest("td[data-r]"); if (!td) return; api.cellMouseDown(+td.dataset.r, +td.dataset.c, e); };
  const onOver = (e) => { if (!(e.buttons & 1)) return; const td = e.target.closest("td[data-r]"); if (!td) return; api.cellMouseOver(+td.dataset.r, +td.dataset.c); };
  const onDbl = (e) => { const td = e.target.closest("td[data-r]"); if (!td) return; api.cellDblClick(+td.dataset.r, +td.dataset.c); };
  const onCtx = (e) => { const td = e.target.closest("td[data-r]"); if (!td) return; e.preventDefault(); api.cellContext(+td.dataset.r, +td.dataset.c, e); };
  const onTouch = (e) => { const t = e.touches[0]; const el = document.elementFromPoint(t.clientX, t.clientY); const td = el && el.closest && el.closest("td[data-r]"); if (td) api.cellTouch(+td.dataset.r, +td.dataset.c); };
  const fr = sheet.freezeRows !== undefined ? sheet.freezeRows : sheet.freezeRow ? 1 : 0;
  const fc = sheet.freezeCols !== undefined ? sheet.freezeCols : sheet.freezeCol ? 1 : 0;
  const [view, setView] = useState({ top: 0, h: 1000 });
  useEffect(() => {
    const el = scrollRef.current; if (!el) return undefined; let raf = 0;
    const on = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; setView((v) => (v.top === el.scrollTop && v.h === el.clientHeight ? v : { top: el.scrollTop, h: el.clientHeight })); }); };
    on(); el.addEventListener("scroll", on, { passive: true }); window.addEventListener("resize", on);
    return () => { el.removeEventListener("scroll", on); window.removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, [scrollRef]);
  const layout = useMemo(() => {
    const vis = []; const tops = []; let y = 0;
    for (let r = 0; r < rows; r++) { if (hidden && hidden.has(r)) continue; vis.push(r); tops.push(y); y += sheet.rowH[r] || DEFAULT_H; }
    return { vis, tops, total: y };
  }, [rows, sheet.rowH, hidden]);
  // frozen offsets
  const frozenTop = new Map(); { let y = COLHDR; for (const r of layout.vis) { if (r >= fr) break; frozenTop.set(r, y); y += rowH(r); } }
  const frozenLeft = new Map(); { let x = ROWHDR; for (const c of visCols) { if (c >= fc) break; frozenLeft.set(c, x); x += colW(c); } }
  const z = zoom || 1;
  const { vis, tops, total } = layout;
  const nFrozen = vis.filter((r) => r < fr).length;
  const frozenH = nFrozen ? tops[nFrozen - 1] + rowH(vis[nFrozen - 1]) : 0;
  const lo = Math.max(0, view.top / z - COLHDR - 500), hi = view.top / z + view.h / z + 500;
  let i0 = nFrozen, i1 = vis.length - 1;
  { let a = nFrozen, b = vis.length - 1; while (a < b) { const m = (a + b) >> 1; if (tops[m] + rowH(vis[m]) < lo) a = m + 1; else b = m; } i0 = Math.max(nFrozen, a); }
  { let a = i0, b = vis.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (tops[m] > hi) b = m - 1; else a = m; } i1 = a; }
  const rendered = new Set(); for (let k = 0; k < nFrozen; k++) rendered.add(vis[k]); for (let k = i0; k <= i1 && k < vis.length; k++) rendered.add(vis[k]);
  // merges: anchor -> spans over rendered rows / visible cols; covered cells skipped
  const mergeInfo = useMemo(() => {
    const anchors = new Map(); const covered = new Map();
    for (const m of sheet.merges || []) { const mg = parseRangeA1(m); if (!mg) continue; anchors.set(A(mg.r1, mg.c1), mg); for (let r = mg.r1; r <= mg.r2; r++) for (let c = mg.c1; c <= mg.c2; c++) if (r !== mg.r1 || c !== mg.c1) covered.set(A(r, c), A(mg.r1, mg.c1)); }
    return { anchors, covered };
  }, [sheet.merges]);
  const groupAt = useMemo(() => { const m = new Map(); (groups || []).forEach((gr, i) => { for (let r = gr.r1; r <= gr.r2; r++) m.set(r, { gr, i, first: r === gr.r1, last: r === gr.r2 }); }); return m; }, [groups]);
  const toggleAt = useMemo(() => { const m = new Map(); (groups || []).forEach((gr, i) => { if (gr.collapsed) m.set(gr.r1 > 0 ? gr.r1 - 1 : gr.r2 + 1, i); }); return m; }, [groups]);
  const renderRow = (r) => {
    const tds = [];
    const rowSel = r >= g.r1 && r <= g.r2;
    const isFr = frozenTop.has(r); const ga = groupAt.get(r); const tg = toggleAt.get(r);
    tds.push(
      <th key="h" data-row={r} onMouseDown={(e) => api.rowHeaderDown(r, e)} style={{ position: "sticky", left: 0, zIndex: isFr ? 34 : 20, top: isFr ? frozenTop.get(r) : undefined, boxShadow: ga ? "inset 3px 0 0 #c39a3e" : undefined }}
        className={"relative border-b border-r border-slate-200 dark:border-slate-700 text-[11px] font-medium tabular-nums select-none " + (rowSel ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200" : "bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400")}>
        {ga && ga.first ? <button type="button" aria-label="Collapse group" onMouseDown={(e) => { e.stopPropagation(); api.toggleGroup(ga.i); }} className="absolute left-[3px] top-1/2 z-10 flex h-3.5 w-3.5 -translate-y-1/2 items-center justify-center rounded-sm border border-amber-500 bg-white text-[10px] leading-none text-amber-700 dark:bg-slate-900">−</button> : null}
        {tg !== undefined ? <button type="button" aria-label="Expand group" onMouseDown={(e) => { e.stopPropagation(); api.toggleGroup(tg); }} className="absolute left-[3px] top-1/2 z-10 flex h-3.5 w-3.5 -translate-y-1/2 items-center justify-center rounded-sm border border-amber-500 bg-amber-500 text-[10px] leading-none text-white">+</button> : null}
        {r + 1}
        <span onMouseDown={(e) => { e.stopPropagation(); api.rowResizeStart(r, e); }} onDoubleClick={(e) => { e.stopPropagation(); api.autoFitRow(r); }} className="absolute bottom-[-3px] left-0 right-0 z-10 h-[6px] cursor-row-resize" />
      </th>
    );
    for (const c of visCols) {
      const addr = A(r, c);
      const cov = mergeInfo.covered.get(addr);
      if (cov) { const ap = parseA1(cov); if (rendered.has(ap.r) && !(hidden && hidden.has(ap.r))) continue; }
      const mg = mergeInfo.anchors.get(addr);
      let cs = 1, rs = 1; if (mg) { cs = 0; for (let cc = mg.c1; cc <= mg.c2; cc++) if (!(hiddenCols && hiddenCols.has(cc))) cs++; rs = 0; for (let rr = mg.r1; rr <= mg.r2; rr++) if (rendered.has(rr)) rs++; }
      const cell = sheet.cells[addr]; const s = (cell && cell.s) || {};
      const val = comp.values.get(addr); const v = val === undefined ? null : val;
      const raw = cell ? cell.v : undefined;
      let fmt = s.fmt; if (!fmt && typeof raw === "string" && DATE_FN_RE.test(raw)) fmt = "date";
      let text, nfColor = null; if (isSpark(v)) text = ""; else if (s.nf) { const fcx = formatCustom(v, s.nf); text = fcx.t; nfColor = fcx.color; } else text = formatValue(v, fmt, s.dec);
      const inSel = rowSel && c >= g.c1 && c <= g.c2;
      let selMask = 0; if (inSel) selMask = 1 | (r === g.r1 ? 2 : 0) | (c === g.c2 ? 4 : 0) | (r === g.r2 ? 8 : 0) | (c === g.c1 ? 16 : 0);
      const isActive = r === sel.ar && c === sel.ac;
      let hl = hlMap && hlMap.get(addr);
      if (fp && r >= fp.r1 && r <= fp.r2 && c >= fp.c1 && c <= fp.c2) hl = { color: "#64748b", mask: (r === fp.r1 ? 2 : 0) | (c === fp.c2 ? 4 : 0) | (r === fp.r2 ? 8 : 0) | (c === fp.c1 ? 16 : 0) };
      const cf = cfMap && cfMap.get(addr); const df = diffMap && diffMap.get(addr); const nt = sheet.notes && sheet.notes[addr];
      const stickyTop = frozenTop.has(r) ? frozenTop.get(r) : null; const stickyLeft = frozenLeft.has(c) ? frozenLeft.get(c) : null;
      const type = s.type || (sheet.sliders && sheet.sliders[addr] ? "slider" : null);
      const isEditing = editing && editing.r === r && editing.c === c;
      const tb = tableMap ? tableMap.get(addr) : null;
      const bord = (s.bt || 0) | ((s.br || 0) << 2) | ((s.bb || 0) << 4) | ((s.bl || 0) << 6);
      const cm = cmtMap ? cmtMap.get(addr) : null;
      const hasDd = !!(valOpts ? valOpts(addr) : sheet.validation && sheet.validation[addr]);
      tds.push(
        <Cell key={c} r={r} c={c} w={mg ? 0 : colW(c)} api={api} cs={cs} rs={rs}
          text={text} al={s.al || (mg ? "c" : null)} b={!!s.b || (tb && tb.k === "th")} i={!!s.i} tc={nfColor || s.c || null} fill={s.bg || null} big={s.size === "lg"}
          type={type === "slider" ? null : type} slider={type === "slider" ? sheet.sliders[addr] : null}
          num={typeof v === "number" ? v : null} bool={v === true || (typeof v === "string" && v.toUpperCase() === "TRUE")}
          spark={isSpark(v) ? v.spark : null} sparkKind={isSpark(v) ? v.kind : null}
          cfBg={cf ? cf.bg || null : null} cfBar={cf ? cf.bar || 0 : 0} cfBarColor={cf ? cf.barColor || null : null}
          selMask={selMask} active={isActive} hlColor={hl ? hl.color : null} hlMask={hl ? hl.mask : 0}
          xr={xrMap ? xrMap.get(addr) || null : null} diff={df ? df.kind : null}
          peer={peerMap ? peerMap.get(addr) || null : null} note={!!nt} cmt={cm ? (cm.open ? 2 : 1) : 0} lock={lockMap ? !!lockMap.get(addr) : false}
          tip={df ? `${df.kind === "add" ? "Added" : df.kind === "clear" ? "Cleared" : "Edited"}\nBefore: ${df.before === "" ? "(blank)" : df.before}\nNow: ${df.after === "" ? "(blank)" : df.after}` : isErr(v) && v.msg ? v.err + " — " + v.msg : nt ? "Note: " + nt.t : cm ? cm.tip : null}
          dd={hasDd} handle={r === g.r2 && c === g.c2 && !editing}
          editor={isEditing ? editor : null} err={isErr(v)} bord={bord} wrap={!!s.wrap}
          tbl={tb && !s.bg ? tb.k : null} tf={tb && tb.k === "th" ? (tb.filtered ? 2 : 1) : 0}
          stickyTop={stickyTop} stickyLeft={stickyLeft} z={stickyTop !== null && stickyLeft !== null ? 32 : stickyTop !== null ? 26 : 18} />
      );
    }
    return <tr key={r} style={{ height: rowH(r) }}>{tds}</tr>;
  };
  const span = visCols.length + 1;
  const body = [];
  for (let k = 0; k < nFrozen; k++) body.push(renderRow(vis[k]));
  const topGap = vis.length && i0 < vis.length ? tops[i0] - frozenH : 0;
  if (topGap > 0) body.push(<tr key="gap-top" aria-hidden="true" style={{ height: topGap }}><td colSpan={span} style={{ padding: 0, border: 0 }} /></tr>);
  for (let k = i0; k <= i1 && k < vis.length; k++) body.push(renderRow(vis[k]));
  const botGap = vis.length && i1 < vis.length ? total - (tops[i1] + rowH(vis[i1])) : 0;
  if (botGap > 0) body.push(<tr key="gap-bot" aria-hidden="true" style={{ height: botGap }}><td colSpan={span} style={{ padding: 0, border: 0 }} /></tr>);
  return (
    <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-auto bg-white dark:bg-slate-900 hm-scroll" onKeyDown={onKeyDown}>
      <div ref={gridRef} tabIndex={0} className="outline-none" aria-label="Spreadsheet grid" style={z !== 1 ? { zoom: z } : undefined}>
        <table className="border-separate" style={{ borderSpacing: 0, tableLayout: "fixed", width: totalW }}>
          <colgroup><col style={{ width: ROWHDR }} />{visCols.map((c) => <col key={c} style={{ width: colW(c) }} />)}</colgroup>
          <thead>
            <tr style={{ height: COLHDR }}>
              <th onMouseDown={() => api.selectAll()} style={{ position: "sticky", top: 0, left: 0, zIndex: 40 }} className="border-b border-r border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950" title="Select all" />
              {visCols.map((c, idx) => {
                const colSel = c >= g.c1 && c <= g.c2; const isFc = frozenLeft.has(c); const hiddenBefore = idx > 0 && visCols[idx - 1] !== c - 1;
                return (
                  <th key={c} onMouseDown={(e) => api.colHeaderDown(c, e)} style={{ position: "sticky", top: 0, zIndex: isFc ? 38 : 30, left: isFc ? frozenLeft.get(c) : undefined, boxShadow: hiddenBefore ? "inset 2px 0 0 #c39a3e" : undefined }}
                    title={hiddenBefore ? "Hidden columns before " + colName(c) + " — right-click to unhide" : undefined}
                    className={"relative border-b border-r border-slate-200 dark:border-slate-700 text-[11px] font-semibold select-none " + (colSel ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200" : "bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400") + (sheet.filter && sheet.filter.c === c ? " underline decoration-amber-500 decoration-2" : "")}>
                    {colName(c)}
                    <span onMouseDown={(e) => { e.stopPropagation(); api.colResizeStart(c, e); }} onDoubleClick={(e) => { e.stopPropagation(); api.autoFit(c); }} className="absolute right-[-3px] top-0 z-10 h-full w-[6px] cursor-col-resize" title="Drag to resize, double-click to fit" />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody onMouseDown={onDown} onMouseOver={onOver} onDoubleClick={onDbl} onContextMenu={onCtx} onTouchStart={onTouch}>{body}</tbody>
        </table>
        <div className="flex h-14 items-center pl-14"><button type="button" onClick={onAddRows} className="rounded-md border border-dashed border-slate-300 px-3 py-1 text-[12px] font-semibold text-slate-500 hover:border-amber-500 hover:text-amber-700 dark:border-slate-700 dark:text-slate-400">+ Add 1,000 rows <span className="font-normal text-slate-400">({rows.toLocaleString("en-IN")} now)</span></button></div>
      </div>
    </div>
  );
});

/* ---------- small UI kit ---------- */
function IconBtn({ icon: Ic, label, onClick, active, disabled, children, className = "", kbd, tone }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label + (kbd ? " (" + kbd + ")" : "")} aria-label={label} aria-pressed={active === undefined ? undefined : !!active}
      className={"inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium transition-colors disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500 " +
        (active ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:ring-amber-500/40" : tone === "gold" ? "bg-amber-600 text-white hover:bg-amber-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white") + " " + className}>
      {Ic ? <Ic size={16} strokeWidth={2} /> : null}{children}
    </button>
  );
}
const Divider = () => <span className="mx-1 h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" />;
function Modal({ title, icon: Ic, onClose, children, width = "max-w-lg", footer }) {
  useEffect(() => { const k = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }; window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true); }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-950/40 px-4 pt-[9vh] backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className={"w-full " + width + " overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"}>
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          {Ic ? <Ic size={17} className="text-amber-600 dark:text-amber-400" /> : null}
          <h2 className="font-display text-[15px] font-bold text-slate-900 dark:text-white">{title}</h2>
          <button type="button" onClick={onClose} className="ml-auto rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800" aria-label="Close"><X size={16} /></button>
        </div>
        <div className="max-h-[70vh] overflow-auto px-4 py-4 text-[13px] text-slate-700 dark:text-slate-200">{children}</div>
        {footer ? <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-950/50">{footer}</div> : null}
      </div>
    </div>
  );
}
const Btn = ({ children, onClick, primary, danger, disabled, className = "", type = "button", title }) => (
  <button type={type} onClick={onClick} disabled={disabled} title={title}
    className={"inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-[12.5px] font-semibold transition-colors disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-500 " +
      (primary ? "bg-slate-900 text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400" : danger ? "bg-rose-600 text-white hover:bg-rose-700" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700") + " " + className}>
    {children}
  </button>
);
const Field = ({ label, children, hint }) => (<label className="block"><span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</span>{children}{hint ? <span className="mt-1 block text-[11.5px] text-slate-500 dark:text-slate-400">{hint}</span> : null}</label>);
const inputCls = "h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-[13px] text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/25 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
const selectCls = inputCls + " pr-6";

function Menu({ x, y, items, onClose }) {
  const ref = useRef(null); const [pos, setPos] = useState({ x, y });
  useEffect(() => {
    const el = ref.current; if (el) { const r = el.getBoundingClientRect(); setPos({ x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) }); }
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("mousedown", close, true); window.addEventListener("keydown", key, true); window.addEventListener("blur", onClose);
    return () => { window.removeEventListener("mousedown", close, true); window.removeEventListener("keydown", key, true); window.removeEventListener("blur", onClose); };
  }, [x, y, onClose]);
  return (
    <div ref={ref} role="menu" className="fixed z-[90] min-w-[230px] max-h-[80vh] overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900" style={{ left: pos.x, top: pos.y }}>
      {items.filter(Boolean).map((it, i) => it === "-" ? <div key={i} className="my-1 h-px bg-slate-200 dark:bg-slate-700" /> :
        it.header ? <div key={i} className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">{it.header}</div> :
          <button key={i} type="button" role="menuitem" disabled={it.disabled} onClick={() => { onClose(); it.run(); }}
            className="flex w-full items-center gap-2.5 px-3 py-[6px] text-left text-[13px] text-slate-700 hover:bg-amber-50 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800">
            {it.icon ? <it.icon size={14} className={it.accent ? "text-amber-600 dark:text-amber-400" : "text-slate-400"} /> : <span className="w-[14px]" />}
            <span className="flex-1">{it.label}</span>{it.kbd ? <span className="text-[11px] text-slate-400">{it.kbd}</span> : null}
          </button>)}
    </div>
  );
}

/* ---------- chart view ---------- */
const CHART_PALETTE = ["#c39a3e", "#334155", "#0f766e", "#b45309", "#6366f1", "#be123c", "#0284c7"];
function ChartView({ data, chart, dark, height = 220 }) {
  if (!data || !data.rows.length || !data.series.length) return <div className="flex h-24 items-center justify-center text-[12px] text-slate-500">Select a range with labels and numbers.</div>;
  const series = data.series.filter((s) => !chart.show || chart.show.includes(s.name));
  const vis = series.length ? series : data.series.slice(0, 1);
  const axis = dark ? "#94a3b8" : "#64748b"; const grid = dark ? "#1e293b" : "#eef2f6";
  const fmt = (v, s) => (typeof v === "number" ? (s && s.fmt === "pct" ? formatValue(v, "pct") : s && s.fmt === "inr" ? fmtLakh(v) : Math.abs(v) >= 1e5 ? fmtLakh(v).replace("₹", "") : formatValue(v)) : v);
  const tick = (v) => fmt(v, vis[0]);
  const tt = { contentStyle: { background: dark ? "#0f172a" : "#fff", border: "1px solid " + (dark ? "#334155" : "#e2e8f0"), borderRadius: 8, fontSize: 12, color: dark ? "#e2e8f0" : "#0f172a" }, formatter: (v, n) => [fmt(v, data.series.find((s) => s.name === n)), n] };
  const common = { data: data.rows, margin: { top: 8, right: 12, bottom: 4, left: 4 } };
  const xa = <XAxis dataKey="label" tick={{ fill: axis, fontSize: 11 }} tickLine={false} axisLine={{ stroke: grid }} interval="preserveStartEnd" />;
  const ya = <YAxis tick={{ fill: axis, fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={tick} width={58} />;
  const cg = <CartesianGrid stroke={grid} vertical={false} />;
  const leg = vis.length > 1 ? <Legend wrapperStyle={{ fontSize: 11, color: axis }} /> : null;
  let el;
  if (chart.type === "line") el = <LineChart {...common}>{cg}{xa}{ya}<Tooltip {...tt} />{leg}{vis.map((s, i) => <Line key={s.name} type="monotone" dataKey={s.name} stroke={CHART_PALETTE[i % 7]} strokeWidth={2.2} dot={{ r: 2.5 }} activeDot={{ r: 4 }} isAnimationActive={false} />)}</LineChart>;
  else if (chart.type === "area") el = <AreaChart {...common}>{cg}{xa}{ya}<Tooltip {...tt} />{leg}{vis.map((s, i) => <Area key={s.name} type="monotone" dataKey={s.name} stroke={CHART_PALETTE[i % 7]} fill={CHART_PALETTE[i % 7]} fillOpacity={0.18} strokeWidth={2} isAnimationActive={false} />)}</AreaChart>;
  else if (chart.type === "pie" || chart.type === "donut") { const s = vis[0]; const rows = data.rows.filter((r) => typeof r[s.name] === "number" && r[s.name] > 0); el = <PieChart><Tooltip {...tt} /><Legend wrapperStyle={{ fontSize: 11, color: axis }} /><Pie data={rows} dataKey={s.name} nameKey="label" innerRadius={chart.type === "donut" ? "52%" : 0} outerRadius="80%" paddingAngle={chart.type === "donut" ? 2 : 0} stroke={dark ? "#0f172a" : "#fff"} isAnimationActive={false}>{rows.map((_, i) => <PieCell key={i} fill={CHART_PALETTE[i % 7]} />)}</Pie></PieChart>; }
  else if (chart.type === "scatter") { const sx = vis[0], sy = vis[1] || data.series.find((s) => s.name !== sx.name) || sx; const pts = data.rows.map((r) => ({ x: r[sx.name], y: r[sy.name], label: r.label })).filter((p) => typeof p.x === "number" && typeof p.y === "number"); el = <ScatterChart margin={common.margin}><CartesianGrid stroke={grid} /><XAxis type="number" dataKey="x" name={sx.name} tick={{ fill: axis, fontSize: 11 }} tickFormatter={(v) => fmt(v, sx)} /><YAxis type="number" dataKey="y" name={sy.name} tick={{ fill: axis, fontSize: 11 }} tickFormatter={(v) => fmt(v, sy)} width={58} /><ZAxis range={[60, 60]} /><Tooltip {...tt} formatter={(v, n) => [fmt(v, n === sx.name ? sx : sy), n]} /><Scatter data={pts} fill={CHART_PALETTE[0]} isAnimationActive={false} /></ScatterChart>; }
  else if (chart.type === "combo") { const [first, ...rest] = vis; el = <ComposedChart {...common}>{cg}{xa}<YAxis yAxisId="l" tick={{ fill: axis, fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v) => fmt(v, first)} width={58} />{rest.length ? <YAxis yAxisId="r" orientation="right" tick={{ fill: axis, fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v) => fmt(v, rest[0])} width={52} /> : null}<Tooltip {...tt} /><Legend wrapperStyle={{ fontSize: 11, color: axis }} /><Bar yAxisId="l" dataKey={first.name} fill={CHART_PALETTE[0]} radius={[3, 3, 0, 0]} maxBarSize={38} isAnimationActive={false} />{rest.map((s, i) => <Line key={s.name} yAxisId="r" type="monotone" dataKey={s.name} stroke={CHART_PALETTE[(i + 1) % 7]} strokeWidth={2.2} dot={{ r: 2.5 }} isAnimationActive={false} />)}</ComposedChart>; }
  else if (chart.type === "waterfall") {
    const s = vis[0]; let run = 0; const rows = data.rows.map((r) => { const v = typeof r[s.name] === "number" ? r[s.name] : 0; const isTotal = /total|net|closing|end/i.test(r.label); const base = isTotal ? 0 : v >= 0 ? run : run + v; const out = { label: r.label, base: Math.max(0, base), up: !isTotal && v >= 0 ? v : 0, down: !isTotal && v < 0 ? -v : 0, total: isTotal ? v : 0, raw: v }; run = isTotal ? v : run + v; return out; });
    el = <BarChart data={rows} margin={common.margin}>{cg}{xa}{ya}<Tooltip {...tt} formatter={(v, n, p) => (n === "base" ? [null, null] : [fmt(p.payload.raw, s), n === "up" ? "Increase" : n === "down" ? "Decrease" : "Total"])} /><Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} /><Bar dataKey="up" stackId="w" fill="#059669" isAnimationActive={false} /><Bar dataKey="down" stackId="w" fill="#e11d48" isAnimationActive={false} /><Bar dataKey="total" stackId="w" fill={CHART_PALETTE[1]} radius={[3, 3, 0, 0]} isAnimationActive={false} /></BarChart>;
  }
  else if (chart.type === "pareto") { const s = vis[0]; const sorted = data.rows.filter((r) => typeof r[s.name] === "number").sort((a, b) => b[s.name] - a[s.name]); const tot = sorted.reduce((a, r) => a + r[s.name], 0) || 1; let cum = 0; const rows = sorted.map((r) => { cum += r[s.name]; return { label: r.label, [s.name]: r[s.name], "Cumulative %": cum / tot }; }); el = <ComposedChart data={rows} margin={common.margin}>{cg}{xa}<YAxis yAxisId="l" tick={{ fill: axis, fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v) => fmt(v, s)} width={58} /><YAxis yAxisId="r" orientation="right" domain={[0, 1]} tick={{ fill: axis, fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v) => Math.round(v * 100) + "%"} width={40} /><Tooltip {...tt} formatter={(v, n) => [n === "Cumulative %" ? formatValue(v, "pct", 1) : fmt(v, s), n]} /><Bar yAxisId="l" dataKey={s.name} fill={CHART_PALETTE[0]} radius={[3, 3, 0, 0]} isAnimationActive={false} /><Line yAxisId="r" type="monotone" dataKey="Cumulative %" stroke={CHART_PALETTE[1]} strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} /><ReferenceLine yAxisId="r" y={0.8} stroke="#e11d48" strokeDasharray="4 3" /></ComposedChart>; }
  else if (chart.type === "histogram") { const s = vis[0]; const nums = data.rows.map((r) => r[s.name]).filter((v) => typeof v === "number"); if (!nums.length) return <div className="flex h-24 items-center justify-center text-[12px] text-slate-500">No numbers to bin.</div>; const mn = Math.min(...nums), mx = Math.max(...nums); const k = Math.max(4, Math.min(20, Math.ceil(Math.sqrt(nums.length)))); const w = (mx - mn) / k || 1; const bins = Array.from({ length: k }, (_, i) => ({ label: fmt(mn + i * w, s) + "–" + fmt(mn + (i + 1) * w, s), Count: 0 })); nums.forEach((v) => { bins[Math.min(k - 1, Math.floor((v - mn) / w))].Count++; }); el = <BarChart data={bins} margin={common.margin}>{cg}<XAxis dataKey="label" tick={{ fill: axis, fontSize: 10 }} tickLine={false} axisLine={{ stroke: grid }} interval="preserveStartEnd" /><YAxis allowDecimals={false} tick={{ fill: axis, fontSize: 11 }} tickLine={false} axisLine={false} width={36} /><Tooltip {...tt} formatter={(v) => [v, "Count"]} /><Bar dataKey="Count" fill={CHART_PALETTE[0]} isAnimationActive={false} /></BarChart>; }
  else if (chart.type === "treemap") { const s = vis[0]; const rows = data.rows.filter((r) => typeof r[s.name] === "number" && r[s.name] > 0).map((r, i) => ({ name: r.label, size: r[s.name], fill: CHART_PALETTE[i % 7] })); el = <Treemap data={rows} dataKey="size" nameKey="name" stroke={dark ? "#0f172a" : "#fff"} isAnimationActive={false} content={({ x, y, width, height, name, fill, size }) => (<g><rect x={x} y={y} width={width} height={height} fill={fill} stroke={dark ? "#0f172a" : "#fff"} />{width > 60 && height > 28 ? <><text x={x + 6} y={y + 16} fill="#fff" fontSize={11} fontWeight={600}>{String(name).slice(0, Math.floor(width / 7))}</text><text x={x + 6} y={y + 30} fill="#fff" fontSize={10} opacity={0.85}>{fmt(size, s)}</text></> : null}</g>)}><Tooltip {...tt} formatter={(v) => [fmt(v, s), s.name]} /></Treemap>; }
  else if (chart.type === "funnel") { const s = vis[0]; const rows = data.rows.filter((r) => typeof r[s.name] === "number").map((r, i) => ({ name: r.label, value: r[s.name], fill: CHART_PALETTE[i % 7] })); el = <FunnelChart><Tooltip {...tt} formatter={(v) => [fmt(v, s), s.name]} /><Funnel dataKey="value" data={rows} isAnimationActive={false}><LabelList position="right" fill={axis} stroke="none" dataKey="name" fontSize={11} /></Funnel></FunnelChart>; }
  else el = <BarChart {...common}>{cg}{xa}{ya}<Tooltip {...tt} cursor={{ fill: dark ? "rgba(148,163,184,0.08)" : "rgba(15,23,42,0.04)" }} />{leg}{vis.map((s, i) => <Bar key={s.name} dataKey={s.name} fill={CHART_PALETTE[i % 7]} radius={[3, 3, 0, 0]} maxBarSize={38} isAnimationActive={false} />)}</BarChart>;
  return <div style={{ height }} className="w-full"><ResponsiveContainer width="100%" height="100%">{el}</ResponsiveContainer></div>;
}
const CHART_TYPES = [["bar", "Bar", BarChart3], ["line", "Line", LineIcon], ["area", "Area", AreaIcon], ["combo", "Combo bar + line (2 axes)", Layers], ["waterfall", "Waterfall", Rows3], ["pareto", "Pareto", Sigma], ["histogram", "Histogram", Columns3], ["pie", "Pie", PieIcon], ["donut", "Donut", CircleDot], ["treemap", "Treemap", LayoutGrid], ["funnel", "Funnel", Filter], ["scatter", "Scatter", ScatterIcon]];

/* ---------- team badge (connection + who is here) ---------- */
function TeamBadge({ team, whoName }) {
  const [open, setOpen] = useState(false);
  const people = []; const seen = new Set();
  for (const p of team.peers) { const id = p.by || (p.presence && p.presence.uid) || p.peer; if (seen.has(id)) continue; seen.add(id); people.push({ id, name: whoName(p.by || (p.presence && p.presence.uid)), color: (p.presence && p.presence.who && p.presence.who.c) || "#7c3aed", where: p.presence && p.presence.a }); }
  const label = team.mode === "live" ? (team.canWrite ? (team.pending ? "Saving…" : "Live") : "View only") : team.mode === "empty" ? "Not shared" : team.mode === "connecting" ? "Connecting…" : team.mode === "slow" ? "Offline" : "This device";
  const tone = team.mode === "live" ? (team.canWrite ? "text-emerald-700 dark:text-emerald-400" : "text-sky-700 dark:text-sky-400") : team.mode === "empty" ? "text-amber-700 dark:text-amber-400" : "text-slate-500";
  const tip = team.mode === "live" ? "Team workspace: everyone who opens this page sees the same data, live." : team.mode === "local" ? "Saved in this browser only. Open the page in claude.ai to use the team workspace." : team.mode === "empty" ? "Nobody has shared a workbook to the team workspace yet." : team.mode === "slow" ? "The team workspace can't be reached right now." : "Connecting to the team workspace…";
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} title={tip} aria-label={"Team: " + label} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">
        {team.mode === "live" || team.mode === "empty" ? <Wifi size={14} className={tone} /> : <WifiOff size={14} className="text-slate-400" />}
        <span className={"hidden lg:inline " + tone}>{label}</span>
        {people.length ? <span className="flex -space-x-1.5">{people.slice(0, 4).map((p) => <span key={p.id} className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white ring-2 ring-white dark:ring-slate-950" style={{ background: p.color }}>{p.name === "Someone" ? "?" : p.name.split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase()}</span>)}{people.length > 4 ? <span className="inline-flex h-5 items-center rounded-full bg-slate-200 px-1 text-[9px] font-bold text-slate-700 ring-2 ring-white dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-950">+{people.length - 4}</span> : null}</span> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-9 z-[70] w-64 rounded-lg border border-slate-200 bg-white p-3 text-[12.5px] shadow-xl dark:border-slate-700 dark:bg-slate-900" onMouseLeave={() => setOpen(false)}>
          <div className={"font-semibold " + tone}>{label}</div>
          <p className="mt-1 text-slate-500 dark:text-slate-400">{tip}</p>
          <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-800">
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Here now</div>
            <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-500" /> You</div>
            {people.map((p) => <div key={p.id} className="mt-1 flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: p.color }} /><span className="flex-1 truncate">{p.name}</span>{p.where ? <span className="font-mono text-[11px] text-slate-400">{p.where}</span> : null}</div>)}
            {!people.length ? <div className="mt-1 text-slate-400">Nobody else right now.</div> : null}
          </div>
        </div>) : null}
    </div>
  );
}
