/* =====================================================================
 * Section 6b: Notion-style workspace — views (board, calendar, timeline,
 * gallery), row pages, forms, automations, AI autofill
 * ===================================================================== */
const titleColOf = (tbl) => { const c0 = tbl.colInfo[0]; if (c0 && c0.header && !c0.numeric && !/\bid\b|code/i.test(c0.header)) return 0; return tbl.labelCol ? tbl.labelCol.c : 0; };
const VIEW_TYPES = [["board", "Board", Kanban], ["calendar", "Calendar", CalendarDays], ["timeline", "Timeline", GanttChart], ["gallery", "Gallery", LayoutGrid]];
const VIEW_ICON = { grid: Table2, board: Kanban, calendar: CalendarDays, timeline: GanttChart, gallery: LayoutGrid };
const cellStyleOf = (sheet, r, c) => ((sheet.cells[A(r, c)] || {}).s || {});
const cellDisp = (sheet, values, r, c) => { const v = values.get(A(r, c)); const raw = (sheet.cells[A(r, c)] || {}).v; const s = cellStyleOf(sheet, r, c); return formatValue(v ?? null, s.fmt || (typeof raw === "string" && DATE_FN_RE.test(raw) ? "date" : undefined), s.dec); };
const pageKey = (sheet, values, r) => { const v = values.get(A(r, 0)); const t = v === undefined || v === null ? "" : toStr(v).trim(); return t ? "k:" + t : "r:" + r; };
const dateOf = (values, r, c) => { if (c === undefined || c === null || c < 0) return null; const v = values.get(A(r, c)); if (v === undefined || v === null || v === "") return null; const d = toDate(v); return isErr(d) ? null : d; };
const colKind = (sheet, tbl, c) => {
  const r = tbl.rows[0] ? tbl.rows[0].r : 1; const s = cellStyleOf(sheet, r, c); const raw = (sheet.cells[A(r, c)] || {}).v;
  if (isFormula(raw)) return "formula"; if (s.type === "checkbox") return "checkbox"; if (s.type === "status" || (sheet.validation || {})[A(r, c)]) return "select"; if (s.fmt === "date") return "date";
  if (tbl.colInfo[c] && tbl.colInfo[c].numeric) return "number"; return "text";
};
function inferView(type, sheet, tbl) {
  const cols = tbl.colInfo.filter((x) => x.header);
  const kind = (c) => colKind(sheet, tbl, c);
  const title = titleColOf(tbl);
  const select = cols.find((x) => kind(x.c) === "select" && /status|stage/i.test(x.header)) || cols.find((x) => kind(x.c) === "select");
  const dates = cols.filter((x) => kind(x.c) === "date");
  const due = dates.find((x) => /due|end|date|check.?out/i.test(x.header)) || dates[dates.length - 1];
  const start = dates.find((x) => /start|from|check.?in/i.test(x.header)) || dates[0];
  const fields = cols.filter((x) => x.c !== title).slice(0, 4).map((x) => x.c);
  const base = { id: "v_" + uid(), type, name: VIEW_TYPES.find((v) => v[0] === type)[1], title, fields };
  if (type === "board") return { ...base, groupBy: select ? select.c : (cols.find((x) => !x.numeric && x.c !== title) || { c: -1 }).c };
  if (type === "calendar") return { ...base, date: due ? due.c : -1 };
  if (type === "timeline") return { ...base, start: start ? start.c : -1, end: due ? due.c : -1, colorBy: select ? select.c : -1 };
  return base;
}
const TONE_DOT = (t) => { const s = statusTone(t); return s.includes("emerald") ? "bg-emerald-500" : s.includes("amber") ? "bg-amber-500" : s.includes("rose") ? "bg-rose-500" : "bg-slate-400"; };

/* ---------- view bar ---------- */
function ViewBar({ sheet, onSelect, onAdd, onEdit, onForm, onAutomate, onAI, autoCount }) {
  const views = sheet.views || []; const active = sheet.activeView || "grid";
  const [menu, setMenu] = useState(null);
  return (
    <div className="hm-gutter flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white py-1 dark:border-slate-800 dark:bg-slate-950 hm-scroll" role="tablist" aria-label="Views">
      {[{ id: "grid", type: "grid", name: "Grid" }, ...views].map((v) => { const Ic = VIEW_ICON[v.type] || Table2; const on = active === v.id; return (
        <button key={v.id} type="button" role="tab" aria-selected={on} onClick={() => onSelect(v.id)} onDoubleClick={() => v.id !== "grid" && onEdit(v)}
          className={"inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-semibold " + (on ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200" : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800")}>
          <Ic size={14} />{v.name}
          {on && v.id !== "grid" ? <span role="button" aria-label={"Edit view " + v.name} onClick={(e) => { e.stopPropagation(); onEdit(v); }} className="-mr-1 rounded p-0.5 opacity-60 hover:opacity-100"><Settings2 size={12} /></span> : null}
        </button>); })}
      <button type="button" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4 }); }} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[12.5px] font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"><Plus size={14} /> View</button>
      <span className="ml-auto" />
      <IconBtn icon={ClipboardList} label="New entry (form)" onClick={onForm}><span className="hidden md:inline">New entry</span></IconBtn>
      <IconBtn icon={Workflow} label="Automations" onClick={onAutomate}><span className="hidden md:inline">Automations</span>{autoCount ? <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">{autoCount}</span> : null}</IconBtn>
      <IconBtn icon={Sparkles} label="AI autofill a column" onClick={onAI}><span className="hidden md:inline">AI autofill</span></IconBtn>
      {menu ? <Menu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[{ header: "Add a view of this sheet" }, ...VIEW_TYPES.map(([t, l, Ic]) => ({ label: l, icon: Ic, run: () => onAdd(t) }))]} /> : null}
    </div>
  );
}

