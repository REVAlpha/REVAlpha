/* =====================================================================
 * Section 4: pure workbook operations (insert/delete, sort, fill, clean)
 * ===================================================================== */
function mapSheet(wb, sid, fn) { return { ...wb, sheets: wb.sheets.map((s) => (s.id === sid ? fn(s) : s)) }; }
function patchCells(sheet, patch) {
  const cells = { ...sheet.cells };
  for (const [addr, val] of Object.entries(patch)) {
    if (val === null) { delete cells[addr]; continue; }
    const cur = cells[addr] || {};
    const next = { ...cur, ...val };
    if (val.s !== undefined) next.s = val.s;
    if ((next.v === undefined || next.v === "") && (!next.s || !Object.keys(next.s).length)) delete cells[addr];
    else cells[addr] = next;
  }
  return { ...sheet, cells };
}
function normalizeTyped(text, style) {
  const s = style ? { ...style } : {};
  if (typeof text !== "string" || isFormula(text)) return { v: text, s };
  const t = text.trim();
  if (/^-?₹\s?[\d,]*\.?\d+$/.test(t)) { const n = parseLiteral(t.replace("₹", "")); if (typeof n === "number") { if (!s.fmt) s.fmt = "inr"; return { v: String(n), s }; } }
  if (/^-?\$\s?[\d,]*\.?\d+$/.test(t)) { const n = parseLiteral(t.replace("$", "")); if (typeof n === "number") { if (!s.fmt) s.fmt = "usd"; return { v: String(n), s }; } }
  if (/^-?[\d,]*\.?\d+\s?%$/.test(t)) { const n = parseLiteral(t); if (typeof n === "number") { if (!s.fmt) s.fmt = "pct"; return { v: String(+n.toPrecision(12)), s }; } }
  if (/^-?\d{1,3}(,\d{2,3})+(\.\d+)?$/.test(t)) { const n = parseLiteral(t); if (typeof n === "number") return { v: String(n), s }; }
  if (/^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{1,2}[\s-][A-Za-z]{3,9}[\s,-]+\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})$/.test(t)) { const d = parseDateText(t); if (d !== null) { if (!s.fmt) s.fmt = "date"; return { v: String(d), s }; } }
  return { v: text, s };
}

