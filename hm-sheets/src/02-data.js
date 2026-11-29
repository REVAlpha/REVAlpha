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
  return {
    version: 2, title: "HM Portfolio Workbook — Nov 2026", sheets: [s1, s2], activeSheet: s1.id,
    names: { OTACommission: { sheet: s2.id, ref: "B4" }, TargetOcc: { sheet: s2.id, ref: "B5" }, DaysInMonth: { sheet: s2.id, ref: "B6" } },
    snapshots: [], log: [],
  };
}
function makeBlankSheet(name) { return { id: "s_" + uid(), name, cells: {}, notes: {}, colW: {}, rowH: {}, rows: 1000, cols: 26, freezeRow: false, freezeCol: false, cf: [], validation: {}, sliders: {}, filter: null, charts: [] }; }
function makeBlankWorkbook() { const s = makeBlankSheet("Sheet1"); return { version: 2, title: "Untitled Workbook", sheets: [s], activeSheet: s.id, names: {}, snapshots: [], log: [] }; }

const LS = {
  get(k, d) { try { const v = window.localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { window.localStorage.removeItem(k); } catch (e) { /* storage blocked */ } },
};
function validWorkbook(w) { return w && Array.isArray(w.sheets) && w.sheets.length && w.sheets.every((s) => s && s.id && s.name && s.cells && typeof s.cells === "object"); }
function normalizeWorkbook(w) {
  const out = { version: 2, title: w.title || "Untitled Workbook", names: w.names || {}, snapshots: Array.isArray(w.snapshots) ? w.snapshots : [], log: Array.isArray(w.log) ? w.log.slice(-500) : [], activeSheet: w.activeSheet };
  out.sheets = w.sheets.map((s) => { const o = { colW: {}, rowH: {}, rows: 1000, cols: 26, freezeRow: false, freezeCol: false, cf: [], validation: {}, sliders: {}, notes: {}, filter: null, charts: [], ...s }; o.rows = Math.max(o.rows || 0, 1000); if (!o.notes) o.notes = {}; return o; });
  if (!out.sheets.find((s) => s.id === out.activeSheet)) out.activeSheet = out.sheets[0].id;
  return out;
}