/* ---------- card ---------- */
function Card({ sheet, values, view, r, onOpen, draggable, onDragStart, compact }) {
  const title = cellDisp(sheet, values, r, view.title ?? 0) || "Untitled";
  const hasPage = !!(sheet.pages || {})[pageKey(sheet, values, r)];
  return (
    <div role="button" tabIndex={0} draggable={draggable} onDragStart={onDragStart} onClick={() => onOpen(r)} onKeyDown={(e) => { if (e.key === "Enter") onOpen(r); }}
      className="group cursor-pointer rounded-lg border border-slate-200 bg-white p-2.5 text-left shadow-sm hover:border-amber-400 hover:shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-amber-500">
      <div className="flex items-start gap-1.5"><span className="min-w-0 flex-1 text-[13px] font-semibold leading-snug text-slate-900 dark:text-white">{title}</span>{hasPage ? <FileText size={13} className="mt-0.5 shrink-0 text-amber-600" /> : null}</div>
      {!compact ? <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1">
        {(view.fields || []).filter((c) => c !== view.title && c !== view.groupBy).map((c) => {
          const s = cellStyleOf(sheet, r, c); const v = values.get(A(r, c)); const t = cellDisp(sheet, values, r, c);
          if (s.type === "checkbox") return <span key={c} className="inline-flex items-center gap-1 text-[11.5px] text-slate-500">{v === true ? <Check size={12} className="text-emerald-600" /> : <span className="inline-block h-2.5 w-2.5 rounded-sm border border-slate-400" />}{toStr(values.get(A(0, c)))}</span>;
          if (!t) return null;
          if (s.type === "status") return <span key={c} className={"rounded-full px-1.5 py-[1px] text-[10.5px] font-semibold " + statusTone(t)}>{t}</span>;
          return <span key={c} className="text-[11.5px] text-slate-500 dark:text-slate-400"><span className="text-slate-400 dark:text-slate-500">{toStr(values.get(A(0, c))).replace(/\s*\(.*?\)/g, "")}: </span><span className="font-medium text-slate-700 dark:text-slate-200">{t}</span></span>;
        })}
      </div> : null}
    </div>
  );
}

/* ---------- board ---------- */
function BoardView({ sheet, values, tbl, view, onOpen, onMove, onNew }) {
  const [over, setOver] = useState(null);
  const g = view.groupBy;
  if (g === undefined || g < 0 || !tbl.colInfo[g]) return <EmptyView text="Pick a column to group by in this view's settings." />;
  const firstR = tbl.rows[0] ? tbl.rows[0].r : 1;
  const opts = (sheet.validation || {})[A(firstR, g)] || [];
  const order = [...opts]; const groups = new Map(); order.forEach((o) => groups.set(o, []));
  for (const row of tbl.rows) { const t = cellDisp(sheet, values, row.r, g); const key = t || "(No value)"; const hit = order.find((o) => o.toLowerCase() === key.toLowerCase()) || key; if (!groups.has(hit)) groups.set(hit, []); groups.get(hit).push(row.r); }
  return (
    <div className="flex h-full min-h-0 gap-3 overflow-x-auto p-3 hm-scroll">
      {[...groups.entries()].map(([k, rs]) => (
        <div key={k} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); const r = +e.dataTransfer.getData("text/hm-row"); if (r) onMove(r, g, k === "(No value)" ? "" : k); }}
          className={"flex w-[272px] shrink-0 flex-col rounded-xl p-2 " + (over === k ? "bg-amber-100/70 dark:bg-amber-500/10" : "bg-slate-100/80 dark:bg-slate-800/50")}>
          <div className="mb-2 flex items-center gap-2 px-1"><span className={"h-2 w-2 rounded-full " + TONE_DOT(k)} /><span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-200">{k}</span><span className="text-[11.5px] text-slate-400">{rs.length}</span></div>
          <div className="min-h-[40px] flex-1 space-y-2 overflow-y-auto hm-scroll">{rs.map((r) => <Card key={r} sheet={sheet} values={values} view={view} r={r} onOpen={onOpen} draggable onDragStart={(e) => { e.dataTransfer.setData("text/hm-row", String(r)); e.dataTransfer.effectAllowed = "move"; }} />)}</div>
          <button type="button" onClick={() => onNew({ [g]: k === "(No value)" ? "" : k })} className="mt-2 flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-semibold text-slate-500 hover:bg-white hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-white"><Plus size={13} /> New</button>
        </div>
      ))}
    </div>
  );
}
const EmptyView = ({ text }) => <div className="flex h-full items-center justify-center p-6 text-center text-[13px] text-slate-500">{text}</div>;