function structuralChange(wb, sid, axis, at, count) {
  const target = wb.sheets.find((s) => s.id === sid); if (!target) return wb;
  const tname = target.name; const key = axis === "row" ? "r" : "c";
  const moveIdx = (v) => { if (count > 0) return v >= at ? v + count : v; const d = -count; if (v >= at && v < at + d) return null; return v >= at + d ? v - d : v; };
  const moveKey = (addr) => { const p = parseA1(addr); if (!p) return null; const nv = moveIdx(p[key]); if (nv === null) return null; p[key] = nv; return A(p.r, p.c); };
  const adjRange = (rg) => { if (!rg) return rg; const f = adjustForStructure("=" + rg, tname, tname, axis, at, count); return f.includes("#REF!") ? null : f.slice(1); };
  const remap = (obj) => { const o = {}; for (const [k, v] of Object.entries(obj || {})) { const nk = moveKey(k); if (nk) o[nk] = v; } return o; };
  const remapIdx = (obj) => { const o = {}; for (const [k, v] of Object.entries(obj || {})) { const nk = moveIdx(+k); if (nk !== null) o[nk] = v; } return o; };
  const sheets = wb.sheets.map((sh) => {
    const cells = {};
    for (const [addr, cell] of Object.entries(sh.cells)) {
      const v = isFormula(cell.v) ? adjustForStructure(cell.v, tname, sh.name, axis, at, count) : cell.v;
      const na = sh.id === sid ? moveKey(addr) : addr; if (na === null) continue;
      cells[na] = v === cell.v ? cell : { ...cell, v };
    }
    if (sh.id !== sid) return { ...sh, cells };
    let filter = sh.filter;
    if (filter && axis === "col") { const nc = moveIdx(filter.c); filter = nc === null ? null : { ...filter, c: nc }; }
    return {
      ...sh, cells, filter, validation: remap(sh.validation), sliders: remap(sh.sliders), notes: remap(sh.notes),
      tables: (sh.tables || []).map((t) => ({ ...t, range: adjRange(t.range), slicers: axis === "col" ? (t.slicers || []).map(moveIdx).filter((n) => n !== null) : t.slicers })).filter((t) => t.range),
      merges: (sh.merges || []).map(adjRange).filter(Boolean),
      hiddenRows: axis === "row" ? (sh.hiddenRows || []).map(moveIdx).filter((n) => n !== null) : sh.hiddenRows,
      hiddenCols: axis === "col" ? (sh.hiddenCols || []).map(moveIdx).filter((n) => n !== null) : sh.hiddenCols,
      groups: axis === "row" ? (sh.groups || []).map((g) => { const a = adjRange(A(g.r1, 0) + ":" + A(g.r2, 0)); const p = a && parseRangeA1(a); return p ? { ...g, r1: p.r1, r2: p.r2 } : null; }).filter(Boolean) : sh.groups,
      views: axis === "col" ? (sh.views || []).map((v) => { const o = { ...v }; for (const k of ["title", "groupBy", "date", "start", "end", "colorBy"]) if (typeof o[k] === "number" && o[k] >= 0) { const n = moveIdx(o[k]); o[k] = n === null ? -1 : n; } o.fields = (o.fields || []).map(moveIdx).filter((n) => n !== null); return o; }) : sh.views,
      automations: axis === "col" ? (sh.automations || []).map((a) => ({ ...a, when: { ...a.when, c: moveIdx(a.when.c) ?? -1 }, then: a.then.map((t) => (t.c === undefined ? t : { ...t, c: moveIdx(t.c) ?? -1 })) })) : sh.automations,
      cf: (sh.cf || []).map((r) => ({ ...r, range: adjRange(r.range) })).filter((r) => r.range),
      charts: (sh.charts || []).map((ch) => ({ ...ch, range: adjRange(ch.range) })).filter((ch) => ch.range),
      rows: axis === "row" ? Math.max(10, sh.rows + count) : sh.rows, cols: axis === "col" ? Math.max(5, sh.cols + count) : sh.cols,
      colW: axis === "col" ? remapIdx(sh.colW) : sh.colW, rowH: axis === "row" ? remapIdx(sh.rowH) : sh.rowH,
    };
  });
  const names = {};
  for (const [n, d] of Object.entries(wb.names || {})) { if (d.sheet !== sid) { names[n] = d; continue; } const nr = adjRange(d.ref); if (nr) names[n] = { ...d, ref: nr }; }
  return { ...wb, sheets, names };
}

