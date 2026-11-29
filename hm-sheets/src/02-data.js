/* =====================================================================
 * Section 2: starter workbook, blank workbook, persistence helpers
 * ===================================================================== */
const PT = "'Portfolio Tracker'!";
function setCell(cells, addr, v, s) { cells[addr] = s ? { v, s } : { v }; }
function makeStarterWorkbook() {
  const p = {}; const ms = {};
  const head = ["Property ID", "Property", "City", "Rooms", "Occupancy %", "ARR (₹)", "Room Nights", "RevPAR (₹)", "OTA Share %", "Gross Revenue (₹)", "Net Revenue (₹)", "Status", "Contract Signed", "Occ Trend (6 mo)", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
  head.forEach((h, c) => setCell(p, A(0, c), h, { b: 1, bg: "head" }));
  const rows = [
    ["HM-MUM-01", "Juhu Shoreline Hotel", "Mumbai", 84, 0.82, 9400, 0.46, "Active", true, [0.71, 0.74, 0.69, 0.77, 0.8, 0.82]],
    ["HM-MUM-02", "Andheri Business Suites", "Mumbai", 120, 0.76, 6900, 0.52, "Active", true, [0.68, 0.7, 0.66, 0.72, 0.75, 0.76]],
    ["HM-LON-01", "Lonavala Hills Retreat", "Lonavala", 46, 0.64, 7800, 0.61, "Active", true, [0.81, 0.86, 0.79, 0.58, 0.6, 0.64]],
    ["HM-LON-02", "Khandala Valley Resort", "Lonavala", 38, 0.58, 6500, 0.66, "Review", false, [0.74, 0.8, 0.72, 0.52, 0.55, 0.58]],
    ["HM-GOA-01", "Candolim Sands Resort", "Goa", 52, 0.71, 8800, 0.58, "Active", true, [0.48, 0.42, 0.45, 0.51, 0.63, 0.71]],
    ["HM-GOA-02", "Palolem Cove Villas", "Goa", 24, 0.67, 9900, 0.63, "Active", false, [0.39, 0.35, 0.37, 0.44, 0.58, 0.67]],
    ["HM-JAI-01", "Pink City Haveli", "Jaipur", 40, 0.69, 6100, 0.55, "Active", true, [0.52, 0.49, 0.5, 0.57, 0.64, 0.69]],
    ["HM-JAI-02", "Amer View Inn", "Jaipur", 32, 0.61, 5400, 0.7, "Paused", false, [0.5, 0.46, 0.47, 0.51, 0.56, 0.61]],
    ["HM-UDA-01", "Lake Pichola Heritage Palace", "Udaipur", 28, 0.73, 28000, 0.34, "Active", true, [0.55, 0.51, 0.53, 0.6, 0.68, 0.73]],
    ["HM-UDA-02", "Fateh Sagar Courtyard", "Udaipur", 36, 0.66, 7200, 0.59, "Review", true, [0.5, 0.47, 0.49, 0.55, 0.61, 0.66]],
  ];
  rows.forEach((row, i) => {
    const r = i + 1; const n = r + 1;
    setCell(p, A(r, 0), row[0]); setCell(p, A(r, 1), row[1]); setCell(p, A(r, 2), row[2]);
    setCell(p, A(r, 3), String(row[3]));
    setCell(p, A(r, 4), String(row[4]), { fmt: "pct" });
    setCell(p, A(r, 5), String(row[5]), { fmt: "inr" });
    setCell(p, A(r, 6), `=ROUND(D${n}*E${n}*DaysInMonth,0)`, { fmt: "num" });
    setCell(p, A(r, 7), `=F${n}*E${n}`, { fmt: "inr" });
    setCell(p, A(r, 8), String(row[6]), { fmt: "pct" });
    setCell(p, A(r, 9), `=G${n}*F${n}`, { fmt: "inr" });
    setCell(p, A(r, 10), `=J${n}-J${n}*I${n}*OTACommission`, { fmt: "inr" });
    setCell(p, A(r, 11), row[7], { type: "status" });
    setCell(p, A(r, 12), row[8] ? "TRUE" : "FALSE", { type: "checkbox", al: "center" });
    setCell(p, A(r, 13), `=SPARKLINE(O${n}:T${n})`);
    row[9].forEach((v, j) => setCell(p, A(r, 14 + j), String(v), { fmt: "pct" }));
  });
  // Deliberate audit catches in the sample: a typed-over total and an inconsistent formula.
  setCell(p, "J8", "5050800", { fmt: "inr" });
  setCell(p, "K6", "=J6-J6*I6*0.18", { fmt: "inr" });
  const T = { b: 1, bg: "total" };
  setCell(p, "B12", "Portfolio Total", T);
  setCell(p, "D12", "=SUM(D2:D11)", T);
  setCell(p, "E12", "=G12/(D12*DaysInMonth)", { ...T, fmt: "pct" });
  setCell(p, "F12", "=J12/G12", { ...T, fmt: "inr" });
  setCell(p, "G12", "=SUM(G2:G11)", { ...T, fmt: "num" });
  setCell(p, "H12", "=F12*E12", { ...T, fmt: "inr" });
  setCell(p, "I12", "=SUMPRODUCT(I2:I11,J2:J11)/J12", { ...T, fmt: "pct" });
  setCell(p, "J12", "=SUM(J2:J11)", { ...T, fmt: "inr" });
  setCell(p, "K12", "=SUM(K2:K11)", { ...T, fmt: "inr" });
  setCell(p, "L12", '=COUNTIF(L2:L11,"Active")&" active"', T);
  setCell(p, "M12", '=COUNTIF(M2:M11,TRUE)&" / "&COUNTA(M2:M11)', { ...T, al: "center" });
  setCell(p, "N12", "=SPARKLINE(K2:K11,\"bar\")", T);
  setCell(p, "A14", "Sample data for illustration. RevPAR = ARR × Occupancy %. Net Revenue = Gross − (Gross × OTA Share × OTACommission).", { i: 1, c: "muted" });

  const B = { b: 1 }; const H = { b: 1, bg: "head" };
  setCell(ms, "A1", "Management Summary", { b: 1, size: "lg" });
  ms.C1 = { v: "=TODAY()", s: { fmt: "date", c: "muted", al: "right" } };
  setCell(ms, "A3", "Assumptions", H); setCell(ms, "B3", "Value", H);
  setCell(ms, "A4", "OTA Commission %"); setCell(ms, "B4", "0.18", { fmt: "pct" });
  setCell(ms, "A5", "Target Occupancy %"); setCell(ms, "B5", "0.75", { fmt: "pct" });
  setCell(ms, "A6", "Days in Month"); setCell(ms, "B6", "30");
  setCell(ms, "A8", "Portfolio KPIs", H); setCell(ms, "B8", "This Month", H);
  setCell(ms, "A9", "Total Gross Revenue"); setCell(ms, "B9", `=SUM(${PT}J2:J11)`, { fmt: "inr", b: 1 });
  setCell(ms, "A10", "Total Net Revenue"); setCell(ms, "B10", `=SUM(${PT}K2:K11)`, { fmt: "inr", b: 1 });
  setCell(ms, "A11", "Avg Occupancy (room-weighted)"); setCell(ms, "B11", `=SUM(${PT}G2:G11)/(SUM(${PT}D2:D11)*DaysInMonth)`, { fmt: "pct" });
  setCell(ms, "A12", "Avg ARR"); setCell(ms, "B12", `=B9/SUM(${PT}G2:G11)`, { fmt: "inr" });
  setCell(ms, "A13", "Portfolio RevPAR"); setCell(ms, "B13", "=B12*B11", { fmt: "inr" });
  setCell(ms, "A14", "Top Property (Net Revenue)"); setCell(ms, "B14", `=XLOOKUP(MAX(${PT}K2:K11),${PT}K2:K11,${PT}B2:B11)`, B);
  setCell(ms, "A15", "Active Properties"); setCell(ms, "B15", `=COUNTIFS(${PT}L2:L11,"Active")`);
  setCell(ms, "A16", "Gross Revenue at Target Occ"); setCell(ms, "B16", `=SUMPRODUCT(${PT}D2:D11,${PT}F2:F11)*TargetOcc*DaysInMonth`, { fmt: "inr", b: 1 });
  setCell(ms, "A17", "Upside vs Actual"); setCell(ms, "B17", "=B16-B9", { fmt: "inr" });
  setCell(ms, "A18", "Upside %"); setCell(ms, "B18", "=IFERROR(B17/B9,0)", { fmt: "pct" });
  ["City", "Net Revenue (₹)", "Properties", "Rooms", "Avg Occ", "Share of Net"].forEach((h, c) => setCell(ms, A(19, c), h, H));
  setCell(ms, "A21", `=UNIQUE(${PT}C2:C11)`);
  for (let r = 21; r <= 25; r++) {
    setCell(ms, "B" + r, `=SUMIFS(${PT}$K$2:$K$11,${PT}$C$2:$C$11,A${r})`, { fmt: "inr" });
    setCell(ms, "C" + r, `=COUNTIF(${PT}$C$2:$C$11,A${r})`, { al: "center" });
    setCell(ms, "D" + r, `=SUMIFS(${PT}$D$2:$D$11,${PT}$C$2:$C$11,A${r})`);
    setCell(ms, "E" + r, `=SUMIFS(${PT}$G$2:$G$11,${PT}$C$2:$C$11,A${r})/(D${r}*DaysInMonth)`, { fmt: "pct" });
    setCell(ms, "F" + r, `=B${r}/$B$10`, { type: "progress" });
  }
  setCell(ms, "A27", "Property Lookup", H); setCell(ms, "B27", "", H);
  setCell(ms, "A28", "Property ID"); setCell(ms, "B28", "HM-GOA-01", { bg: "input" });
  setCell(ms, "A29", "Property"); setCell(ms, "B29", `=XLOOKUP(B28,${PT}A2:A11,${PT}B2:B11,"Not found")`);
  setCell(ms, "A30", "Net Revenue"); setCell(ms, "B30", `=XLOOKUP(B28,${PT}A2:A11,${PT}K2:K11,0)`, { fmt: "inr" });
  setCell(ms, "A31", "Status"); setCell(ms, "B31", `=XLOOKUP(B28,${PT}A2:A11,${PT}L2:L11,"-")`, { type: "status" });
  setCell(ms, "A33", "Active properties, A to Z", H);
  setCell(ms, "A34", `=SORT(FILTER(${PT}B2:B11,${PT}L2:L11="Active"))`);

  const s1 = { id: "s_portfolio", name: "Portfolio Tracker", cells: p, colW: { 0: 104, 1: 210, 2: 92, 3: 66, 4: 96, 5: 96, 6: 104, 7: 100, 8: 96, 9: 136, 10: 136, 11: 104, 12: 120, 13: 132 }, rowH: {}, rows: 1000, cols: 26, freezeRow: true, freezeCol: true, notes: { L5: { t: "Rate parity issue on two OTAs. Review before Dec pricing.", ts: 0 } },
    cf: [{ id: "cf1", range: "E2:E11", type: "heat", color: "emerald" }, { id: "cf2", range: "I2:I11", type: "gt", value: "0.6", color: "rose" }, { id: "cf3", range: "K2:K11", type: "bar", color: "amber" }],
    validation: Object.fromEntries(Array.from({ length: 10 }, (_, i) => ["L" + (i + 2), ["Active", "Review", "Paused"]])), sliders: {}, filter: null,
    charts: [{ id: "ch1", type: "bar", range: "B1:K11", title: "Net Revenue by Property", show: ["Net Revenue (₹)"] }] };
  const s2 = { id: "s_summary", name: "Management Summary", cells: ms, colW: { 0: 230, 1: 170, 2: 110, 3: 90, 4: 100, 5: 150 }, rowH: { 0: 34 }, rows: 1000, cols: 26, freezeRow: false, freezeCol: false, notes: { B5: { t: "Drag this slider to test occupancy scenarios. Goal Seek can solve it for a revenue target.", ts: 0 } },
    cf: [], validation: { B28: rows.map((r) => r[0]) }, sliders: { B5: { min: 0.5, max: 0.95, step: 0.01 } }, filter: null,
    charts: [{ id: "ch2", type: "donut", range: "A20:B25", title: "Net Revenue by City", show: null }] };
  // Revenue Actions: a Notion-style task database for views, pages, forms and automations
  const t = {}; const TH = { b: 1, bg: "head" };
  ["Task", "Property", "Owner", "Status", "Priority", "Start", "Due", "Impact (₹)", "Done", "Completed"].forEach((h, c) => setCell(t, A(0, c), h, TH));
  const tasks = [
    ["Raise weekend BAR by 8%", "Juhu Shoreline Hotel", "Revenue Manager", "In progress", "High", "2026-11-24", "2026-12-02", 450000, false, ""],
    ["Launch direct-booking offer", "Lonavala Hills Retreat", "Marketing", "To do", "High", "2026-12-01", "2026-12-12", 300000, false, ""],
    ["Fix rate parity on two OTAs", "Khandala Valley Resort", "Revenue Manager", "In progress", "High", "2026-11-26", "2026-11-30", 180000, false, ""],
    ["Christmas package pricing", "Candolim Sands Resort", "Sales", "To do", "Medium", "2026-12-03", "2026-12-15", 520000, false, ""],
    ["Renegotiate OTA commission", "Amer View Inn", "GM", "To do", "Medium", "2026-12-05", "2026-12-20", 150000, false, ""],
    ["Refresh OTA photos and content", "Fateh Sagar Courtyard", "Marketing", "Done", "Low", "2026-11-10", "2026-11-21", 90000, true, "2026-11-21"],
    ["Corporate rate contracts 2027", "Andheri Business Suites", "Sales", "In progress", "High", "2026-11-18", "2026-12-10", 800000, false, ""],
    ["Wedding season block pricing", "Lake Pichola Heritage Palace", "Revenue Manager", "Done", "High", "2026-11-03", "2026-11-17", 1200000, true, "2026-11-17"],
  ];
  const ds = (iso) => String(parseDateText(iso));
  tasks.forEach((row, i) => {
    const r = i + 1;
    setCell(t, A(r, 0), row[0]); setCell(t, A(r, 1), row[1]); setCell(t, A(r, 2), row[2]);
    setCell(t, A(r, 3), row[3], { type: "status" }); setCell(t, A(r, 4), row[4], { type: "status" });
    setCell(t, A(r, 5), ds(row[5]), { fmt: "date" }); setCell(t, A(r, 6), ds(row[6]), { fmt: "date" });
    setCell(t, A(r, 7), String(row[7]), { fmt: "inr" }); setCell(t, A(r, 8), row[8] ? "TRUE" : "FALSE", { type: "checkbox", al: "c" });
    if (row[9]) setCell(t, A(r, 9), ds(row[9]), { fmt: "date" }); else setCell(t, A(r, 9), "", { fmt: "date" });
  });
  const tv = {}; for (let r = 1; r <= 40; r++) { tv["D" + (r + 1)] = ["To do", "In progress", "Done"]; tv["E" + (r + 1)] = ["High", "Medium", "Low"]; }
  const s3 = { id: "s_actions", name: "Revenue Actions", cells: t, notes: {}, colW: { 0: 250, 1: 200, 2: 140, 3: 110, 4: 90, 5: 108, 6: 108, 7: 120, 8: 70, 9: 112 }, rowH: {}, rows: 1000, cols: 26, freezeRow: true, freezeCol: true,
    cf: [], validation: tv, sliders: {}, filter: null, charts: [],
    views: [
      { id: "v_board", type: "board", name: "Board", groupBy: 3, title: 0, fields: [1, 2, 4, 6, 7] },
      { id: "v_cal", type: "calendar", name: "Calendar", date: 6, title: 0, fields: [1, 3] },
      { id: "v_time", type: "timeline", name: "Timeline", start: 5, end: 6, title: 0, fields: [3], colorBy: 3 },
    ],
    activeView: "v_board",
    pages: { "k:Raise weekend BAR by 8%": { body: "## Why\nWeekend pickup at Juhu is 12 points ahead of last year while BAR is flat.\n\n## Plan\n[x] Pull comp-set weekend rates\n[x] Check last 4 weekends' pickup\n[ ] Push +8% on Fri–Sat BAR in the channel manager\n[ ] Review pickup after 7 days\n\n> Owner: Revenue Manager. Revert if weekend pickup slows below last year.", ts: 0 } },
    automations: [{ id: "au1", on: true, when: { c: 3, op: "becomes", value: "Done" }, then: [{ type: "set", c: 8, value: "TRUE" }, { type: "set", c: 9, value: "today" }, { type: "notify", value: "Marked done. Completed date stamped." }] }],
  };
  // Daily Occupancy: 120 days of sample portfolio occupancy for Forecast Sheet, Python and QUERY demos
  const dd = {}; const DH = { b: 1, bg: "head" };
  ["Date", "Occupancy %", "Rooms Sold", "ADR (₹)", "Room Revenue (₹)"].forEach((h, c) => setCell(dd, A(0, c), h, DH));
  const d0 = parseDateText("2026-08-01"); let seed = 7; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let i = 0; i < 120; i++) {
    const d = d0 + i; const w = ymd(d).w; const weekend = w === 5 || w === 6; const trend = 0.58 + i * 0.0013; const occ = Math.min(0.97, trend + (weekend ? 0.16 : 0) + (rnd() - 0.5) * 0.06);
    const sold = Math.round(500 * occ); const adr = Math.round(7600 + (weekend ? 1400 : 0) + i * 6 + (rnd() - 0.5) * 500); const r = i + 1;
    setCell(dd, A(r, 0), String(d), { fmt: "date" }); setCell(dd, A(r, 1), String(+occ.toFixed(4)), { fmt: "pct" }); setCell(dd, A(r, 2), String(sold)); setCell(dd, A(r, 3), String(adr), { fmt: "inr" }); setCell(dd, A(r, 4), `=C${r + 1}*D${r + 1}`, { fmt: "inr" });
  }
  setCell(dd, "G1", "Average occupancy by weekday (GROUPBY)", DH); setCell(dd, "H1", "", DH);
  setCell(dd, "G2", '=GROUPBY(TEXT(A2:A121,"ddd"),B2:B121,AVERAGE,0,0,-2)');
  setCell(dd, "G11", "Best 5 days by revenue (QUERY)", DH); setCell(dd, "H11", "", DH);
  setCell(dd, "G12", '=QUERY(A1:E121,"select A, E order by E desc limit 5")');
  setCell(dd, "G19", "Detected seasonality", DH); setCell(dd, "G20", "=FORECAST.ETS.SEASONALITY(B2:B121,A2:A121)");
  setCell(dd, "G22", "RevPAR via your LAMBDA", DH); setCell(dd, "G23", "=REVPAR(AVERAGE(D2:D121),AVERAGE(B2:B121))", { fmt: "inr" });
  for (let r = 2; r <= 9; r++) { setCell(dd, "H" + r, "", { fmt: "pct" }); }
  for (let r = 13; r <= 17; r++) { setCell(dd, "G" + r, "", { fmt: "date" }); setCell(dd, "H" + r, "", { fmt: "inr" }); }
  const s4 = { id: "s_daily", name: "Daily Occupancy", cells: dd, notes: { G2: { t: "Excel 2024 GROUPBY: one formula builds a summary table that spills.", ts: 0 } }, colW: { 0: 110, 1: 110, 2: 96, 3: 100, 4: 140, 6: 210, 7: 120 }, rowH: {}, rows: 1000, cols: 26, freezeRow: true, freezeCol: false, freezeRows: 1, freezeCols: 0,
    cf: [{ id: "cfd", range: "B2:B121", type: "heat", color: "emerald" }], validation: {}, sliders: {}, filter: null, charts: [{ id: "chd", type: "line", range: "A1:B121", title: "Occupancy % (daily)", show: null }], views: [], pages: {}, automations: [], tables: [{ name: "Daily", range: "A1:E121", totals: false, banded: true, slicers: [] }], merges: [], hiddenRows: [], hiddenCols: [], groups: [] };
  s2.protect = [{ id: "pr1", range: "B4", note: "OTA commission — owner only" }, { id: "pr2", range: "B6", note: "Days in month — owner only" }];
  s1.tables = [{ name: "Hotels", range: "A1:T11", totals: false, banded: false, slicers: [2, 11] }];
  s3.tables = [{ name: "Actions", range: "A1:J9", totals: false, banded: true, slicers: [2, 6] }];
  s1.views = [{ id: "v_pboard", type: "board", name: "Status board", groupBy: 11, title: 1, fields: [2, 4, 5, 10] }, { id: "v_pgal", type: "gallery", name: "Gallery", title: 1, fields: [2, 3, 4, 7, 10, 11] }];
  return {
    version: 2, title: "HM Portfolio Workbook — Nov 2026", sheets: [s1, s2, s3, s4], activeSheet: s1.id, scenarios: [], macros: [],
    names: { OTACommission: { sheet: s2.id, ref: "B4" }, TargetOcc: { sheet: s2.id, ref: "B5" }, DaysInMonth: { sheet: s2.id, ref: "B6" }, REVPAR: { formula: "=LAMBDA(arr, occ, arr * occ)", desc: "RevPAR = ARR × Occupancy %" }, NETREV: { formula: "=LAMBDA(gross, share, gross - gross * share * OTACommission)", desc: "Net revenue after OTA commission" } },
    snapshots: [], log: [],
  };
}
function makeBlankSheet(name) { return { id: "s_" + uid(), name, cells: {}, notes: {}, views: [], activeView: "grid", pages: {}, automations: [], tables: [], merges: [], hiddenRows: [], hiddenCols: [], groups: [], protect: [], comments: {}, colW: {}, rowH: {}, rows: 1000, cols: 26, freezeRow: false, freezeCol: false, cf: [], validation: {}, sliders: {}, filter: null, charts: [] }; }
function makeBlankWorkbook() { const s = makeBlankSheet("Sheet1"); return { version: 2, title: "Untitled Workbook", sheets: [s], activeSheet: s.id, names: {}, snapshots: [], log: [], scenarios: [], macros: [] }; }