/* ---------- calendar ---------- */
function CalendarView({ sheet, values, tbl, view, onOpen, onMoveDate, onNew }) {
  const dc = view.date;
  const today = serialFromDate(new Date());
  const firstWithDate = tbl.rows.map((row) => dateOf(values, row.r, dc)).find((d) => d !== null);
  const [cursor, setCursor] = useState(() => { const t = ymd(today); return { y: t.y, m: t.m }; });
  const [over, setOver] = useState(null);
  if (dc === undefined || dc < 0) return <EmptyView text="Pick a date column in this view's settings." />;
  const first = utcSerial(cursor.y, cursor.m, 1); const startW = ymd(first).w; const gridStart = first - ((startW + 6) % 7);
  const byDay = new Map(); for (const row of tbl.rows) { const d = dateOf(values, row.r, dc); if (d === null) continue; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(row.r); }
  const undated = tbl.rows.filter((row) => dateOf(values, row.r, dc) === null).length;
  const shift = (k) => setCursor((c) => { const m = c.m + k; return { y: c.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 }; });
  const days = Array.from({ length: 42 }, (_, i) => gridStart + i);
  return (
    <div className="flex h-full min-h-0 flex-col p-3">
      <div className="mb-2 flex items-center gap-2">
        <h3 className="font-display text-[16px] font-bold text-slate-900 dark:text-white">{["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][cursor.m]} {cursor.y}</h3>
        <IconBtn icon={ChevronLeft} label="Previous month" onClick={() => shift(-1)} /><IconBtn icon={ChevronRight} label="Next month" onClick={() => shift(1)} />
        <Btn onClick={() => { const t = ymd(today); setCursor({ y: t.y, m: t.m }); }}>Today</Btn>
        {firstWithDate !== undefined && firstWithDate !== null ? null : <span className="text-[12px] text-slate-500">No dated rows yet.</span>}
        {undated ? <span className="ml-auto text-[11.5px] text-slate-400">{undated} without a date</span> : null}
      </div>
      <div className="grid grid-cols-7 border-l border-t border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-700">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="border-b border-r border-slate-200 px-2 py-1 dark:border-slate-700">{d}</div>)}</div>
      <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6 overflow-auto border-l border-slate-200 dark:border-slate-700 hm-scroll">
        {days.map((d) => { const t = ymd(d); const inMonth = t.m === cursor.m; const rs = byDay.get(d) || []; return (
          <div key={d} onDragOver={(e) => { e.preventDefault(); setOver(d); }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); const r = +e.dataTransfer.getData("text/hm-row"); if (r) onMoveDate(r, dc, d); }}
            onDoubleClick={() => onNew({ [dc]: String(d) })}
            className={"group relative min-h-[84px] border-b border-r border-slate-200 p-1 dark:border-slate-700 " + (over === d ? "bg-amber-50 dark:bg-amber-500/10" : inMonth ? "bg-white dark:bg-slate-900" : "bg-slate-50 dark:bg-slate-950")}>
            <div className="flex items-center"><span className={"inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums " + (d === today ? "bg-amber-600 text-white" : inMonth ? "text-slate-600 dark:text-slate-300" : "text-slate-300 dark:text-slate-600")}>{t.d}</span>
              <button type="button" aria-label={"New entry on " + fmtDate(d)} onClick={() => onNew({ [dc]: String(d) })} className="ml-auto hidden rounded p-0.5 text-slate-400 hover:bg-slate-100 group-hover:block dark:hover:bg-slate-800"><Plus size={12} /></button></div>
            <div className="mt-0.5 space-y-1">{rs.slice(0, 4).map((r) => { const st = view.fields && view.fields.map((c) => cellStyleOf(sheet, r, c)).findIndex((s) => s.type === "status"); const statusCol = st >= 0 ? view.fields[st] : -1; return (
              <div key={r} role="button" tabIndex={0} draggable onDragStart={(e) => e.dataTransfer.setData("text/hm-row", String(r))} onClick={() => onOpen(r)} onKeyDown={(e) => e.key === "Enter" && onOpen(r)}
                className="flex cursor-pointer items-center gap-1 truncate rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11.5px] font-medium text-slate-800 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                {statusCol >= 0 ? <span className={"h-1.5 w-1.5 shrink-0 rounded-full " + TONE_DOT(cellDisp(sheet, values, r, statusCol))} /> : null}<span className="truncate">{cellDisp(sheet, values, r, view.title ?? 0) || "Untitled"}</span>
              </div>); })}
              {rs.length > 4 ? <div className="px-1 text-[11px] text-slate-400">+{rs.length - 4} more</div> : null}</div>
          </div>); })}
      </div>
    </div>
  );
}

