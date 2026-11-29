/* =====================================================================
 * Section 3: command catalogue, Hinglish aliases, fuzzy search, local NLP,
 * insights, KPI extraction, audit, CF evaluation, import/export.
 * ===================================================================== */

/* ---------- command catalogue ---------- */
const ACTIONS = [
  // functions
  { id: "fn:SUM", group: "Formulas", label: "SUM — total of selection", kw: ["sum", "total", "add", "autosum"], hi: ["jodo", "total karo", "yog", "hisab", "kul", "joda", "sum karo", "jod", "जोड़ो", "योग", "कुल", "बेरीज"] },
  { id: "fn:AVERAGE", group: "Formulas", label: "AVERAGE — mean of selection", kw: ["average", "mean", "avg"], hi: ["ausat", "average nikalo", "madhyam", "औसत", "सरासरी"] },
  { id: "fn:COUNT", group: "Formulas", label: "COUNT — count numbers", kw: ["count", "how many", "number of"], hi: ["gino", "ginti", "kitne", "गिनो", "गिनती", "मोजा"] },
  { id: "fn:MAX", group: "Formulas", label: "MAX — largest value", kw: ["max", "maximum", "highest", "largest"], hi: ["sabse bada", "sabse zyada", "sabse jyada", "सबसे बड़ा", "सर्वात मोठा"] },
  { id: "fn:MIN", group: "Formulas", label: "MIN — smallest value", kw: ["min", "minimum", "lowest", "smallest"], hi: ["sabse chhota", "sabse kam", "सबसे छोटा", "सर्वात लहान"] },
  { id: "fn:MEDIAN", group: "Formulas", label: "MEDIAN — middle value", kw: ["median", "middle"], hi: ["beech ka", "madhyika"] },
  { id: "fn:XLOOKUP", group: "Formulas", label: "XLOOKUP — find a value in a table", kw: ["xlookup", "lookup", "find value", "vlookup", "search table"], hi: ["dhundo", "khojo", "talaash", "dhoondo", "ढूंढो", "खोजो", "शोधा"] },
  { id: "fn:COUNTIF", group: "Formulas", label: "COUNTIF — count matching", kw: ["countif", "count if", "count where"], hi: ["sharat se gino", "kitne hai jaha"] },
  { id: "fn:SUMIFS", group: "Formulas", label: "SUMIFS — total with conditions", kw: ["sumifs", "sumif", "sum where", "conditional sum"], hi: ["jaha total", "sharat wala total"] },
  { id: "fn:IF", group: "Formulas", label: "IF — condition", kw: ["if", "condition", "logic"], hi: ["agar", "yadi", "अगर"] },
  { id: "fn:UNIQUE", group: "Formulas", label: "UNIQUE — distinct list (spills)", kw: ["unique", "distinct"], hi: ["alag alag naam", "ek baar"] },
  { id: "fn:FILTER", group: "Formulas", label: "FILTER — rows that match (spills)", kw: ["filter formula", "filter rows"], hi: ["chhaano"] },
  { id: "fn:SORT", group: "Formulas", label: "SORT — sorted copy (spills)", kw: ["sort formula", "sorted list"], hi: ["kram wali list"] },
  { id: "fn:SPARKLINE", group: "Formulas", label: "SPARKLINE — in-cell trend line", kw: ["sparkline", "trend", "mini chart"], hi: ["chhota graph", "trend dikhao"] },
  { id: "fn:PMT", group: "Formulas", label: "PMT — loan EMI", kw: ["pmt", "emi", "loan payment"], hi: ["emi nikalo", "kist"] },
  // hospitality
  { id: "hm:revpar", group: "Hospitality", label: "RevPAR = ARR × Occupancy %", kw: ["revpar", "revenue per available room"], hi: ["revpar nikalo"] },
  { id: "hm:arr", group: "Hospitality", label: "ARR = Room Revenue ÷ Room Nights", kw: ["arr", "average room rate"], hi: ["arr nikalo", "kamre ka rate"] },
  { id: "hm:adr", group: "Hospitality", label: "ADR = Room Revenue ÷ Room Nights", kw: ["adr", "average daily rate"], hi: ["adr nikalo"] },
  { id: "hm:occ", group: "Hospitality", label: "Occupancy % = Room Nights ÷ (Rooms × Days)", kw: ["occ", "occupancy"], hi: ["occupancy nikalo", "kitne kamre bhare"] },
  { id: "hm:ota", group: "Hospitality", label: "OTA Commission = Gross × OTA Share × OTACommission", kw: ["ota", "commission", "booking com", "agoda", "mmt"], hi: ["ota kharcha", "commission nikalo"] },
  { id: "hm:roomnights", group: "Hospitality", label: "Room Nights = Rooms × Occupancy × Days", kw: ["room nights", "roomnights", "rn"], hi: ["kamra raatein"] },
  // format & clean
  { id: "fmt:inr", group: "Format", label: "₹ Indian format (12,34,567)", kw: ["rupee", "inr", "indian currency"], hi: ["rupee", "rupaye", "paisa", "lakh", "crore", "rupay", "रुपये", "पैसा", "लाख", "करोड़"] },
  { id: "fmt:lakh", group: "Format", label: "₹ Lakh / Crore short (₹1.23 Cr)", kw: ["lakh crore short", "compact rupee"], hi: ["lakh mein dikhao", "crore mein dikhao"] },
  { id: "fmt:usd", group: "Format", label: "$ US Dollar format", kw: ["dollar", "usd"], hi: ["dollar mein"] },
  { id: "fmt:date", group: "Format", label: "Date format (29-Nov-2026)", kw: ["date", "date format", "calendar"], hi: ["tareekh", "taarikh", "din", "तारीख", "दिनांक"] },
  { id: "fmt:pct", group: "Format", label: "% Percent format", kw: ["percent", "percentage"], hi: ["pratishat", "pratishat mein", "टक्का", "प्रतिशत"] },
  { id: "fmt:bold", group: "Format", label: "Bold", kw: ["bold", "strong"], hi: ["mota karo", "gaadha"] },
  { id: "type:checkbox", group: "Format", label: "Smart type: Checkbox", kw: ["checkbox", "tick box"], hi: ["tick lagao", "sahi galat"] },
  { id: "type:status", group: "Format", label: "Smart type: Status Pill", kw: ["status pill", "status", "badge"], hi: ["status dikhao"] },
  { id: "type:progress", group: "Format", label: "Smart type: Progress Bar", kw: ["progress bar", "progress"], hi: ["pragati", "kitna hua"] },
  { id: "cf", group: "Clean", label: "Conditional formatting…", kw: ["conditional formatting", "highlight", "heatmap", "data bars", "color rules"], hi: ["rang bharo", "highlight karo", "rang lagao", "rang", "रंग भरो"] },
  { id: "dedupe", group: "Clean", label: "Remove duplicates", kw: ["remove duplicates", "dedupe", "unique rows"], hi: ["duplicate hatao", "double hatao", "dohraav hatao", "dobara wale hatao"] },
  { id: "trim", group: "Clean", label: "Trim extra spaces", kw: ["trim", "clean spaces"], hi: ["space hatao", "safai karo"] },
  { id: "split", group: "Clean", label: "Split column…", kw: ["split column", "text to columns", "separate"], hi: ["alag karo", "todo", "split karo", "tukde karo"] },
  { id: "fillblanks", group: "Clean", label: "Fill down blanks", kw: ["fill blanks", "fill down", "fill empty"], hi: ["khali bharo", "blank bharo", "khaali bharo"] },
  { id: "sort:asc", group: "Clean", label: "Sort column A → Z / small → big", kw: ["sort ascending", "sort", "a to z"], hi: ["chhota se bada", "sort karo", "kram se lagao"] },
  { id: "sort:desc", group: "Clean", label: "Sort column Z → A / big → small", kw: ["sort descending", "z to a"], hi: ["bada se chhota", "ulta kram"] },
  { id: "filter:value", group: "Clean", label: "Filter by selected value", kw: ["filter", "show only"], hi: ["sirf yeh dikhao", "chhaano"] },
  { id: "filter:clear", group: "Clean", label: "Clear filter", kw: ["clear filter", "show all rows"], hi: ["sab dikhao", "filter hatao"] },
  { id: "validation", group: "Clean", label: "Dropdown list (data validation)…", kw: ["dropdown", "data validation", "list"], hi: ["dropdown banao", "list banao"] },
  { id: "freeze:row", group: "View", label: "Freeze top row", kw: ["freeze top row", "freeze header", "lock header"], hi: ["upar lock karo", "header fix", "header lock", "upar wala fix"] },
  { id: "freeze:col", group: "View", label: "Freeze first column", kw: ["freeze first column", "lock column"], hi: ["pehla column lock", "baayen lock"] },
  { id: "find", group: "View", label: "Find & Replace", kw: ["find", "replace", "search cells"], hi: ["dhundo aur badlo", "badlo"] },
  // panels & output
  { id: "chart", group: "Insights", label: "Insert chart from selection", kw: ["chart", "graph", "plot", "visualize"], hi: ["chart banao", "graph", "graph banao", "chitra", "आलेख", "तक्ता"] },
  { id: "pivot", group: "Insights", label: "Pivot table builder", kw: ["pivot", "summary table", "group by", "report"], hi: ["summary banao", "report", "pivot banao", "saransh", "सारांश"] },
  { id: "copilot", group: "Insights", label: "Open Copilot", kw: ["copilot", "ai", "assistant", "ask"], hi: ["poocho", "madad", "sahayak"] },
  { id: "insights", group: "Insights", label: "Auto-Insights for this sheet", kw: ["insights", "analyze", "analysis", "what stands out"], hi: ["kya khaas hai", "vishleshan", "insight do"] },
  { id: "whatsapp", group: "Share", label: "Copy WhatsApp KPI summary", kw: ["whatsapp", "share summary", "kpi message"], hi: ["whatsapp", "whatsapp bhejo", "msg banao", "message banao"] },
  { id: "export:xlsx", group: "Share", label: "Export Excel (.xlsx, all sheets)", kw: ["export excel", "download excel", "xlsx", "save as excel", "xls"], hi: ["download karo", "excel nikalo", "excel banao", "export karo"] },
  { id: "export:csv", group: "Share", label: "Export CSV (this sheet)", kw: ["export csv", "download csv"], hi: ["csv nikalo"] },
  { id: "export:json", group: "Share", label: "Export JSON (workbook)", kw: ["export json", "backup"], hi: ["json nikalo", "backup lo"] },
  { id: "import", group: "Share", label: "Import CSV / TSV / JSON / XLSX…", kw: ["import", "open file", "upload"], hi: ["file kholo", "upload karo", "data daalo"] },
  { id: "sheet:add", group: "Workbook", label: "Add sheet", kw: ["new sheet", "add sheet"], hi: ["naya sheet"] },
  { id: "wb:new", group: "Workbook", label: "New blank workbook", kw: ["new workbook", "blank", "start fresh"], hi: ["naya workbook", "khaali workbook"] },
  { id: "wb:sample", group: "Workbook", label: "Reload Hospitality Minds sample", kw: ["sample", "demo data", "reset sample"], hi: ["demo dikhao", "sample wapas"] },
  { id: "dark", group: "View", label: "Toggle dark mode", kw: ["dark mode", "light mode", "theme"], hi: ["andhera", "raat mode", "dark karo"] },
  // workspace (Notion-style)
  { id: "view:board", group: "Workspace", label: "Board view (Kanban)", kw: ["board", "kanban", "cards", "status board"], hi: ["board banao", "kanban banao", "card mein dikhao"] },
  { id: "view:calendar", group: "Workspace", label: "Calendar view", kw: ["calendar", "month view", "schedule"], hi: ["calendar dikhao", "mahina dikhao", "कैलेंडर"] },
  { id: "view:timeline", group: "Workspace", label: "Timeline view (Gantt)", kw: ["timeline", "gantt", "roadmap", "plan"], hi: ["timeline dikhao", "samay rekha"] },
  { id: "view:gallery", group: "Workspace", label: "Gallery view", kw: ["gallery", "cards grid"], hi: ["gallery dikhao"] },
  { id: "view:grid", group: "Workspace", label: "Back to grid", kw: ["grid", "table view", "spreadsheet"], hi: ["table dikhao", "wapas grid"] },
  { id: "page", group: "Workspace", label: "Open row as page", kw: ["open page", "row page", "details", "notion page"], hi: ["page kholo", "detail dikhao"] },
  { id: "form", group: "Workspace", label: "New entry form", kw: ["form", "new entry", "add record", "add row"], hi: ["form bharo", "naya entry", "nayi entry", "record jodo"] },
  { id: "automations", group: "Workspace", label: "Automations", kw: ["automation", "rules", "when then", "trigger"], hi: ["apne aap", "automation banao", "niyam"] },
  { id: "aifill", group: "Workspace", label: "AI autofill a column", kw: ["ai autofill", "ai column", "fill with ai", "generate column"], hi: ["ai se bharo", "ai column", "ai likho"] },
  // excel-class tools
  { id: "table:create", group: "Excel", label: "Format as table (Excel Table)", kw: ["table", "format as table", "excel table", "structured reference"], hi: ["table banao", "table format"] },
  { id: "fmt:custom", group: "Excel", label: "Custom number format…", kw: ["custom format", "number format", "format code"], hi: ["format badlo", "number format"] },
  { id: "merge", group: "Excel", label: "Merge & centre", kw: ["merge", "merge cells", "merge and center"], hi: ["jodo cells", "merge karo"] },
  { id: "borders", group: "Excel", label: "All borders", kw: ["borders", "border", "gridlines"], hi: ["border lagao", "line lagao"] },
  { id: "wrap", group: "Excel", label: "Wrap text", kw: ["wrap", "wrap text", "multi line"], hi: ["text lapeto", "line todo"] },
  { id: "hide:rows", group: "Excel", label: "Hide selected rows", kw: ["hide rows"], hi: ["rows chupao", "line chupao"] },
  { id: "hide:cols", group: "Excel", label: "Hide selected columns", kw: ["hide columns"], hi: ["column chupao"] },
  { id: "unhide", group: "Excel", label: "Unhide all rows and columns", kw: ["unhide", "show all"], hi: ["sab dikhao wapas"] },
  { id: "group:rows", group: "Excel", label: "Group / ungroup rows (outline)", kw: ["group rows", "outline", "collapse"], hi: ["group karo", "samet do"] },
  { id: "freeze:here", group: "Excel", label: "Freeze panes at this cell", kw: ["freeze panes", "freeze here"], hi: ["yahan lock karo"] },
  { id: "zoom:in", group: "View", label: "Zoom in", kw: ["zoom in", "bigger"], hi: ["bada karo"] },
  { id: "zoom:out", group: "View", label: "Zoom out", kw: ["zoom out", "smaller"], hi: ["chhota karo"] },
  { id: "names", group: "Excel", label: "Name Manager — LAMBDA functions and named formulas", kw: ["name manager", "lambda", "custom function", "named range"], hi: ["apna function", "naam do"] },
  { id: "forecast", group: "Excel", label: "Forecast Sheet (FORECAST.ETS)", kw: ["forecast", "forecast sheet", "predict", "trend"], hi: ["anumaan", "aage ka andaza", "forecast banao"] },
  { id: "solver", group: "Excel", label: "Solver — optimise several inputs", kw: ["solver", "optimize", "optimise", "maximize", "minimize"], hi: ["sabse accha nikalo", "optimize karo"] },
  { id: "datatable", group: "Excel", label: "What-If Data Table", kw: ["data table", "sensitivity", "what if table"], hi: ["agar table", "sensitivity table"] },
  { id: "scenarios", group: "Excel", label: "Scenario Manager", kw: ["scenario", "scenario manager", "best case", "worst case"], hi: ["scenario banao", "halaat"] },
  { id: "transform", group: "Excel", label: "Transform data (Power Query)", kw: ["power query", "transform", "clean data", "unpivot", "merge tables"], hi: ["data saaf karo", "query banao"] },
  { id: "query:refresh", group: "Excel", label: "Refresh query", kw: ["refresh query", "reload data"], hi: ["query taaza karo"] },
  { id: "flashfill", group: "Excel", label: "Flash Fill (Ctrl+E)", kw: ["flash fill", "fill by example", "pattern"], hi: ["udaharan se bharo", "pattern se bharo"] },
  { id: "python", group: "Excel", label: "Python in a cell (pandas)", kw: ["python", "pandas", "py", "script"], hi: ["python chalao"] },
  { id: "macros", group: "Team", label: "Macros — record and replay steps", kw: ["macro", "record macro", "automate steps", "script"], hi: ["macro banao", "record karo"] },
  { id: "comments", group: "Team", label: "Comments and @mentions", kw: ["comment", "mention", "discuss", "thread"], hi: ["comment karo", "baat karo"] },
  { id: "protect", group: "Team", label: "Lock cells (protected range)", kw: ["protect", "lock", "lock cells", "protected range"], hi: ["lock karo", "taala lagao"] },
  // power features
  { id: "slider", group: "Power", label: "Convert cell to Live What-If Slider…", kw: ["slider", "what if", "scenario", "live slider"], hi: ["slider banao", "agar to", "kya hoga agar", "what if karo"] },
  { id: "whatif", group: "Power", label: "What-If sliders panel", kw: ["what if panel", "scenario panel", "sliders"], hi: ["sab slider dikhao", "scenario dikhao"] },
  { id: "goalseek", group: "Power", label: "Goal Seek…", kw: ["goal seek", "solve", "target value", "back solve"], hi: ["goal seek", "target set karo", "lakshya", "kitna chahiye", "target pe pahuncho"] },
  { id: "xray", group: "Power", label: "Formula X-Ray (precedents / dependents)", kw: ["xray", "x-ray", "trace precedents", "trace dependents", "explain formula"], hi: ["formula samjhao", "kahan se aaya", "formula dikhao", "kiske upar"] },
  { id: "audit", group: "Power", label: "Smart Audit & Anomaly Guard", kw: ["audit", "check errors", "anomaly", "outliers", "validate"], hi: ["audit karo", "galti dhundo", "jaanch karo", "check karo", "gadbad dhundo"] },
  { id: "snapshot", group: "Power", label: "Save named checkpoint (snapshot)", kw: ["snapshot", "checkpoint", "save version", "time travel"], hi: ["snapshot lo", "checkpoint", "save point", "yaad rakho", "abhi ka save"] },
  { id: "diff", group: "Power", label: "Visual diff vs latest snapshot", kw: ["diff", "compare", "changes", "what changed"], hi: ["farak dikhao", "badlav dikhao", "kya badla", "compare karo"] },
  { id: "present", group: "Power", label: "Present / Boss Mode", kw: ["present", "presentation", "boss mode", "screen share", "executive report"], hi: ["boss mode", "present karo", "boss ko dikhao", "presentation banao"] },
];
const ACTION_BY_ID = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));