const LS = {
  get(k, d) { try { const v = window.localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { window.localStorage.removeItem(k); } catch (e) { /* storage blocked */ } },
};
function validWorkbook(w) { return w && Array.isArray(w.sheets) && w.sheets.length && w.sheets.every((s) => s && s.id && s.name && s.cells && typeof s.cells === "object"); }
function normalizeWorkbook(w) {
  const out = { version: 2, title: w.title || "Untitled Workbook", names: w.names || {}, snapshots: Array.isArray(w.snapshots) ? w.snapshots : [], log: Array.isArray(w.log) ? w.log.slice(-500) : [], scenarios: Array.isArray(w.scenarios) ? w.scenarios : [], macros: Array.isArray(w.macros) ? w.macros : [], activeSheet: w.activeSheet };
  out.sheets = w.sheets.map((s) => { const o = { colW: {}, rowH: {}, rows: 1000, cols: 26, freezeRow: false, freezeCol: false, cf: [], validation: {}, sliders: {}, notes: {}, filter: null, charts: [], views: [], activeView: "grid", pages: {}, automations: [], tables: [], merges: [], hiddenRows: [], hiddenCols: [], groups: [], protect: [], comments: {}, ...s }; o.rows = Math.max(o.rows || 0, 1000); if (!o.notes) o.notes = {}; return o; });
  if (!out.sheets.find((s) => s.id === out.activeSheet)) out.activeSheet = out.sheets[0].id;
  return out;
}