/* ---------- timeline ---------- */
function TimelineView({ sheet, values, tbl, view, onOpen }) {
  const sc = view.start, ec = view.end;
  if ((sc === undefined || sc < 0) && (ec === undefined || ec < 0)) return <EmptyView text="Pick start and end date columns in this view's settings." />;
  const items = tbl.rows.map((row) => { let s = dateOf(values, row.r, sc); let e = dateOf(values, row.r, ec); if (s === null) s = e; if (e === null) e = s; if (s === null) return null; if (e < s) [s, e] = [e, s]; return { r: row.r, s, e }; }).filter(Boolean);
  if (!items.length) return <EmptyView text="No rows have dates in the chosen columns." />;
  const today = serialFromDate(new Date());
  const min = Math.min(...items.map((x) => x.s), today) - 3, max = Math.max(...items.map((x) => x.e), today) + 4; const span = max - min + 1;
  const dayW = Math.max(18, Math.min(42, Math.floor(900 / span))); const W = span * dayW; const LABEL = 240;
  const months = []; for (let d = min; d <= max; d++) { const t = ymd(d); if (t.d === 1 || (d === min && (daysIn(t.y, t.m) - t.d + 1) * dayW > 80)) months.push({ d, label: MONTHS[t.m] + " " + t.y }); }
  const color = (r) => { if (view.colorBy === undefined || view.colorBy < 0) return "bg-amber-500"; return TONE_DOT(cellDisp(sheet, values, r, view.colorBy)); };
  return (
    <div className="h-full overflow-auto p-3 hm-scroll">
      <div style={{ width: LABEL + W }} className="relative">
        <div className="sticky top-0 z-10 flex bg-white dark:bg-slate-900" style={{ height: 40 }}>
          <div style={{ width: LABEL }} className="sticky left-0 z-20 shrink-0 border-b border-slate-200 bg-white px-2 pt-5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-700 dark:bg-slate-900">{toStr(values.get(A(0, view.title ?? 0)))}</div>
          <div className="relative border-b border-slate-200 dark:border-slate-700" style={{ width: W }}>
            {months.map((m) => <div key={m.d} className="absolute top-1 text-[11.5px] font-semibold text-slate-600 dark:text-slate-300" style={{ left: (m.d - min) * dayW + 4 }}>{m.label}</div>)}
            {Array.from({ length: span }, (_, i) => { const t = ymd(min + i); return <div key={i} className={"absolute bottom-0.5 text-center text-[10px] tabular-nums " + (t.w === 0 || t.w === 6 ? "text-slate-300 dark:text-slate-600" : "text-slate-400")} style={{ left: i * dayW, width: dayW }}>{dayW >= 22 || t.d % 2 === 1 ? t.d : ""}</div>; })}
          </div>
        </div>
        <div className="pointer-events-none absolute bottom-0 top-10 z-[5] w-[2px] bg-rose-500/70" style={{ left: LABEL + (today - min) * dayW + dayW / 2 }} title="Today" />
        {items.map((it) => (
          <div key={it.r} className="flex items-center border-b border-slate-100 dark:border-slate-800" style={{ height: 34 }}>
            <button type="button" onClick={() => onOpen(it.r)} style={{ width: LABEL }} className="sticky left-0 z-[6] h-full shrink-0 truncate bg-white px-2 text-left text-[12.5px] font-medium text-slate-800 hover:text-amber-700 dark:bg-slate-900 dark:text-slate-100">{cellDisp(sheet, values, it.r, view.title ?? 0) || "Untitled"}</button>
            <div className="relative h-full" style={{ width: W }}>
              <button type="button" onClick={() => onOpen(it.r)} title={fmtDate(it.s) + " → " + fmtDate(it.e)} className={"absolute top-[7px] flex h-5 items-center overflow-hidden rounded-md px-1.5 text-[11px] font-semibold text-white shadow-sm hover:brightness-110 " + color(it.r)} style={{ left: (it.s - min) * dayW + 1, width: Math.max(dayW - 2, (it.e - it.s + 1) * dayW - 2) }}>
                <span className="truncate">{(view.fields || []).filter((c) => c !== view.title).map((c) => cellDisp(sheet, values, it.r, c)).filter(Boolean).join(" · ")}</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- gallery ---------- */
function GalleryView({ sheet, values, tbl, view, onOpen, onNew }) {
  return (
    <div className="h-full overflow-auto p-3 hm-scroll">
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))" }}>
        {tbl.rows.map((row) => <Card key={row.r} sheet={sheet} values={values} view={view} r={row.r} onOpen={onOpen} />)}
        <button type="button" onClick={() => onNew({})} className="flex min-h-[90px] items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-200 text-[12.5px] font-semibold text-slate-400 hover:border-amber-400 hover:text-amber-700 dark:border-slate-700"><Plus size={14} /> New</button>
      </div>
    </div>
  );
}

/* ---------- view settings ---------- */
function ViewConfigModal({ sheet, tbl, view, onSave, onDelete, onClose }) {
  const [v, setV] = useState(view);
  const cols = tbl ? tbl.colInfo.filter((x) => x.header) : [];
  const pick = (key, label, filter) => (
    <Field label={label}><select id={"vc-" + key} className={selectCls} value={v[key] ?? -1} onChange={(e) => setV({ ...v, [key]: +e.target.value })}><option value={-1}>(none)</option>{cols.filter(filter || (() => true)).map((x) => <option key={x.c} value={x.c}>{x.header}</option>)}</select></Field>
  );
  return (
    <Modal title="View settings" icon={Settings2} onClose={onClose} footer={<><Btn danger onClick={() => { onDelete(view.id); onClose(); }}>Delete view</Btn><Btn primary onClick={() => { onSave(v); onClose(); }}>Save</Btn></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name"><input id="vc-name" className={inputCls} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="Layout"><select id="vc-type" className={selectCls} value={v.type} onChange={(e) => setV({ ...inferView(e.target.value, sheet, tbl), id: v.id, name: v.name })}>{VIEW_TYPES.map(([t, l]) => <option key={t} value={t}>{l}</option>)}</select></Field>
        {pick("title", "Card title")}
        {v.type === "board" ? pick("groupBy", "Group by") : null}
        {v.type === "calendar" ? pick("date", "Date column") : null}
        {v.type === "timeline" ? <>{pick("start", "Start date")}{pick("end", "End date")}{pick("colorBy", "Colour by")}</> : null}
      </div>
      <div className="mt-3"><div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Shown on cards</div>
        <div className="flex flex-wrap gap-1.5">{cols.map((x) => { const on = (v.fields || []).includes(x.c); return <button key={x.c} type="button" onClick={() => setV({ ...v, fields: on ? v.fields.filter((c) => c !== x.c) : [...(v.fields || []), x.c] })} className={"rounded-full px-2 py-0.5 text-[12px] " + (on ? "bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950" : "bg-slate-100 text-slate-500 dark:bg-slate-800")}>{x.header}</button>; })}</div>
      </div>
    </Modal>
  );
}

/* ---------- property editor (pages + forms) ---------- */
function PropInput({ sheet, tbl, c, r, value, onChange, idp, lazy }) {
  const kind = colKind(sheet, tbl, c); const firstR = tbl.rows[0] ? tbl.rows[0].r : 1;
  const opts = (sheet.validation || {})[A(r ?? firstR, c)] || (sheet.validation || {})[A(firstR, c)];
  if (kind === "formula") return <div className="flex h-8 items-center gap-1.5 px-1 text-[13px] text-slate-700 dark:text-slate-200"><span className="font-serif text-[12px] italic text-slate-400">fx</span>{value}</div>;
  if (kind === "checkbox") return <button type="button" id={idp} onClick={() => onChange(value === "TRUE" ? "FALSE" : "TRUE")} className={"inline-flex h-5 w-5 items-center justify-center rounded border " + (value === "TRUE" ? "border-amber-600 bg-amber-600 text-white" : "border-slate-400")} aria-pressed={value === "TRUE"}>{value === "TRUE" ? <Check size={13} strokeWidth={3} /> : null}</button>;
  if (opts) return <select id={idp} className={selectCls} value={value} onChange={(e) => onChange(e.target.value)}><option value="">—</option>{opts.map((o) => <option key={o} value={o}>{o}</option>)}</select>;
  if (kind === "date") { const d = value ? parseDateText(value) ?? (typeof parseLiteral(value) === "number" ? parseLiteral(value) : null) : null; const iso = d !== null ? (() => { const t = ymd(d); return t.y + "-" + String(t.m + 1).padStart(2, "0") + "-" + String(t.d).padStart(2, "0"); })() : ""; return <input id={idp} type="date" className={inputCls} value={iso} onChange={(e) => onChange(e.target.value)} />; }
  if (lazy) return <input key={idp + "|" + value} id={idp} className={inputCls} defaultValue={value} inputMode={kind === "number" ? "decimal" : undefined} onBlur={(e) => { if (e.target.value !== value) onChange(e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.currentTarget.value = value; e.currentTarget.blur(); } }} />;
  return <input id={idp} className={inputCls} value={value} inputMode={kind === "number" ? "decimal" : undefined} onChange={(e) => onChange(e.target.value)} />;
}
const rawForEdit = (sheet, values, r, c) => { const cell = sheet.cells[A(r, c)]; if (!cell) return ""; if (isFormula(cell.v)) return cellDisp(sheet, values, r, c); const v = values.get(A(r, c)); if (typeof v === "boolean") return v ? "TRUE" : "FALSE"; return String(cell.v ?? ""); };

/* ---------- page body (markdown-lite blocks) ---------- */
function inlineMd(text) {
  const parts = []; const re = /\*\*(.+?)\*\*/g; let last = 0; let m; let k = 0;
  while ((m = re.exec(text))) { if (m.index > last) parts.push(text.slice(last, m.index)); parts.push(<strong key={k++}>{m[1]}</strong>); last = m.index + m[0].length; }
  if (last < text.length) parts.push(text.slice(last)); return parts;
}
function PageBody({ body, onToggle }) {
  const lines = String(body || "").split("\n");
  if (!body) return <p className="text-[13px] text-slate-400">Empty page. Click Edit to write notes, a plan or a checklist.</p>;
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200">
      {lines.map((ln, i) => {
        if (/^###?\s/.test(ln)) return <h4 key={i} className="pt-2 font-display text-[14.5px] font-bold text-slate-900 dark:text-white">{inlineMd(ln.replace(/^#+\s/, ""))}</h4>;
        if (/^#\s/.test(ln)) return <h3 key={i} className="pt-2 font-display text-[17px] font-extrabold text-slate-900 dark:text-white">{inlineMd(ln.slice(2))}</h3>;
        const todo = /^\[( |x|X)\]\s?(.*)$/.exec(ln);
        if (todo) { const done = todo[1].toLowerCase() === "x"; return <label key={i} className="flex cursor-pointer items-start gap-2"><input type="checkbox" checked={done} onChange={() => onToggle(i)} className="mt-1 accent-amber-600" /><span className={done ? "text-slate-400 line-through" : ""}>{inlineMd(todo[2])}</span></label>; }
        if (/^[-*]\s/.test(ln)) return <div key={i} className="flex gap-2 pl-1"><span className="text-amber-600">•</span><span>{inlineMd(ln.slice(2))}</span></div>;
        if (/^>\s?/.test(ln)) return <blockquote key={i} className="border-l-2 border-amber-500 bg-amber-50/60 px-3 py-1 text-slate-600 dark:bg-amber-500/10 dark:text-slate-300">{inlineMd(ln.replace(/^>\s?/, ""))}</blockquote>;
        if (!ln.trim()) return <div key={i} className="h-1" />;
        return <p key={i}>{inlineMd(ln)}</p>;
      })}
    </div>
  );
}

/* ---------- row page (side peek) ---------- */
function RowPage({ sheet, values, tbl, r, onClose, onSetCell, onSaveBody, onJump, onPrev, onNext }) {
  const key = pageKey(sheet, values, r); const page = (sheet.pages || {})[key];
  const [editing, setEditing] = useState(false); const [draft, setDraft] = useState(page ? page.body : "");
  useEffect(() => { setDraft(page ? page.body : ""); setEditing(false); }, [key]); // eslint-disable-line
  useEffect(() => { const k = (e) => { if (e.key === "Escape" && !editing) onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [editing, onClose]);
  const titleC = titleColOf(tbl);
  const props = tbl.colInfo.filter((x) => x.header && x.c !== titleC);
  const toggle = (i) => { const lines = (page ? page.body : "").split("\n"); lines[i] = lines[i].replace(/^\[( |x|X)\]/, (m) => (m.toLowerCase() === "[x]" ? "[ ]" : "[x]")); onSaveBody(key, lines.join("\n")); };
  const todos = (page ? page.body : "").split("\n").filter((l) => /^\[( |x|X)\]/.test(l)); const doneN = todos.filter((l) => /^\[(x|X)\]/.test(l)).length;
  return (
    <div className="fixed inset-y-0 right-0 z-[70] flex w-full max-w-[560px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900" role="dialog" aria-label="Row page">
      <div className="flex items-center gap-1 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <IconBtn icon={ChevronLeft} label="Previous row" onClick={onPrev} /><IconBtn icon={ChevronRight} label="Next row" onClick={onNext} />
        <span className="ml-1 text-[11.5px] text-slate-400">{sheet.name} · row {r + 1}</span>
        <IconBtn icon={ExternalLink} label="Show in grid" onClick={() => onJump(r)} className="ml-auto" />
        <IconBtn icon={X} label="Close page" onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-6 py-5 hm-scroll">
        <input key={"t" + r + "|" + rawForEdit(sheet, values, r, titleC)} id="page-title" aria-label="Title" defaultValue={rawForEdit(sheet, values, r, titleC)} onBlur={(e) => { if (e.target.value !== rawForEdit(sheet, values, r, titleC)) onSetCell(r, titleC, e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className="w-full bg-transparent font-display text-[24px] font-extrabold leading-tight tracking-tight text-slate-900 outline-none dark:text-white" />
        <div className="mt-4 space-y-1.5">
          {props.map((x) => (
            <div key={x.c} className="grid grid-cols-[140px_minmax(0,1fr)] items-center gap-2">
              <label htmlFor={"pp-" + x.c} className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">{x.header}</label>
              <PropInput lazy sheet={sheet} tbl={tbl} c={x.c} r={r} idp={"pp-" + x.c} value={rawForEdit(sheet, values, r, x.c)} onChange={(v) => onSetCell(r, x.c, v)} />
            </div>
          ))}
        </div>
        <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="mb-2 flex items-center gap-2"><FileText size={15} className="text-amber-600" /><span className="text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">Page</span>{todos.length ? <span className="text-[11.5px] text-slate-400">{doneN}/{todos.length} done</span> : null}
            <div className="ml-auto">{editing ? <Btn primary onClick={() => { onSaveBody(key, draft); setEditing(false); }}><Check size={13} /> Done</Btn> : <Btn onClick={() => setEditing(true)}><Pencil size={13} /> Edit</Btn>}</div></div>
          {editing ? (<>
            <textarea id="page-body" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onSaveBody(key, draft); setEditing(false); } }} rows={14} className="w-full rounded-md border border-slate-300 bg-white p-3 font-mono text-[12.5px] leading-relaxed text-slate-800 outline-none focus:border-amber-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100" />
            <div className="mt-1 text-[11.5px] text-slate-500"># Heading · ## Subheading · - bullet · [ ] to-do · [x] done · &gt; callout · **bold**</div>
          </>) : <PageBody body={page ? page.body : ""} onToggle={toggle} />}
        </div>
      </div>
    </div>
  );
}

/* ---------- form ---------- */
function FormModal({ sheet, values, tbl, preset, onSubmit, onClose }) {
  const cols = tbl.colInfo.filter((x) => x.header && colKind(sheet, tbl, x.c) !== "formula");
  const [vals, setVals] = useState(() => { const o = {}; cols.forEach((x) => { o[x.c] = preset && preset[x.c] !== undefined ? (colKind(sheet, tbl, x.c) === "date" && /^\d+$/.test(preset[x.c]) ? (() => { const t = ymd(+preset[x.c]); return t.y + "-" + String(t.m + 1).padStart(2, "0") + "-" + String(t.d).padStart(2, "0"); })() : preset[x.c]) : colKind(sheet, tbl, x.c) === "checkbox" ? "FALSE" : ""; }); return o; });
  const titleC = titleColOf(tbl);
  const ok = String(vals[titleC] || "").trim() !== "";
  return (
    <Modal title={"New entry · " + sheet.name} icon={ClipboardList} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn primary disabled={!ok} onClick={() => { onSubmit(vals); onClose(); }}><Plus size={14} /> Add row</Btn></>}>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) { onSubmit(vals); onClose(); } }} className="space-y-2.5">
        {cols.map((x, i) => (
          <div key={x.c} className="grid grid-cols-[150px_minmax(0,1fr)] items-center gap-2">
            <label htmlFor={"fm-" + x.c} className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300">{x.header}{x.c === titleC ? <span className="text-rose-500"> *</span> : null}</label>
            <PropInput sheet={sheet} tbl={tbl} c={x.c} idp={"fm-" + x.c} value={vals[x.c] ?? ""} onChange={(v) => setVals((o) => ({ ...o, [x.c]: v }))} />
          </div>
        ))}
        <button type="submit" className="hidden" aria-hidden="true" />
      </form>
      <p className="mt-3 text-[11.5px] text-slate-500">Formula columns are filled in automatically from the row above.</p>
    </Modal>
  );
}

/* ---------- automations ---------- */
const AUTO_OPS = [["becomes", "changes to"], ["changes", "changes at all"], ["checked", "is ticked"]];
const AUTO_ACTIONS = [["set", "Set a column to…"], ["note", "Add a note to the row"], ["notify", "Show a notification"]];
function AutomationsModal({ sheet, tbl, onSave, onClose }) {
  const [list, setList] = useState(() => JSON.parse(JSON.stringify(sheet.automations || [])));
  const cols = tbl ? tbl.colInfo.filter((x) => x.header) : [];
  const hdr = (c) => (cols.find((x) => x.c === c) || {}).header || colName(c);
  const upd = (i, fn) => setList((l) => l.map((a, j) => (j === i ? fn(JSON.parse(JSON.stringify(a))) : a)));
  const add = () => setList((l) => [...l, { id: uid(), on: true, when: { c: (cols[0] || { c: 0 }).c, op: "becomes", value: "" }, then: [{ type: "notify", value: "Updated" }] }]);
  return (
    <Modal title={"Automations · " + sheet.name} icon={Workflow} width="max-w-2xl" onClose={onClose} footer={<><Btn onClick={add}><Plus size={14} /> Add automation</Btn><Btn primary onClick={() => { onSave(list); onClose(); }}>Save</Btn></>}>
      <p className="mb-3 text-[12.5px] text-slate-500">Runs when someone edits a cell in this sheet, including from boards, pages and forms. Use <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">today</code> as a value to stamp the date.</p>
      {!list.length ? <p className="text-[13px] text-slate-500">No automations yet.</p> : null}
      <div className="space-y-3">{list.map((a, i) => (
        <div key={a.id} className={"rounded-lg border p-3 " + (a.on ? "border-slate-200 dark:border-slate-700" : "border-dashed border-slate-300 opacity-60 dark:border-slate-700")}>
          <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
            <Zap size={14} className="text-amber-600" /><span className="font-semibold">When</span>
            <select aria-label="Trigger column" className={selectCls + " !h-7 !w-auto"} value={a.when.c} onChange={(e) => upd(i, (x) => { x.when.c = +e.target.value; return x; })}>{cols.map((x) => <option key={x.c} value={x.c}>{x.header}</option>)}</select>
            <select aria-label="Trigger condition" className={selectCls + " !h-7 !w-auto"} value={a.when.op} onChange={(e) => upd(i, (x) => { x.when.op = e.target.value; return x; })}>{AUTO_OPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            {a.when.op === "becomes" ? <input aria-label="Trigger value" className={inputCls + " !h-7 !w-36"} value={a.when.value} onChange={(e) => upd(i, (x) => { x.when.value = e.target.value; return x; })} placeholder="e.g. Done" /> : null}
            <label className="ml-auto inline-flex items-center gap-1 text-[12px]"><input type="checkbox" checked={a.on} onChange={(e) => upd(i, (x) => { x.on = e.target.checked; return x; })} /> On</label>
            <button type="button" aria-label="Delete automation" onClick={() => setList((l) => l.filter((_, j) => j !== i))} className="text-slate-400 hover:text-rose-600"><Trash2 size={14} /></button>
          </div>
          <div className="mt-2 space-y-1.5 border-l-2 border-amber-300 pl-3 dark:border-amber-700">{a.then.map((t, k) => (
            <div key={k} className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-semibold">Then</span>
              <select aria-label="Action" className={selectCls + " !h-7 !w-auto"} value={t.type} onChange={(e) => upd(i, (x) => { x.then[k].type = e.target.value; return x; })}>{AUTO_ACTIONS.map(([kk, l]) => <option key={kk} value={kk}>{l}</option>)}</select>
              {t.type === "set" ? <select aria-label="Target column" className={selectCls + " !h-7 !w-auto"} value={t.c ?? cols[0].c} onChange={(e) => upd(i, (x) => { x.then[k].c = +e.target.value; return x; })}>{cols.map((x) => <option key={x.c} value={x.c}>{x.header}</option>)}</select> : null}
              <input aria-label="Action value" className={inputCls + " !h-7 !w-44"} value={t.value || ""} onChange={(e) => upd(i, (x) => { x.then[k].value = e.target.value; return x; })} placeholder={t.type === "set" ? "TRUE, today, text…" : "Message"} />
              <button type="button" aria-label="Remove action" onClick={() => upd(i, (x) => { x.then.splice(k, 1); return x; })} className="text-slate-400 hover:text-rose-600"><X size={13} /></button>
            </div>))}
            <button type="button" onClick={() => upd(i, (x) => { x.then.push({ type: "set", c: cols[0] ? cols[0].c : 0, value: "" }); return x; })} className="text-[12px] font-semibold text-amber-700 hover:underline dark:text-amber-400">+ Add action</button>
          </div>
          <div className="mt-2 text-[11.5px] text-slate-500">When <b>{hdr(a.when.c)}</b> {AUTO_OPS.find((o) => o[0] === a.when.op)[1]}{a.when.op === "becomes" ? " “" + a.when.value + "”" : ""}: {a.then.map((t) => (t.type === "set" ? `set ${hdr(t.c)} to ${t.value || "(blank)"}` : t.type === "note" ? "add a note" : "notify")).join(", ")}.</div>
        </div>))}</div>
    </Modal>
  );
}
/* Evaluate automations for a set of cell changes; returns extra patch, notes and messages */
function runAutomationRules(sheet, changes) {
  const extra = {}; const notes = {}; const msgs = [];
  const todayIso = (() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();
  for (const au of sheet.automations || []) {
    if (!au.on) continue;
    for (const ch of changes) {
      if (ch.c !== au.when.c || ch.r === 0) continue;
      const after = String(ch.after ?? "").trim(); const before = String(ch.before ?? "").trim();
      const hit = au.when.op === "changes" ? after !== before : au.when.op === "checked" ? /^true$/i.test(after) && !/^true$/i.test(before) : after.toLowerCase() === String(au.when.value || "").trim().toLowerCase() && after.toLowerCase() !== before.toLowerCase();
      if (!hit) continue;
      for (const t of au.then) {
        if (t.type === "set" && t.c !== undefined) { const v = String(t.value || "").toLowerCase() === "today" ? todayIso : String(t.value ?? ""); const cur = sheet.cells[A(ch.r, t.c)]; const n = normalizeTyped(v, cur && cur.s); extra[A(ch.r, t.c)] = { v: n.v, s: n.s }; }
        else if (t.type === "note") notes[A(ch.r, au.when.c)] = { t: t.value || "Automation ran", ts: Date.now() };
        else if (t.type === "notify") msgs.push(t.value || "Automation ran");
      }
    }
  }
  return { extra, notes, msgs };
}

/* ---------- AI autofill ---------- */
function AIFillModal({ sheet, values, tbl, onApply, onClose }) {
  const cols = tbl ? tbl.colInfo.filter((x) => x.header) : [];
  const [target, setTarget] = useState(-1); const [newName, setNewName] = useState("AI suggestion");
  const [instr, setInstr] = useState("One short, specific revenue action for this row (max 12 words).");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [preview, setPreview] = useState(null);
  const run = async () => {
    setBusy(true); setErr(""); setPreview(null);
    try {
      const sample = await getCap("sample");
      if (!sample) { setErr("AI autofill needs Claude, which this view can't reach. Open the artifact in claude.ai, signed in, and allow Claude when asked."); setBusy(false); return; }
      const use = cols.filter((x) => x.c !== target).slice(0, 14);
      const lines = [["row", ...use.map((x) => x.header)].join("\t"), ...tbl.rows.slice(0, 200).map((row) => [row.r + 1, ...use.map((x) => { const v = values.get(A(row.r, x.c)); return v === undefined || v === null || isSpark(v) ? "" : cellDisp(sheet, values, row.r, x.c); })].join("\t"))];
      const prompt = `You fill one column of a spreadsheet for Hospitality Minds, an Indian hotel revenue-management firm.\nInstruction for each row: ${instr}\n\nRows (tab separated, first column is the sheet row number):\n${lines.join("\n")}\n\nReply with ONLY JSON: {"values":[{"row":<row number>,"value":"<text>"}]} with one entry per row above. Keep each value short and plain text.`;
      const res = await sample(prompt, { modelTier: "default", cache: false });
      const m = /\{[\s\S]*\}/.exec(res && res.text || ""); const obj = m ? JSON.parse(m[0]) : null;
      if (!obj || !Array.isArray(obj.values)) throw new Error("Claude's reply was not in the expected format. Try again.");
      setPreview(obj.values.filter((x) => typeof x.row === "number" && x.row > 1).slice(0, 200));
    } catch (e) { setErr(e && e.code === "not_granted" ? "Claude access was declined for this page." : e && e.code === "rate_limited" ? "Too many requests just now. Wait a minute and try again." : (e && e.message) || "AI autofill failed."); }
    setBusy(false);
  };
  return (
    <Modal title="AI autofill" icon={Sparkles} width="max-w-xl" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn onClick={run} disabled={busy || !instr.trim()}><Sparkles size={14} /> {busy ? "Asking Claude…" : preview ? "Run again" : "Generate"}</Btn><Btn primary disabled={!preview || !preview.length} onClick={() => { onApply(target, newName, preview); onClose(); }}><Check size={14} /> Fill {preview ? preview.length : ""} rows</Btn></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Write into"><select id="ai-target" className={selectCls} value={target} onChange={(e) => setTarget(+e.target.value)}><option value={-1}>New column</option>{cols.map((x) => <option key={x.c} value={x.c}>{x.header}</option>)}</select></Field>
        {target === -1 ? <Field label="New column name"><input id="ai-newname" className={inputCls} value={newName} onChange={(e) => setNewName(e.target.value)} /></Field> : <div />}
      </div>
      <div className="mt-3"><Field label="Instruction for each row" hint="Claude sees the other columns of each row. Examples: 'Summarise the risk in 8 words', 'Classify as Urgent / Normal', 'Translate the task to Hindi'."><textarea id="ai-instr" rows={3} className={inputCls + " h-auto py-2"} value={instr} onChange={(e) => setInstr(e.target.value)} /></Field></div>
      {err ? <div className="mt-3 flex items-start gap-2 rounded-md bg-rose-50 p-2.5 text-[12.5px] text-rose-800 dark:bg-rose-900/30 dark:text-rose-300"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{err}</div> : null}
      {preview ? <div className="mt-3 max-h-56 overflow-auto rounded-md border border-slate-200 dark:border-slate-700 hm-scroll">{preview.map((x, i) => <div key={i} className="flex gap-2 border-b border-slate-100 px-2.5 py-1.5 text-[12.5px] last:border-0 dark:border-slate-800"><span className="w-10 shrink-0 tabular-nums text-slate-400">{x.row}</span><span className="min-w-0 flex-1">{String(x.value)}</span></div>)}</div> : null}
    </Modal>
  );
}