/* Detect the contiguous data block below a header row that sort/dedupe act on */
function dataBlock(sheet, values, sel) {
  const ur = usedRange(sheet); if (!ur) return null;
  if (sel && sel.r2 > sel.r1) return { r1: sel.r1 === 0 ? 1 : sel.r1, r2: sel.r2, c1: 0, c2: ur.c2 };
  const isTotal = (r) => { for (let c = 0; c <= ur.c2; c++) { const v = values.get(A(r, c)); if (typeof v === "string" && /\btotal\b/i.test(v)) return true; } return false; };
  const blank = (r) => { for (let c = 0; c <= ur.c2; c++) { const cell = sheet.cells[A(r, c)]; if (cell && cell.v !== "" && cell.v !== undefined) return false; } return true; };
  let r2 = 1; while (r2 + 1 <= ur.r2 && !blank(r2 + 1) && !isTotal(r2 + 1)) r2++;
  return { r1: 1, r2, c1: 0, c2: ur.c2 };
}
function reorderRows(sheet, block, order) {
  const cells = { ...sheet.cells }; const validation = { ...sheet.validation }; const sliders = { ...sheet.sliders }; const notes = { ...(sheet.notes || {}) };
  const saved = order.map((src) => { const row = []; for (let c = block.c1; c <= block.c2; c++) { const a = A(src, c); row.push({ cell: sheet.cells[a], val: sheet.validation[a], sl: sheet.sliders[a], nt: (sheet.notes || {})[a] }); } return { src, row }; });
  for (let r = block.r1; r <= block.r2; r++) for (let c = block.c1; c <= block.c2; c++) { const a = A(r, c); delete cells[a]; delete validation[a]; delete sliders[a]; delete notes[a]; }
  saved.forEach(({ src, row }, i) => {
    const dest = block.r1 + i;
    row.forEach((o, j) => { const a = A(dest, block.c1 + j); if (o.cell) cells[a] = isFormula(o.cell.v) ? { ...o.cell, v: shiftFormula(o.cell.v, dest - src, 0) } : o.cell; if (o.val) validation[a] = o.val; if (o.sl) sliders[a] = o.sl; if (o.nt) notes[a] = o.nt; });
  });
  return { ...sheet, cells, validation, sliders, notes };
}
function sortSheet(sheet, values, block, keyCol, dir) {
  const rows = []; for (let r = block.r1; r <= block.r2; r++) rows.push(r);
  rows.sort((a, b) => { const x = values.get(A(a, keyCol)) ?? null, y = values.get(A(b, keyCol)) ?? null; if (x === null && y !== null) return 1; if (y === null && x !== null) return -1; const k = cmp(isErr(x) ? x.err : x, isErr(y) ? y.err : y); return dir === "desc" ? -k : k; });
  return reorderRows(sheet, block, rows);
}
function removeDuplicateRows(sheet, values, block, cols) {
  const seen = new Set(); const keep = []; let removed = 0;
  for (let r = block.r1; r <= block.r2; r++) {
    const k = cols.map((c) => toStr(values.get(A(r, c)) ?? "").trim().toLowerCase()).join("\u0001");
    if (cols.every((c) => (values.get(A(r, c)) ?? "") === "")) { keep.push(r); continue; }
    if (seen.has(k)) { removed++; continue; } seen.add(k); keep.push(r);
  }
  if (!removed) return { sheet, removed };
  let next = reorderRows(sheet, { ...block, r2: block.r1 + keep.length - 1 }, keep);
  const cells = { ...next.cells }; for (let r = block.r1 + keep.length; r <= block.r2; r++) for (let c = block.c1; c <= block.c2; c++) delete cells[A(r, c)];
  next = { ...next, cells };
  return { sheet: next, removed };
}