/* ---------- fuzzy search ---------- */
const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
function lev(a, b) {
  if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
const tokSim = (q, t) => { if (t.startsWith(q)) return q.length >= 2 ? 0.95 : 0.6; if (t.includes(q) && q.length >= 3) return 0.8; const d = lev(q, t); return 1 - d / Math.max(q.length, t.length); };
function phraseScore(query, phrase) {
  const q = norm(query), p = norm(phrase); if (!q || !p) return 0;
  if (p === q) return 1.2; if (p.startsWith(q)) return 1.05; if (p.includes(q)) return 0.95;
  const qt = q.split(" "), pt = p.split(" ");
  let total = 0; for (const a of qt) { let best = 0; for (const b of pt) best = Math.max(best, tokSim(a, b)); total += best; }
  const avg = total / qt.length; const coverage = Math.min(1, qt.length / pt.length);
  return avg * (0.85 + 0.15 * coverage);
}
function searchActions(query, customWords, extra) {
  const q = norm(query); const ACTS = extra && extra.length ? [...ACTIONS, ...extra] : ACTIONS;
  if (!q) return ACTS.filter((a) => ["Power", "Insights"].includes(a.group) || a.id === "fn:SUM").map((a) => ({ a, score: 1, via: "" }));
  const res = [];
  for (const a of ACTS) {
    let best = phraseScore(q, a.label); let via = "";
    for (const k of a.kw) { const s = phraseScore(q, k); if (s > best) { best = s; via = ""; } }
    for (const h of a.hi) { const s = phraseScore(q, h) + 0.02; if (s > best) { best = s; via = h; } }
    for (const [w, id] of Object.entries(customWords || {})) if (id === a.id) { const s = phraseScore(q, w) + 0.05; if (s > best) { best = s; via = w + " (my word)"; } }
    if (best >= 0.62) res.push({ a, score: best, via });
  }
  return res.sort((x, y) => y.score - x.score).slice(0, 14);
}

/* ---------- table analysis helpers ---------- */
function sheetTable(sheet, values) {
  const ur = usedRange(sheet); if (!ur) return null;
  const val = (r, c) => { const v = values.get(A(r, c)); return v === undefined ? null : v; };
  const headers = []; for (let c = 0; c <= ur.c2; c++) { const v = val(0, c); headers.push(v === null ? "" : toStr(v)); }
  const rows = [];
  for (let r = 1; r <= ur.r2; r++) {
    const row = []; let filled = 0; let isTotal = false;
    for (let c = 0; c <= ur.c2; c++) { const v = val(r, c); row.push(v); if (v !== null && v !== "") filled++; if (typeof v === "string" && /\btotal\b/i.test(v)) isTotal = true; }
    if (filled >= 2 && !isTotal) rows.push({ r, cells: row });
  }
  const colInfo = headers.map((h, c) => {
    const vals = rows.map((x) => x.cells[c]).filter((v) => v !== null && v !== "");
    const nums = vals.filter((v) => typeof v === "number");
    const style = (sheet.cells[A(rows[0] ? rows[0].r : 1, c)] || {}).s || {};
    return { c, header: h, numeric: vals.length > 0 && nums.length / vals.length >= 0.8, count: vals.length, fmt: style.fmt, type: style.type };
  });
  const labelCol = colInfo.find((ci) => !ci.numeric && ci.count && /property|hotel|name|outlet|item/i.test(ci.header) && !/\bid\b|code/i.test(ci.header)) || colInfo.find((ci) => !ci.numeric && ci.count && !/\bid\b|code/i.test(ci.header)) || colInfo.find((ci) => !ci.numeric && ci.count);
  return { ur, headers, rows, colInfo, labelCol };
}
function findCol(tbl, re, numeric) { return tbl.colInfo.find((ci) => re.test(ci.header) && (numeric === undefined || ci.numeric === numeric)); }

/* ---------- KPI extraction (WhatsApp + Boss Mode) ---------- */
function extractKPIs(wb, engine) {
  const order = [wb.sheets.find((s) => s.id === wb.activeSheet), ...wb.sheets].filter(Boolean);
  for (const sh of order) {
    const { values } = engine.computeSheet(sh.id); const t = sheetTable(sh, values); if (!t) continue;
    const rev = findCol(t, /net\s*rev/i, true) || findCol(t, /gross\s*rev|revenue|sales/i, true);
    if (!rev) continue;
    const occ = findCol(t, /occ/i, true); const arr = findCol(t, /\b(arr|adr)\b/i, true); const rooms = findCol(t, /^rooms?\b/i, true); const rn = findCol(t, /room\s*nights/i, true);
    const gross = findCol(t, /gross\s*rev/i, true); const revpar = findCol(t, /revpar/i, true);
    const num = (row, ci) => (ci && typeof row.cells[ci.c] === "number" ? row.cells[ci.c] : null);
    const rows = t.rows.filter((row) => num(row, rev) !== null);
    if (!rows.length) continue;
    const total = rows.reduce((a, row) => a + num(row, rev), 0);
    let avgOcc = null, occLabel = "Avg Occupancy";
    if (occ) { if (rooms) { let w = 0, s = 0; rows.forEach((row) => { const o = num(row, occ), k = num(row, rooms); if (o !== null && k !== null) { s += o * k; w += k; } }); avgOcc = w ? s / w : null; occLabel = "Avg Occupancy (room-weighted)"; } else { const v = rows.map((row) => num(row, occ)).filter((x) => x !== null); avgOcc = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; } }
    let avgArr = null;
    if (arr) { if (rn) { let w = 0, s = 0; rows.forEach((row) => { const a = num(row, arr), k = num(row, rn); if (a !== null && k !== null) { s += a * k; w += k; } }); avgArr = w ? s / w : null; } else { const v = rows.map((row) => num(row, arr)).filter((x) => x !== null); avgArr = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; } }
    const top = rows.reduce((b, row) => (num(row, rev) > num(b, rev) ? row : b), rows[0]);
    const label = t.labelCol ? toStr(top.cells[t.labelCol.c]) : "Row " + (top.r + 1);
    const grossTotal = gross ? rows.reduce((a, row) => a + (num(row, gross) || 0), 0) : null;
    const rp = avgArr !== null && avgOcc !== null ? avgArr * avgOcc : revpar ? rows.reduce((a, row) => a + (num(row, revpar) || 0), 0) / rows.length : null;
    const statusCol = t.colInfo.find((ci) => ci.type === "status" || /status/i.test(ci.header));
    let active = null; if (statusCol) active = rows.filter((row) => /active|live/i.test(toStr(row.cells[statusCol.c]))).length;
    return { sheet: sh, revLabel: rev.header.replace(/\s*\(.*?\)\s*/g, "").trim() || "Revenue", total, grossTotal, avgOcc, occLabel, avgArr, revpar: rp, top: label, topValue: num(top, rev), count: rows.length, active };
  }
  return null;
}
function longDate(d) { return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear(); }
function whatsappSummary(wb, engine) {
  const k = extractKPIs(wb, engine);
  if (!k) return { text: "", kpi: null };
  const L = [];
  L.push("*Hospitality Minds | Portfolio Update*");
  L.push("_" + wb.title + " · " + longDate(new Date()) + "_");
  L.push("");
  L.push("*Total " + k.revLabel + ":* " + fmtLakh(k.total) + " (" + formatValue(k.total, "inr") + ")");
  if (k.grossTotal !== null && /net/i.test(k.revLabel)) L.push("*Gross Revenue:* " + fmtLakh(k.grossTotal));
  if (k.avgOcc !== null) L.push("*" + k.occLabel + ":* " + formatValue(k.avgOcc, "pct", 1));
  if (k.avgArr !== null) L.push("*Avg ARR:* " + formatValue(k.avgArr, "inr", 0));
  if (k.revpar !== null) L.push("*RevPAR:* " + formatValue(k.revpar, "inr", 0));
  L.push("*Top Property:* " + k.top + " (" + fmtLakh(k.topValue) + ")");
  L.push("*Properties:* " + k.count + (k.active !== null ? " · " + k.active + " active" : ""));
  L.push("");
  L.push("_Born for Hotels. Built for Their Growth._");
  return { text: L.join("\n"), kpi: k };
}

/* ---------- auto insights ---------- */
function autoInsights(sheet, values) {
  const t = sheetTable(sheet, values); if (!t || !t.rows.length) return ["This sheet has no table yet. Add a header row and some data first."];
  const out = []; const label = (row) => (t.labelCol ? toStr(row.cells[t.labelCol.c]) : "Row " + (row.r + 1));
  const fmtFor = (ci, v) => formatValue(v, ci.fmt === "pct" ? "pct" : ci.fmt === "inr" ? "lakh" : ci.fmt || "num", ci.fmt === "pct" ? 1 : undefined);
  const numCols = t.colInfo.filter((ci) => ci.numeric && ci.header && !/^(jun|jul|aug|sep|oct|nov|dec|jan|feb|mar|apr|may)$/i.test(ci.header));
  const pri = (ci) => (/net\s*rev/i.test(ci.header) ? 0 : /rev/i.test(ci.header) ? 1 : /revpar/i.test(ci.header) ? 2 : /occ/i.test(ci.header) ? 3 : /arr|adr/i.test(ci.header) ? 4 : 9);
  numCols.sort((a, b) => pri(a) - pri(b));
  for (const ci of numCols.slice(0, 4)) {
    const rows = t.rows.filter((row) => typeof row.cells[ci.c] === "number"); if (rows.length < 2) continue;
    const vals = rows.map((row) => row.cells[ci.c]); const sum = vals.reduce((a, b) => a + b, 0); const mean = sum / vals.length;
    const hi = rows.reduce((b, row) => (row.cells[ci.c] > b.cells[ci.c] ? row : b)); const lo = rows.reduce((b, row) => (row.cells[ci.c] < b.cells[ci.c] ? row : b));
    const isRate = ci.fmt === "pct" || /occ|arr|adr|revpar|share|%/i.test(ci.header);
    if (isRate) out.push(`${ci.header}: average ${fmtFor(ci, mean)}. Highest is ${label(hi)} at ${fmtFor(ci, hi.cells[ci.c])}; lowest is ${label(lo)} at ${fmtFor(ci, lo.cells[ci.c])}.`);
    else out.push(`${ci.header}: total ${fmtFor(ci, sum)}. ${label(hi)} leads with ${fmtFor(ci, hi.cells[ci.c])} (${((hi.cells[ci.c] / sum) * 100).toFixed(1)}% of total).`);
  }
  const share = findCol(t, /ota/i, true);
  if (share) { const high = t.rows.filter((row) => typeof row.cells[share.c] === "number" && row.cells[share.c] > 0.6); if (high.length) out.push(`${high.length} ${high.length === 1 ? "property depends" : "properties depend"} on OTAs for more than 60% of bookings: ${high.map(label).join(", ")}. Push direct bookings there to cut commission.`); }
  const status = t.colInfo.find((ci) => ci.type === "status" || /status/i.test(ci.header));
  if (status) { const counts = {}; t.rows.forEach((row) => { const s = toStr(row.cells[status.c]); if (s) counts[s] = (counts[s] || 0) + 1; }); out.push("Status mix: " + Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ") + "."); }
  const chk = t.colInfo.find((ci) => ci.type === "checkbox");
  if (chk) { const done = t.rows.filter((row) => row.cells[chk.c] === true).length; out.push(`${chk.header}: ${done} of ${t.rows.length} done.`); }
  for (const ci of numCols) {
    const rows = t.rows.filter((row) => typeof row.cells[ci.c] === "number"); if (rows.length < 5) continue;
    const vals = rows.map((row) => row.cells[ci.c]); const mean = vals.reduce((a, b) => a + b, 0) / vals.length; const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);
    if (!sd) continue; const odd = rows.filter((row) => Math.abs(row.cells[ci.c] - mean) / sd > 2);
    if (odd.length) { out.push(`${ci.header} looks unusual for ${odd.map((row) => label(row) + " (" + fmtFor(ci, row.cells[ci.c]) + ")").join(", ")}. Worth a check.`); break; }
  }
  return out.length ? out : ["No numeric columns found to analyse."];
}

/* ---------- local NLP for Copilot (English + Hinglish) ---------- */
const AGG_WORDS = [
  ["SUM", /\b(total|sum|jodo|jod|yog|kul|hisab|hisaab|joda|add up)\b|बेरीज|जोड़|योग|कुल/i],
  ["AVERAGE", /\b(average|avg|ausat|mean|madhyam)\b|औसत|सरासरी/i],
  ["COUNT", /\b(count|gino|ginti|kitne|kitni|how many|number of)\b|गिनो|मोजा/i],
  ["MAX", /\b(max|maximum|highest|sabse bada|sabse zyada|sabse jyada|top|best|largest)\b|सबसे बड़ा/i],
  ["MIN", /\b(min|minimum|lowest|sabse chhota|sabse kam|worst|smallest|least)\b|सबसे छोटा/i],
];
const COL_SYNONYMS = [[/\b(revenue|kamai|aamdani|income|sales)\b/i, /net\s*rev|revenue/i], [/\b(occ|occupancy|bhara)\b/i, /occ/i], [/\b(arr|adr|rate)\b/i, /\b(arr|adr)\b/i], [/\brevpar\b/i, /revpar/i], [/\b(rooms|kamre|kamra)\b/i, /^rooms?\b/i], [/\bgross\b/i, /gross/i], [/\bnet\b/i, /net/i], [/\bota\b/i, /ota/i], [/room\s*nights/i, /room\s*nights/i]];
function localCopilot(question, sheet, values, engine) {
  const q = question.trim(); const t = sheetTable(sheet, values);
  if (/insight|analy|vishleshan|kya khaas/i.test(q)) return { kind: "insights", items: autoInsights(sheet, values) };
  if (!t) return { kind: "text", text: "This sheet is empty. Add a table with a header row, then ask again." };
  const r1 = t.rows.length ? t.rows[0].r : 1; const r2 = t.rows.length ? t.rows[t.rows.length - 1].r : 1;
  const colRange = (c) => "$" + colName(c) + "$" + (r1 + 1) + ":$" + colName(c) + "$" + (r2 + 1);
  let agg = null; for (const [name, re] of AGG_WORDS) if (re.test(q)) { agg = name; break; }
  // split into target part and condition part
  const condSplit = /\b(jaha|jahan|jaha pe|jahan par|where|jisme|jismein|jinka|jinki|jiska|jiski|for which|with|if|wale|wali|waale)\b/i;
  const m = condSplit.exec(q); const head = m ? q.slice(0, m.index) : q; const tail = m ? q.slice(m.index + m[0].length) : "";
  const pickCol = (text, preferNumeric) => {
    const letter = /\b(?:column|col|kolam|colum)\s+([A-Za-z]{1,2})\b/i.exec(text) || /\b([A-Z]{1,2})\s+(?:column|col|ka|ki|ke)\b/.exec(text);
    if (letter) { const c = colIndex(letter[1]); if (c <= t.ur.c2) return t.colInfo[c]; }
    let best = null, bestLen = 0; const nt = " " + norm(text) + " ";
    for (const ci of t.colInfo) {
      if (!ci.header) continue; if (preferNumeric !== undefined && ci.numeric !== preferNumeric) continue;
      const h = norm(ci.header.replace(/\(.*?\)/g, "")); if (h && nt.includes(" " + h + " ") && h.length > bestLen) { best = ci; bestLen = h.length; }
    }
    if (best) return best;
    for (const [qre, hre] of COL_SYNONYMS) if (qre.test(text)) { const ci = t.colInfo.find((x) => hre.test(x.header) && (preferNumeric === undefined || x.numeric === preferNumeric)); if (ci) return ci; }
    return null;
  };
  let target = pickCol(head, true) || (agg && agg !== "COUNT" ? pickCol(q, true) : null);
  // conditions: value that appears in a text column
  const conds = [];
  const condText = tail || q;
  const nq = " " + norm(condText) + " ";
  for (const ci of t.colInfo) {
    if (ci.numeric || !ci.count) continue;
    const seen = new Set();
    for (const row of t.rows) {
      const v = row.cells[ci.c]; if (typeof v !== "string" || !v.trim()) continue; const nv = norm(v);
      if (nv.length < 2 || seen.has(nv)) continue; seen.add(nv);
      if (nq.includes(" " + nv + " ")) { if (!conds.find((x) => x.ci.c === ci.c)) conds.push({ ci, crit: v }); }
    }
  }
  const numCond = /\b(?:([A-Za-z][A-Za-z %]*?)\s+)?(\d[\d,.]*)\s*(%?)\s*(se zyada|se jyada|se upar|se adhik|se kam|se neeche|greater than|more than|above|over|less than|below|under)\b/i.exec(condText) ||
    /\b(greater than|more than|above|over|less than|below|under|>=|<=|>|<)\s*(\d[\d,.]*)\s*(%?)/i.exec(condText);
  if (numCond) {
    let num, pct, word;
    if (/^\d/.test(numCond[2] || "")) { num = parseFloat(numCond[2].replace(/,/g, "")); pct = numCond[3]; word = numCond[4]; } else { word = numCond[1]; num = parseFloat(numCond[2].replace(/,/g, "")); pct = numCond[3]; }
    const op = /zyada|jyada|upar|adhik|greater|more|above|over|^>$/i.test(word) ? ">" : word === ">=" ? ">=" : word === "<=" ? "<=" : "<";
    const textBefore = condText.slice(0, numCond.index + (numCond[1] ? numCond[1].length + 1 : 0));
    const cc = pickCol(textBefore, true) || pickCol(condText.replace(numCond[0], ""), true) || target;
    if (cc) conds.push({ ci: cc, crit: op + (pct ? num / 100 : num) });
  }
  if (!agg && conds.length && target) agg = "SUM";
  if (!agg) {
    if (/top|best|sabse/i.test(q)) agg = "MAX";
    else return { kind: "help" };
  }
  if (agg === "COUNT") {
    if (!conds.length) { const ci = target || t.labelCol; if (!ci) return { kind: "help" }; const f = `=COUNTA(${colRange(ci.c)})`; return finish(f, `Count of ${ci.header || "rows"}`); }
    const f = `=COUNTIFS(${conds.map((x) => colRange(x.ci.c) + "," + critText(x.crit)).join(",")})`;
    return finish(f, `Count where ${conds.map(condLabel).join(" and ")}`);
  }
  if (!target) return { kind: "help", text: "I couldn't tell which column to use. Name it by header (for example Net Revenue) or by letter (Column K)." };
  if (agg === "MAX" || agg === "MIN") {
    const label = t.labelCol;
    if (conds.length) {
      const inner = `${agg}IFS(${colRange(target.c)},${conds.map((x) => colRange(x.ci.c) + "," + critText(x.crit)).join(",")})`;
      const f = label && /which|kaun|kis|wali|wala|property|hotel|kaunsa|kaunsi/i.test(q) ? `=XLOOKUP(${aggFallback(agg, target, conds, colRange)},${colRange(target.c)},${colRange(label.c)})` : "=" + aggFallback(agg, target, conds, colRange);
      void inner; return finish(f, `${agg === "MAX" ? "Highest" : "Lowest"} ${target.header} where ${conds.map(condLabel).join(" and ")}`);
    }
    if (label && /which|kaun|kis|wali|wala|property|hotel|kaunsa|kaunsi|top|best|worst/i.test(q)) {
      const f = `=XLOOKUP(${agg}(${colRange(target.c)}),${colRange(target.c)},${colRange(label.c)})`;
      return finish(f, `${label.header} with the ${agg === "MAX" ? "highest" : "lowest"} ${target.header}`);
    }
    return finish(`=${agg}(${colRange(target.c)})`, `${agg === "MAX" ? "Highest" : "Lowest"} ${target.header}`);
  }
  const fnName = agg === "SUM" ? "SUMIFS" : "AVERAGEIFS";
  if (!conds.length) return finish(`=${agg}(${colRange(target.c)})`, `${agg === "SUM" ? "Total" : "Average"} ${target.header}`);
  const f = `=${fnName}(${colRange(target.c)},${conds.map((x) => colRange(x.ci.c) + "," + critText(x.crit)).join(",")})`;
  return finish(f, `${agg === "SUM" ? "Total" : "Average"} ${target.header} where ${conds.map(condLabel).join(" and ")}`);

  function finish(formula, title) {
    const v = engine.evalFormulaText(formula, sheet.id);
    const fmt = target && target.fmt ? target.fmt : undefined;
    return { kind: "formula", title, formula, value: v, display: formatValue(v, typeof v === "number" ? fmt : undefined) };
  }
}
function aggFallback(agg, target, conds, colRange) {
  // MAXIFS/MINIFS via MAX(FILTER(...))
  const inc = conds.map((x) => { const crit = String(x.crit); const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(crit); const op = m[1] || "="; const rhs = /^-?\d+(\.\d+)?$/.test(m[2]) ? m[2] : '"' + m[2] + '"'; return `(${colRange(x.ci.c)}${op}${rhs})`; }).join("*");
  return `${agg}(FILTER(${colRange(target.c)},${inc}))`;
}
const critText = (crit) => (typeof crit === "number" ? String(crit) : '"' + String(crit).replace(/"/g, '""') + '"');
const condLabel = (x) => { const s = String(x.crit); const m = /^(<=|>=|<>|<|>)(.*)$/.exec(s); return m ? `${x.ci.header} ${m[1]} ${x.ci.fmt === "pct" ? formatValue(parseFloat(m[2]), "pct") : m[2]}` : `${x.ci.header} = ${s}`; };

/* ---------- conditional formatting ---------- */
const CF_COLORS = { emerald: [16, 185, 129], rose: [244, 63, 94], amber: [217, 160, 40], sky: [14, 165, 233], violet: [139, 92, 246] };
function evalCF(sheet, values) {
  const out = new Map();
  for (const rule of sheet.cf || []) {
    const g = parseRangeA1(rule.range); if (!g) continue;
    const cells = []; for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) cells.push({ addr: A(r, c), v: values.get(A(r, c)) ?? null });
    const nums = cells.map((x) => x.v).filter((v) => typeof v === "number");
    const rgb = CF_COLORS[rule.color] || CF_COLORS.amber;
    const tint = (a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
    const mark = (addr, obj) => out.set(addr, { ...(out.get(addr) || {}), ...obj });
    const rv = parseLiteral(rule.value);
    if (rule.type === "heat" || rule.type === "bar") {
      if (!nums.length) continue; const mn = Math.min(...nums), mx = Math.max(...nums);
      for (const x of cells) if (typeof x.v === "number") { const p = mx === mn ? 1 : (x.v - mn) / (mx - mn); if (rule.type === "heat") mark(x.addr, { bg: tint(0.08 + p * 0.42) }); else mark(x.addr, { bar: Math.max(0.04, mx > 0 ? Math.max(0, x.v) / Math.max(Math.abs(mx), Math.abs(mn)) : p), barColor: tint(0.38) }); }
    } else if (rule.type === "dup") {
      const cnt = new Map(); cells.forEach((x) => { if (x.v === null || x.v === "") return; const k = toStr(x.v).toLowerCase(); cnt.set(k, (cnt.get(k) || 0) + 1); });
      cells.forEach((x) => { if (x.v !== null && x.v !== "" && cnt.get(toStr(x.v).toLowerCase()) > 1) mark(x.addr, { bg: tint(0.28) }); });
    } else if (rule.type === "top" || rule.type === "bottom") {
      const n = Math.max(1, Math.floor(toNum(rv) || 3)); const sorted = [...nums].sort((a, b) => (rule.type === "top" ? b - a : a - b)); const cut = sorted[Math.min(n, sorted.length) - 1];
      cells.forEach((x) => { if (typeof x.v === "number" && (rule.type === "top" ? x.v >= cut : x.v <= cut)) mark(x.addr, { bg: tint(0.3) }); });
    } else {
      cells.forEach((x) => {
        let hit = false; const v = x.v;
        if (rule.type === "gt") hit = typeof v === "number" && typeof rv === "number" && v > rv;
        if (rule.type === "lt") hit = typeof v === "number" && typeof rv === "number" && v < rv;
        if (rule.type === "eq") hit = v !== null && toStr(v).toLowerCase() === toStr(rv).toLowerCase();
        if (rule.type === "contains") hit = v !== null && toStr(v).toLowerCase().includes(String(rule.value || "").toLowerCase()) && String(rule.value || "") !== "";
        if (hit) mark(x.addr, { bg: tint(0.26) });
      });
    }
  }
  return out;
}

/* ---------- smart audit ---------- */
function runAudit(wb, engine) {
  const issues = [];
  const graph = buildDependencyGraph(wb);
  const cyc = findCycles(wb, graph);
  for (const sh of wb.sheets) {
    const { values } = engine.computeSheet(sh.id); const ur = usedRange(sh); if (!ur) continue;
    const cellAt = (r, c) => sh.cells[A(r, c)];
    const isTotalRow = (r) => { for (let c = 0; c <= ur.c2; c++) { const v = values.get(A(r, c)); if (typeof v === "string" && /\btotal\b/i.test(v)) return true; } return false; };
    // errors + cycles
    for (const [addr, v] of values) if (isErr(v) && sh.cells[addr] && isFormula(sh.cells[addr].v)) {
      const p = parseA1(addr); const k = keyOf(sh.id, p.r, p.c);
      issues.push({ sid: sh.id, addr, kind: cyc.has(k) ? "cycle" : "error", sev: "high", msg: cyc.has(k) ? "Circular reference: this formula depends on itself." : `${v.err}${v.msg ? " — " + v.msg : ""}` });
    }
    for (let c = 0; c <= ur.c2; c++) {
      const header = toStr(values.get(A(0, c)) ?? "");
      const dataRows = []; for (let r = 1; r <= ur.r2; r++) { const cell = cellAt(r, c); if (cell && cell.v !== "" && cell.v !== undefined && !isTotalRow(r)) dataRows.push(r); }
      const formulaRows = dataRows.filter((r) => isFormula(cellAt(r, c).v));
      // (a) hardcoded numbers inside formula columns: a typed number that breaks a run of matching formulas
      if (formulaRows.length >= 2 && formulaRows.length / dataRows.length >= 0.6) {
        const sigAt = (r) => { const cl = cellAt(r, c); return cl && isFormula(cl.v) ? formulaSignature(cl.v, r, c) : null; };
        for (const r of dataRows) {
          const raw = cellAt(r, c).v; if (isFormula(raw) || typeof parseLiteral(raw) !== "number") continue;
          const up = sigAt(r - 1), dn = sigAt(r + 1), up2 = sigAt(r - 2), dn2 = sigAt(r + 2);
          const broken = (up && dn && up === dn) || (up && up2 && up === up2 && !dn) || (dn && dn2 && dn === dn2 && !up);
          if (broken) issues.push({ sid: sh.id, addr: A(r, c), kind: "hardcode", sev: "high", msg: `Typed number ${formatValue(parseLiteral(raw), (cellAt(r, c).s || {}).fmt)} sits in a column of formulas${header ? " (" + header + ")" : ""}. It will not update when inputs change.` });
        }
      }
      for (const r of formulaRows) {
        const lits = formulaNumericLiterals(cellAt(r, c).v).filter((n) => ![0, 1, 2, 10, 12, 100, 1000].includes(n));
        const raw = cellAt(r, c).v;
        if (lits.length && !/^=\s*(ROUND|SPARKLINE|INDEX|LEFT|RIGHT|MID|SEQUENCE)/i.test(raw)) issues.push({ sid: sh.id, addr: A(r, c), kind: "magic", sev: "low", msg: `Constant ${lits.join(", ")} is written inside the formula. Move it to a labelled input cell or a Named Variable.` });
      }
      // (b) inconsistent formulas vs neighbours above and below
      for (let i = 0; i < dataRows.length; i++) {
        const r = dataRows[i]; const raw = cellAt(r, c).v; if (!isFormula(raw)) continue;
        const up = cellAt(r - 1, c), dn = cellAt(r + 1, c);
        if (!up || !dn || !isFormula(up.v) || !isFormula(dn.v) || r - 1 < 1) continue;
        const su = formulaSignature(up.v, r - 1, c), sd = formulaSignature(dn.v, r + 1, c), sm = formulaSignature(raw, r, c);
        if (su === sd && sm !== su) issues.push({ sid: sh.id, addr: A(r, c), kind: "inconsistent", sev: "high", msg: `Formula differs from the rows above and below. Neighbours use ${shiftFormula(up.v, 1, 0)}; this cell has ${raw}.` });
      }
      // (c) duplicate IDs
      if (/\b(id|code|key|ref|booking)\b/i.test(header) || (c === 0 && /id|code/i.test(header))) {
        const seen = new Map();
        for (const r of dataRows) { const v = values.get(A(r, c)); if (v === null || v === "" || v === undefined) continue; const k = toStr(v).toLowerCase(); if (seen.has(k)) issues.push({ sid: sh.id, addr: A(r, c), kind: "dupid", sev: "high", msg: `Duplicate ID "${toStr(v)}" — first used in ${A(seen.get(k), c)}.` }); else seen.set(k, r); }
      }
      // (d) z-score outliers
      const nums = dataRows.map((r) => ({ r, v: values.get(A(r, c)) })).filter((x) => typeof x.v === "number");
      if (nums.length >= 6 && header) {
        const mean = nums.reduce((a, x) => a + x.v, 0) / nums.length; const sd = Math.sqrt(nums.reduce((a, x) => a + (x.v - mean) ** 2, 0) / nums.length);
        if (sd > 0) for (const x of nums) { const z = (x.v - mean) / sd; if (Math.abs(z) > 2.5) issues.push({ sid: sh.id, addr: A(x.r, c), kind: "outlier", sev: "medium", msg: `${formatValue(x.v, (cellAt(x.r, c) && cellAt(x.r, c).s || {}).fmt)} is ${Math.abs(z).toFixed(1)} standard deviations ${z > 0 ? "above" : "below"} the ${header || "column"} average of ${formatValue(mean, (cellAt(x.r, c) && cellAt(x.r, c).s || {}).fmt)}.` }); }
      }
    }
  }
  const sevRank = { high: 0, medium: 1, low: 2 };
  return issues.sort((a, b) => sevRank[a.sev] - sevRank[b.sev]);
}
const AUDIT_KINDS = {
  hardcode: { label: "Hardcoded numbers", tone: "rose" }, inconsistent: { label: "Inconsistent formulas", tone: "rose" }, dupid: { label: "Duplicate IDs", tone: "rose" },
  outlier: { label: "Statistical outliers (Z > 2.5)", tone: "amber" }, error: { label: "Formula errors", tone: "rose" }, cycle: { label: "Circular references", tone: "rose" }, magic: { label: "Constants inside formulas", tone: "slate" },
};

/* ---------- snapshot diff ---------- */
function diffSheet(snapSheet, sheet) {
  const out = new Map(); if (!snapSheet) return out;
  const keys = new Set([...Object.keys(snapSheet.cells), ...Object.keys(sheet.cells)]);
  for (const k of keys) {
    const a = snapSheet.cells[k] ? snapSheet.cells[k].v ?? "" : ""; const b = sheet.cells[k] ? sheet.cells[k].v ?? "" : "";
    if (a === b) continue;
    if (a === "" && b !== "") out.set(k, { kind: "add", before: a, after: b });
    else if (a !== "" && b === "") out.set(k, { kind: "clear", before: a, after: b });
    else out.set(k, { kind: "edit", before: a, after: b });
  }
  return out;
}

/* ---------- pivot ---------- */
function buildPivot(tbl, rowF, colF, valF, agg) {
  const groups = new Map(); const colKeys = new Set();
  for (const row of tbl.rows) {
    const rk = toStr(row.cells[rowF]) || "(blank)"; const ck = colF === -1 ? "Value" : toStr(row.cells[colF]) || "(blank)"; colKeys.add(ck);
    const v = row.cells[valF]; if (!groups.has(rk)) groups.set(rk, new Map()); const g = groups.get(rk); if (!g.has(ck)) g.set(ck, []); g.get(ck).push(v);
  }
  const ag = (list) => {
    const nums = list.filter((v) => typeof v === "number");
    switch (agg) { case "COUNT": return list.filter((v) => v !== null && v !== "").length; case "AVG": return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null; case "MIN": return nums.length ? Math.min(...nums) : null; case "MAX": return nums.length ? Math.max(...nums) : null; default: return nums.reduce((a, b) => a + b, 0); }
  };
  const cols = [...colKeys].sort((a, b) => cmp(a, b)); const rows = [...groups.keys()].sort((a, b) => cmp(a, b));
  const matrix = rows.map((rk) => cols.map((ck) => { const l = groups.get(rk).get(ck); return l ? ag(l) : null; }));
  const all = (fnRows) => ag(fnRows);
  const rowTotals = rows.map((rk) => all([...groups.get(rk).values()].flat()));
  const colTotals = cols.map((ck) => all(rows.flatMap((rk) => groups.get(rk).get(ck) || [])));
  const grand = all(tbl.rows.map((row) => row.cells[valF]));
  return { rows, cols, matrix, rowTotals, colTotals, grand };
}

/* ---------- chart data ---------- */
function chartData(sheet, values, chart) {
  const g = parseRangeA1(chart.range); if (!g) return null;
  const grid = []; for (let r = g.r1; r <= g.r2; r++) { const row = []; for (let c = g.c1; c <= g.c2; c++) row.push(values.get(A(r, c)) ?? null); grid.push(row); }
  if (!grid.length) return null;
  const width = grid[0].length;
  const colNumeric = (j, from) => { const vs = grid.slice(from).map((r) => r[j]).filter((v) => v !== null && v !== ""); return vs.length > 0 && vs.filter((v) => typeof v === "number").length / vs.length >= 0.6; };
  const hasHeader = grid.length > 1 && grid[0].some((v, j) => typeof v === "string" && colNumeric(j, 1));
  const body = hasHeader ? grid.slice(1) : grid; const start = hasHeader ? 1 : 0;
  let labelCol = -1; for (let j = 0; j < width; j++) if (!colNumeric(j, start)) { labelCol = j; break; }
  const series = []; for (let j = 0; j < width; j++) if (j !== labelCol && colNumeric(j, start)) series.push({ j, name: hasHeader ? toStr(grid[0][j]) : "Series " + colName(g.c1 + j), fmt: ((sheet.cells[A(g.r1 + start, g.c1 + j)] || {}).s || {}).fmt });
  const rows = body.filter((row) => row.some((v) => v !== null && v !== "")).map((row, i) => { const o = { label: labelCol >= 0 ? toStr(row[labelCol]) : String(i + 1) }; series.forEach((s) => { o[s.name] = typeof row[s.j] === "number" ? row[s.j] : null; }); return o; });
  return { rows, series };
}

/* ---------- import / export ---------- */
const XL_PREFIX = { XLOOKUP: "_xlfn.XLOOKUP", IFS: "_xlfn.IFS", CONCAT: "_xlfn.CONCAT", TEXTJOIN: "_xlfn.TEXTJOIN", UNIQUE: "_xlfn.UNIQUE", SORT: "_xlfn._xlws.SORT", FILTER: "_xlfn._xlws.FILTER", SEQUENCE: "_xlfn.SEQUENCE", TEXTSPLIT: "_xlfn.TEXTSPLIT", XOR: "_xlfn.XOR", IFNA: "_xlfn.IFNA" };
const XL_FMT = { inr: '[>=10000000]"₹"##\\,##\\,##\\,##0;[>=100000]"₹"##\\,##\\,##0;"₹"#,##0', lakh: '[>=10000000]"₹"0.00,,,," Cr";"₹"0.00,," L"', usd: '"$"#,##0', pct: "0.0%", num: "#,##0", date: "dd-mmm-yyyy" };
function toExcelFormula(raw) {
  const body = raw.slice(1);
  let toks; try { toks = tokenize(body); } catch (e) { return body; }
  let out = ""; let last = 0;
  for (const t of toks) if (t.t === "func" && XL_PREFIX[t.v]) { out += body.slice(last, t.s) + XL_PREFIX[t.v]; last = t.e; }
  return out + body.slice(last);
}
const XL_TEXT = { muted: "64748B", red: "E11D48", green: "047857", amber: "B45309", blue: "0369A1", purple: "6D28D9", slate: "0F172A" };
const XL_FILL = { head: "F1F5F9", total: "FFFBEB", input: "F0F9FF", gold: "FEF3C7", green: "ECFDF5", red: "FFF1F2", blue: "E0F2FE", slate: "E2E8F0" };
const XL_STATUS = (t) => { const s = String(t || "").toLowerCase(); if (/active|live|done|good|on track|paid|confirmed|open|yes|complete|won/.test(s)) return ["D1FAE5", "065F46"]; if (/review|pending|watch|hold|progress|draft|soon|risk/.test(s)) return ["FEF3C7", "92400E"]; if (/paused|closed|blocked|late|overdue|cancel|lost|no|fail|stop/.test(s)) return ["FFE4E6", "9F1239"]; return ["E2E8F0", "334155"]; };
function xlStyle(st, val) {
  const font = { name: "Calibri", sz: st.size === "lg" ? 14 : 11 }; if (st.b) font.bold = true; if (st.i) font.italic = true; if (st.c && XL_TEXT[st.c]) font.color = { rgb: XL_TEXT[st.c] };
  const out = { font };
  if (st.bg && XL_FILL[st.bg]) out.fill = { patternType: "solid", fgColor: { rgb: XL_FILL[st.bg] } };
  if (st.type === "status" && val) { const [bg, fg] = XL_STATUS(val); out.fill = { patternType: "solid", fgColor: { rgb: bg } }; font.color = { rgb: fg }; font.bold = true; }
  const al = { vertical: "center" }; if (st.al === "c" || st.type === "checkbox" || st.type === "status") al.horizontal = "center"; else if (st.al === "r") al.horizontal = "right"; else if (st.al === "l") al.horizontal = "left"; out.alignment = al;
  if (st.bg === "head") out.border = { bottom: { style: "thin", color: { rgb: "94A3B8" } } };
  if (st.bg === "total") out.border = { top: { style: "thin", color: { rgb: "D97706" } } };
  const nf = st.type === "progress" ? "0%" : st.fmt && XL_FMT[st.fmt]; if (nf) out.numFmt = nf;
  return out;
}
function buildXlsx(wb, engineFor) {
  const book = XLSX.utils.book_new();
  for (const sh of wb.sheets) {
    const { values, anchors } = engineFor.computeSheet(sh.id);
    const ws = {}; let maxR = 0, maxC = 0;
    for (const [addr, cell] of Object.entries(sh.cells)) {
      const p = parseA1(addr); if (!p || cell.v === undefined || cell.v === "") continue;
      maxR = Math.max(maxR, p.r); maxC = Math.max(maxC, p.c);
      const val = values.get(addr); const st = cell.s || {}; const o = {};
      if (isFormula(cell.v)) {
        if (/^=\s*SPARKLINE\s*\(/i.test(cell.v)) { o.t = "s"; o.v = ""; }
        else {
          o.f = toExcelFormula(cell.v);
          if (typeof val === "number") { o.t = "n"; o.v = val; } else if (typeof val === "boolean") { o.t = "b"; o.v = val; } else if (isErr(val)) { o.t = "e"; o.v = 0x0f; o.w = val.err; } else { o.t = "s"; o.v = toStr(val); }
          const an = anchors.get(addr); if (an) o.F = addr + ":" + A(p.r + an.rows - 1, p.c + an.cols - 1);
        }
      } else {
        const lit = parseLiteral(cell.v);
        if (typeof lit === "number") { o.t = "n"; o.v = lit; } else if (typeof lit === "boolean") { o.t = "b"; o.v = lit; } else { o.t = "s"; o.v = String(cell.v); }
      }
      if (st.fmt && XL_FMT[st.fmt]) o.z = XL_FMT[st.fmt];
      o.s = xlStyle(st, values.get(addr));
      ws[addr] = o;
    }
    for (const [addr, v] of values) {
      if (ws[addr]) continue; const p = parseA1(addr); if (!p) continue; maxR = Math.max(maxR, p.r); maxC = Math.max(maxC, p.c);
      if (v === null || v === "" || v === undefined || isSpark(v)) continue;
      ws[addr] = typeof v === "number" ? { t: "n", v } : typeof v === "boolean" ? { t: "b", v } : isErr(v) ? { t: "s", v: v.err } : { t: "s", v: String(v) };
    }
    for (const [addr, n] of Object.entries(sh.notes || {})) { const p = parseA1(addr); if (!p || !n || !n.t) continue; if (!ws[addr]) ws[addr] = { t: "z" }; ws[addr].c = [{ a: "HM Sheets", t: n.t }]; ws[addr].c.hidden = true; maxR = Math.max(maxR, p.r); maxC = Math.max(maxC, p.c); }
    ws["!rows"] = Array.from({ length: maxR + 1 }, (_, r) => (sh.rowH[r] ? { hpx: sh.rowH[r] } : null)).map((x) => x || {});
    ws["!ref"] = "A1:" + A(Math.max(0, maxR), Math.max(0, maxC));
    ws["!cols"] = Array.from({ length: maxC + 1 }, (_, c) => ({ wpx: sh.colW[c] || 96 }));
    if (sh.freezeRow || sh.freezeCol) ws["!freeze"] = { xSplit: sh.freezeCol ? 1 : 0, ySplit: sh.freezeRow ? 1 : 0 };
    XLSX.utils.book_append_sheet(book, ws, sh.name.slice(0, 31).replace(/[\\/?*[\]:]/g, " "));
  }
  book.Workbook = { Names: Object.entries(wb.names || {}).map(([n, d]) => { const sh = wb.sheets.find((s) => s.id === d.sheet); const g = parseRangeA1(d.ref); return sh && g ? { Name: n, Ref: quoteSheet(sh.name) + "!" + (g.r1 === g.r2 && g.c1 === g.c2 ? "$" + colName(g.c1) + "$" + (g.r1 + 1) : "$" + colName(g.c1) + "$" + (g.r1 + 1) + ":$" + colName(g.c2) + "$" + (g.r2 + 1)) } : null; }).filter(Boolean) };
  return XLSX.write(book, { bookType: "xlsx", type: "array" });
}
function sheetFromXlsx(ws, name) {
  const sh = makeBlankSheet(name); const ref = ws["!ref"]; if (!ref) return sh;
  if (ws["!cols"]) ws["!cols"].forEach((col, c) => { if (col && (col.wpx || col.wch)) sh.colW[c] = Math.round(col.wpx || col.wch * 7.5); });
  const g = XLSX.utils.decode_range(ref);
  for (let r = g.s.r; r <= Math.min(g.e.r, 49999); r++) for (let c = g.s.c; c <= Math.min(g.e.c, 199); c++) {
    const cell = ws[XLSX.utils.encode_cell({ r, c })]; if (!cell) continue;
    let v; if (cell.f) v = "=" + String(cell.f).replace(/_xlfn\._xlws\.|_xlfn\./g, ""); else if (cell.t === "b") v = cell.v ? "TRUE" : "FALSE"; else if (cell.t === "n") v = String(cell.v); else if (cell.t === "d") v = String(cell.w || cell.v); else v = cell.v === undefined ? "" : String(cell.v);
    if (v === "") continue;
    const s = {}; const z = cell.z || (cell.s && cell.s.numFmt) || "";
    if (/%/.test(z)) s.fmt = "pct"; else if (/₹/.test(z)) s.fmt = "inr"; else if (/\$/.test(z)) s.fmt = "usd"; else if (/d+[-/ ]m+|m+[-/ ]d+|yy/i.test(z) && cell.t === "n") s.fmt = "date";
    const cs = cell.s || {}; if (cs.font && cs.font.bold) s.b = 1; if (cs.font && cs.font.italic) s.i = 1;
    if (cs.alignment && cs.alignment.horizontal) { const h = cs.alignment.horizontal; if (h === "center") s.al = "c"; else if (h === "right") s.al = "r"; else if (h === "left") s.al = "l"; }
    const fillObj = cs.fill || (cs.patternType ? cs : null); const fg = fillObj && fillObj.fgColor && fillObj.fgColor.rgb; if (fg) { const hit = Object.entries(XL_FILL).find(([, hex]) => hex.toUpperCase() === String(fg).slice(-6).toUpperCase()); if (hit) s.bg = hit[0]; }
    if (cell.c && cell.c.length) sh.notes[A(r, c)] = { t: cell.c.map((x) => x.t).join("\n"), ts: Date.now() };
    sh.cells[A(r, c)] = Object.keys(s).length ? { v, s } : { v };
  }
  sh.rows = Math.max(1000, g.e.r + 50); sh.cols = Math.max(26, g.e.c + 3);
  return sh;
}
function sheetFromRows(rows, name) {
  const sh = makeBlankSheet(name);
  rows.slice(0, 50000).forEach((row, r) => row.slice(0, 200).forEach((v, c) => {
    if (v === "" || v === null || v === undefined) return;
    if (r === 0) { sh.cells[A(r, c)] = { v: String(v), s: { b: 1, bg: "head" } }; return; }
    const n = normalizeTyped(String(v), null); sh.cells[A(r, c)] = n.s && Object.keys(n.s).length ? { v: n.v, s: n.s } : { v: n.v };
  }));
  sh.rows = Math.max(1000, rows.length + 50); sh.cols = Math.max(26, Math.max(0, ...rows.map((r) => r.length)) + 3); sh.freezeRow = true;
  return sh;
}
function sheetToCSV(sheet, values, delim) {
  const ur = usedRange(sheet); if (!ur) return "";
  let r2 = ur.r2, c2 = ur.c2; for (const k of values.keys()) { const p = parseA1(k); if (p) { r2 = Math.max(r2, p.r); c2 = Math.max(c2, p.c); } }
  const lines = [];
  for (let r = 0; r <= r2; r++) { const row = []; for (let c = 0; c <= c2; c++) { const v = values.get(A(r, c)); row.push(csvCell(v === undefined || v === null || isSpark(v) ? "" : plainNumber(v), delim)); } lines.push(row.join(delim)); }
  return lines.join("\n");
}