/* Fill handle: series detection + relative formula shifting */
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TRAIL_NUM = /^(.*?)(\d+)$/;
function seriesValue(seq, k, forward) {
  const lits = seq.map((s) => (s && s.v !== undefined ? s.v : ""));
  const nums = lits.map((v) => (isFormula(v) ? null : parseLiteral(v)));
  if (lits.every((v, i) => typeof nums[i] === "number" && v !== "")) {
    const n = nums.length; const step = n > 1 ? (nums[n - 1] - nums[0]) / (n - 1) : 1;
    const v = forward ? nums[n - 1] + step * k : nums[0] - step * k; return String(+v.toPrecision(12));
  }
  if (lits.every((v) => ISO_RE.test(v))) {
    const ds = lits.map((v) => Date.UTC(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10)));
    const n = ds.length; const step = n > 1 ? (ds[n - 1] - ds[0]) / (n - 1) : 86400000; const t = forward ? ds[n - 1] + step * k : ds[0] - step * k;
    const d = new Date(t); return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
  }
  if (lits.length === 1 && TRAIL_NUM.test(lits[0]) && !isFormula(lits[0])) { const m = TRAIL_NUM.exec(lits[0]); const nv = Math.max(0, +m[2] + (forward ? k : -k)); return m[1] + String(nv).padStart(m[2].length, "0"); }
  return null;
}
function fillFrom(sheet, src, dst) {
  const patch = {};
  const vertical = dst.c1 === src.c1 && dst.c2 === src.c2;
  if (vertical) {
    const n = src.r2 - src.r1 + 1; const down = dst.r2 > src.r2;
    for (let c = src.c1; c <= src.c2; c++) {
      const seq = []; for (let r = src.r1; r <= src.r2; r++) seq.push(sheet.cells[A(r, c)]);
      const anyFormula = seq.some((s) => s && isFormula(s.v));
      const targets = []; if (down) for (let r = src.r2 + 1; r <= dst.r2; r++) targets.push(r); else for (let r = src.r1 - 1; r >= dst.r1; r--) targets.push(r);
      targets.forEach((t, idx) => {
        const k = idx + 1; const srcRow = down ? src.r1 + ((t - src.r1) % n) : src.r2 - ((src.r2 - t) % n); const base = sheet.cells[A(srcRow, c)];
        let v;
        if (anyFormula || !base) v = base ? (isFormula(base.v) ? shiftFormula(base.v, t - srcRow, 0) : base.v) : "";
        else v = seriesValue(seq, k, down) ?? base.v;
        patch[A(t, c)] = v === "" && !(base && base.s) ? null : { v, s: base && base.s ? { ...base.s } : undefined };
      });
    }
  } else {
    const n = src.c2 - src.c1 + 1; const right = dst.c2 > src.c2;
    for (let r = src.r1; r <= src.r2; r++) {
      const seq = []; for (let c = src.c1; c <= src.c2; c++) seq.push(sheet.cells[A(r, c)]);
      const anyFormula = seq.some((s) => s && isFormula(s.v));
      const targets = []; if (right) for (let c = src.c2 + 1; c <= dst.c2; c++) targets.push(c); else for (let c = src.c1 - 1; c >= dst.c1; c--) targets.push(c);
      targets.forEach((t, idx) => {
        const k = idx + 1; const srcCol = right ? src.c1 + ((t - src.c1) % n) : src.c2 - ((src.c2 - t) % n); const base = sheet.cells[A(r, srcCol)];
        let v;
        if (anyFormula || !base) v = base ? (isFormula(base.v) ? shiftFormula(base.v, 0, t - srcCol) : base.v) : "";
        else v = seriesValue(seq, k, right) ?? base.v;
        patch[A(r, t)] = v === "" && !(base && base.s) ? null : { v, s: base && base.s ? { ...base.s } : undefined };
      });
    }
  }
  for (const k of Object.keys(patch)) if (patch[k] && patch[k].s === undefined) delete patch[k].s;
  return patchCells(sheet, patch);
}
function fillDownBlanks(sheet, g) {
  const patch = {}; let filled = 0;
  for (let c = g.c1; c <= g.c2; c++) {
    let last = null; let lastRow = -1;
    for (let r = g.r1; r <= g.r2; r++) {
      const cell = sheet.cells[A(r, c)];
      if (cell && cell.v !== "" && cell.v !== undefined) { last = cell; lastRow = r; continue; }
      if (last) { patch[A(r, c)] = { v: isFormula(last.v) ? shiftFormula(last.v, r - lastRow, 0) : last.v, s: last.s ? { ...last.s } : {} }; filled++; }
    }
  }
  return { sheet: patchCells(sheet, patch), filled };
}
function trimCells(sheet, g) {
  const patch = {}; let n = 0;
  for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) { const cell = sheet.cells[A(r, c)]; if (!cell || typeof cell.v !== "string" || isFormula(cell.v)) continue; const t = cell.v.trim().replace(/\s+/g, " "); if (t !== cell.v) { patch[A(r, c)] = { v: t }; n++; } }
  return { sheet: patchCells(sheet, patch), n };
}
function splitColumn(sheet, g, c, delim) {
  const patch = {}; let maxParts = 1;
  for (let r = g.r1; r <= g.r2; r++) {
    const cell = sheet.cells[A(r, c)]; if (!cell || typeof cell.v !== "string" || isFormula(cell.v)) continue;
    const parts = cell.v.split(delim).map((x) => x.trim()); if (parts.length < 2) continue;
    maxParts = Math.max(maxParts, parts.length);
    parts.forEach((p, j) => { patch[A(r, c + j)] = { v: p }; });
  }
  return { sheet: patchCells(sheet, patch), parts: maxParts };
}
