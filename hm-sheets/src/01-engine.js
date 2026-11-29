/* =====================================================================
 * HM Sheets — Hospitality Minds
 * Single-file React app. Section 1: spreadsheet engine (no eval()).
 * Tokenizer -> recursive-descent AST parser -> lazy memoized evaluator
 * with spill support, dependency graph and DFS cycle detection.
 * ===================================================================== */

/* ---------- addresses ---------- */
const COLNAME_CACHE = [];
const colName = (c) => { if (c < 2000 && COLNAME_CACHE[c]) return COLNAME_CACHE[c]; let s = ""; let n = c + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } if (c < 2000) COLNAME_CACHE[c] = s; return s; };
const colIndex = (s) => { let c = 0; for (const ch of s.toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64); return c - 1; };
const A = (r, c) => colName(c) + (r + 1);
const parseA1 = (a) => {
  const s = typeof a === "string" ? a : String(a); let i = 0; const n = s.length; let c = 0, letters = 0, r = 0, digits = 0;
  while (i < n && s.charCodeAt(i) === 32) i++; if (s.charCodeAt(i) === 36) i++;
  for (; i < n; i++) { let ch = s.charCodeAt(i); if (ch >= 97 && ch <= 122) ch -= 32; if (ch >= 65 && ch <= 90) { c = c * 26 + (ch - 64); letters++; } else break; }
  if (!letters || letters > 3) return null; if (s.charCodeAt(i) === 36) i++;
  for (; i < n; i++) { const ch = s.charCodeAt(i); if (ch >= 48 && ch <= 57) { r = r * 10 + (ch - 48); digits++; } else break; }
  while (i < n && s.charCodeAt(i) === 32) i++;
  if (!digits || i !== n || r < 1) return null; return { r: r - 1, c: c - 1 };
};
const parseRangeA1 = (s) => {
  const t = String(s).trim(); const parts = t.split(":");
  const a = parseA1(parts[0]); if (!a) return null;
  const b = parts[1] ? parseA1(parts[1]) : a; if (!b) return null;
  return { r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
};
const rangeA1 = (g) => (g.r1 === g.r2 && g.c1 === g.c2 ? A(g.r1, g.c1) : A(g.r1, g.c1) + ":" + A(g.r2, g.c2));
const isFormula = (raw) => typeof raw === "string" && raw.length > 1 && raw[0] === "=";
const quoteSheet = (name) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !/^[A-Za-z]{1,3}\d+$/.test(name) ? name : "'" + name.replace(/'/g, "''") + "'");

/* ---------- values ---------- */
class FErr { constructor(code, msg) { this.err = code; this.msg = msg || ""; } toString() { return this.err; } }
const ERR = (code, msg) => new FErr(code, msg);
const isErr = (v) => v instanceof FErr;
const isArr = (v) => Array.isArray(v) && Array.isArray(v[0]);
const isSpark = (v) => v && typeof v === "object" && v.spark;
const DATE_FN_RE = /^=\s*(TODAY|DATE|NOW|EOMONTH|EDATE|WORKDAY|DATEVALUE)\s*\(/i;
const ERROR_CODES = ["#DIV/0!", "#REF!", "#VALUE!", "#NAME?", "#CIRCULAR!", "#SPILL!", "#N/A", "#NUM!", "#ERROR!"];

const parseLiteral = (raw) => {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number" || typeof raw === "boolean") return raw;
  const s = String(raw);
  if (s === "") return null;
  const t = s.trim();
  if (/^(true|false)$/i.test(t)) return /^true$/i.test(t);
  const pm = /^([-+]?)[₹$]?\s?([\d,]*\.?\d+(?:[eE][-+]?\d+)?)\s*(%?)$/.exec(t);
  if (pm && /\d/.test(pm[2]) && (pm[2].indexOf(",") < 0 || /^\d{1,3}(,\d{2,3})*(\.\d+)?$/.test(pm[2]))) {
    let n = parseFloat(pm[2].replace(/,/g, "")); if (pm[1] === "-") n = -n; if (pm[3]) n /= 100; return n;
  }
  if (ERROR_CODES.includes(t.toUpperCase())) return ERR(t.toUpperCase());
  return s;
};

/* ---------- tokenizer ---------- */
const REF_RE = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)/;
const ID_RE = /^[A-Za-z_\\][A-Za-z0-9_.]*/;
function mkRef(sheet, sheetText, m, s, e) {
  return { t: "ref", sheet, sheetText, ac: m[1] === "$", c: colIndex(m[2]), ar: m[3] === "$", r: +m[4] - 1, s, e };
}
function tokenize(src) {
  const toks = []; let i = 0; const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") { i++; continue; }
    const start = i; const rest = src.slice(i);
    if (ch === '"') {
      let s = ""; i++; let closed = false;
      while (i < n) { if (src[i] === '"') { if (src[i + 1] === '"') { s += '"'; i += 2; continue; } i++; closed = true; break; } s += src[i++]; }
      if (!closed) throw ERR("#ERROR!", "Unclosed text in quotes");
      toks.push({ t: "str", v: s, s: start, e: i }); continue;
    }
    if (ch === "'") {
      const m = /^'((?:[^']|'')+)'!/.exec(rest);
      if (!m) throw ERR("#ERROR!", "Bad sheet reference");
      const after = rest.slice(m[0].length); const rm = REF_RE.exec(after);
      if (!rm) throw ERR("#REF!", "Bad reference after sheet name");
      const len = m[0].length + rm[0].length;
      toks.push(mkRef(m[1].replace(/''/g, "'"), m[0], rm, start, start + len)); i += len; continue;
    }
    if (ch === "#") {
      const m = /^#(REF!|DIV\/0!|VALUE!|NAME\?|N\/A|NUM!|CIRCULAR!|SPILL!|ERROR!)/i.exec(rest);
      if (!m) throw ERR("#ERROR!", "Unexpected #");
      toks.push({ t: "err", v: m[0].toUpperCase(), s: start, e: start + m[0].length }); i += m[0].length; continue;
    }
    const nm = /^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(rest);
    if (nm && !/^[A-Za-z_]/.test(rest.slice(nm[0].length))) { toks.push({ t: "num", v: parseFloat(nm[0]), s: start, e: start + nm[0].length }); i += nm[0].length; continue; }
    if (ch === "$") {
      const rm = REF_RE.exec(rest); if (!rm) throw ERR("#ERROR!", "Bad $ reference");
      toks.push(mkRef(null, "", rm, start, start + rm[0].length)); i += rm[0].length; continue;
    }
    if (/[A-Za-z_\\]/.test(ch)) {
      const rm = REF_RE.exec(rest);
      if (rm && !/^[A-Za-z0-9_.(!]/.test(rest.slice(rm[0].length)) && colIndex(rm[2]) < 16384) {
        toks.push(mkRef(null, "", rm, start, start + rm[0].length)); i += rm[0].length; continue;
      }
      const im = ID_RE.exec(rest); const id = im[0]; let j = i + id.length;
      if (src[j] === "!") {
        const rm2 = REF_RE.exec(src.slice(j + 1));
        if (!rm2) throw ERR("#REF!", "Bad reference after sheet name");
        const len = id.length + 1 + rm2[0].length;
        toks.push(mkRef(id, id + "!", rm2, start, start + len)); i += len; continue;
      }
      let k = j; while (src[k] === " ") k++;
      if (src[k] === "(") { toks.push({ t: "func", v: id.toUpperCase(), s: start, e: j }); i = j; continue; }
      if (/^(TRUE|FALSE)$/i.test(id)) { toks.push({ t: "bool", v: /^TRUE$/i.test(id), s: start, e: j }); i = j; continue; }
      toks.push({ t: "name", v: id, s: start, e: j }); i = j; continue;
    }
    const two = src.substr(i, 2);
    if (two === "<=" || two === ">=" || two === "<>") { toks.push({ t: "op", v: two, s: start, e: i + 2 }); i += 2; continue; }
    if ("+-*/^&=<>%".includes(ch)) { toks.push({ t: "op", v: ch, s: start, e: i + 1 }); i++; continue; }
    if (ch === "(") { toks.push({ t: "lp", s: start, e: i + 1 }); i++; continue; }
    if (ch === ")") { toks.push({ t: "rp", s: start, e: i + 1 }); i++; continue; }
    if (ch === "," || ch === ";") { toks.push({ t: "comma", s: start, e: i + 1 }); i++; continue; }
    if (ch === ":") { toks.push({ t: "colon", s: start, e: i + 1 }); i++; continue; }
    if (ch === "{" || ch === "}") throw ERR("#ERROR!", "Array constants are not supported");
    throw ERR("#ERROR!", "Unexpected character " + ch);
  }
  return toks;
}

/* ---------- parser ---------- */
function parseFormulaBody(src) {
  const toks = tokenize(src); let p = 0;
  const peek = () => toks[p]; const next = () => toks[p++];
  const isOp = (v) => toks[p] && toks[p].t === "op" && toks[p].v === v;
  const fail = (m) => { throw ERR("#ERROR!", m); };
  function comparison() {
    let l = concat();
    while (toks[p] && toks[p].t === "op" && ["=", "<>", "<", ">", "<=", ">="].includes(toks[p].v)) { const op = next().v; const r = concat(); l = { type: "bin", op, l, r, s: l.s, e: r.e }; }
    return l;
  }
  function concat() { let l = additive(); while (isOp("&")) { next(); const r = additive(); l = { type: "bin", op: "&", l, r, s: l.s, e: r.e }; } return l; }
  function additive() { let l = mult(); while (isOp("+") || isOp("-")) { const op = next().v; const r = mult(); l = { type: "bin", op, l, r, s: l.s, e: r.e }; } return l; }
  function mult() { let l = power(); while (isOp("*") || isOp("/")) { const op = next().v; const r = power(); l = { type: "bin", op, l, r, s: l.s, e: r.e }; } return l; }
  function power() { let l = unary(); while (isOp("^")) { next(); const r = unary(); l = { type: "bin", op: "^", l, r, s: l.s, e: r.e }; } return l; }
  function unary() {
    if (isOp("-") || isOp("+")) { const t = next(); const a = unary(); return { type: "un", op: t.v, a, s: t.s, e: a.e }; }
    return postfix();
  }
  function postfix() { let a = primary(); while (isOp("%")) { const t = next(); a = { type: "pct", a, s: a.s, e: t.e }; } return a; }
  function primary() {
    const t = next(); if (!t) fail("Formula ends too early");
    switch (t.t) {
      case "num": return { type: "num", v: t.v, s: t.s, e: t.e };
      case "str": return { type: "str", v: t.v, s: t.s, e: t.e };
      case "bool": return { type: "bool", v: t.v, s: t.s, e: t.e };
      case "err": return { type: "err", v: t.v, s: t.s, e: t.e };
      case "ref": {
        if (peek() && peek().t === "colon") {
          next(); const b = next(); if (!b || b.t !== "ref") fail("Range needs two cell references");
          return { type: "range", sheet: t.sheet, r1: Math.min(t.r, b.r), c1: Math.min(t.c, b.c), r2: Math.max(t.r, b.r), c2: Math.max(t.c, b.c), s: t.s, e: b.e };
        }
        return { type: "ref", sheet: t.sheet, r: t.r, c: t.c, s: t.s, e: t.e };
      }
      case "name": return { type: "name", name: t.v, s: t.s, e: t.e };
      case "func": {
        const lp = next(); if (!lp || lp.t !== "lp") fail("Expected (");
        const args = [];
        if (peek() && peek().t === "rp") { const rp = next(); return { type: "call", name: t.v, args, s: t.s, e: rp.e }; }
        for (;;) {
          if (peek() && (peek().t === "comma" || peek().t === "rp")) args.push({ type: "empty", s: peek().s, e: peek().s });
          else args.push(comparison());
          const sep = next(); if (!sep) fail("Missing )");
          if (sep.t === "rp") return { type: "call", name: t.v, args, s: t.s, e: sep.e };
          if (sep.t !== "comma") fail("Expected , or )");
        }
      }
      case "lp": { const e = comparison(); const rp = next(); if (!rp || rp.t !== "rp") fail("Missing )"); return { ...e, paren: true, s: t.s, e: rp.e }; }
      default: fail("Unexpected token");
    }
  }
  if (!toks.length) fail("Empty formula");
  const ast = comparison();
  if (p < toks.length) fail("Unexpected text after formula");
  return ast;
}
const AST_CACHE = new Map();
function parseCached(body) {
  let v = AST_CACHE.get(body);
  if (v === undefined) { try { v = parseFormulaBody(body); } catch (e) { v = { type: "perr", err: isErr(e) ? e : ERR("#ERROR!", String(e)) }; } if (AST_CACHE.size > 5000) AST_CACHE.clear(); AST_CACHE.set(body, v); }
  return v;
}

/* ---------- formula rewriting (fill, paste, insert/delete, rename) ---------- */
function rewriteFormula(raw, mapRef) {
  if (!isFormula(raw)) return raw;
  const body = raw.slice(1); let toks;
  try { toks = tokenize(body); } catch (e) { return raw; }
  let out = ""; let last = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]; if (t.t !== "ref") continue;
    const isRange = toks[i + 1] && toks[i + 1].t === "colon" && toks[i + 2] && toks[i + 2].t === "ref";
    if (isRange) {
      const b = toks[i + 2]; const res = mapRef(t, b);
      out += body.slice(last, t.s);
      if (!res) out += "#REF!"; else out += refText(res[0], t) + ":" + refText(res[1], { ...b, sheetText: "" });
      last = b.e; i += 2;
    } else {
      const res = mapRef(t, null); out += body.slice(last, t.s);
      out += res ? refText(res[0], t) : "#REF!"; last = t.e;
    }
  }
  out += body.slice(last);
  return "=" + out;
}
function refText(n, tok) {
  const sheetText = n.sheetText !== undefined ? n.sheetText : tok.sheetText || "";
  return sheetText + (tok.ac ? "$" : "") + colName(n.c) + (tok.ar ? "$" : "") + (n.r + 1);
}
function shiftFormula(raw, dr, dc) {
  return rewriteFormula(raw, (a, b) => {
    const sh = (t) => ({ r: t.ar ? t.r : t.r + dr, c: t.ac ? t.c : t.c + dc });
    const x = sh(a); if (x.r < 0 || x.c < 0) return null;
    if (!b) return [x];
    const y = sh(b); if (y.r < 0 || y.c < 0) return null;
    return [x, y];
  });
}
/* axis: 'row'|'col', at index, count (+ insert / - delete). targetSheet is name; sheetOfFormula is the sheet holding formula */
function adjustForStructure(raw, targetSheet, sheetOfFormula, axis, at, count) {
  return rewriteFormula(raw, (a, b) => {
    const sheetName = a.sheet || sheetOfFormula;
    if (sheetName.toLowerCase() !== targetSheet.toLowerCase()) return b ? [{ r: a.r, c: a.c }, { r: b.r, c: b.c }] : [{ r: a.r, c: a.c }];
    const key = axis === "row" ? "r" : "c";
    const move = (t, role) => {
      const v = t[key]; const o = { r: t.r, c: t.c };
      if (count > 0) { if (v >= at) o[key] = v + count; return o; }
      const del = -count;
      if (v < at) return o;
      if (v >= at + del) { o[key] = v - del; return o; }
      if (role === "single") return null;
      o[key] = role === "start" ? at : at - 1; return o;
    };
    if (!b) { const x = move(a, "single"); return x ? [x] : null; }
    const x = move(a, "start"); const y = move(b, "end");
    if (!x || !y || y[key] < x[key]) return null;
    return [x, y];
  });
}
function renameSheetInFormula(raw, oldName, newName) {
  return rewriteFormula(raw, (a, b) => {
    const st = a.sheet && a.sheet.toLowerCase() === oldName.toLowerCase() ? quoteSheet(newName) + "!" : undefined;
    const x = { r: a.r, c: a.c }; if (st !== undefined) x.sheetText = st;
    return b ? [x, { r: b.r, c: b.c }] : [x];
  });
}
/* R1C1-style signature for consistency checks */
function formulaSignature(raw, r, c) {
  if (!isFormula(raw)) return null;
  const body = raw.slice(1); let toks;
  try { toks = tokenize(body); } catch (e) { return raw; }
  return toks.map((t) => {
    if (t.t === "ref") return (t.sheetText || "") + (t.ar ? "R" + t.r : "R[" + (t.r - r) + "]") + (t.ac ? "C" + t.c : "C[" + (t.c - c) + "]");
    if (t.t === "num") return "#n" + t.v;
    if (t.t === "str") return JSON.stringify(t.v);
    return t.v !== undefined ? String(t.v).toUpperCase() : t.t;
  }).join(" ");
}
function formulaNumericLiterals(raw) {
  if (!isFormula(raw)) return [];
  try { return tokenize(raw.slice(1)).filter((t) => t.t === "num").map((t) => t.v); } catch (e) { return []; }
}

/* ---------- coercion ---------- */
const toNum = (v) => {
  if (isErr(v)) return v;
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (isSpark(v)) return ERR("#VALUE!");
  const p = parseLiteral(v);
  if (typeof p === "number") return p;
  return ERR("#VALUE!", "Expected a number, got text");
};
const toStr = (v) => {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(+v.toPrecision(15));
  if (isErr(v)) return v.err;
  return String(v);
};
const toBool = (v) => {
  if (isErr(v)) return v;
  if (typeof v === "boolean") return v;
  if (v === null || v === "") return false;
  if (typeof v === "number") return v !== 0;
  const s = String(v).toUpperCase(); if (s === "TRUE") return true; if (s === "FALSE") return false;
  return ERR("#VALUE!");
};
const as2D = (v) => (isArr(v) ? v : [[v]]);
const flat = (v) => (isArr(v) ? v.flat() : [v]);
const firstErr = (list) => { for (const x of list) if (isErr(x)) return x; return null; };

/* ---------- criteria (COUNTIF/SUMIF) ---------- */
function makeCriterion(crit) {
  if (typeof crit === "number") return (v) => typeof v === "number" ? v === crit : (typeof v === "string" && parseLiteral(v) === crit);
  if (typeof crit === "boolean") return (v) => v === crit;
  const s = toStr(crit);
  const m = /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(s); const op = m[1] || "="; const rhs = m[2];
  const rn = rhs === "" ? null : parseLiteral(rhs);
  if (typeof rn === "number") {
    return (v) => {
      const x = typeof v === "number" ? v : (typeof v === "string" ? parseLiteral(v) : null);
      if (typeof x !== "number") return op === "<>";
      switch (op) { case "=": return x === rn; case "<>": return x !== rn; case "<": return x < rn; case ">": return x > rn; case "<=": return x <= rn; case ">=": return x >= rn; default: return false; }
    };
  }
  if (rhs === "") return (v) => (op === "<>" ? !(v === null || v === "") : (v === null || v === ""));
  const re = /[*?]/.test(rhs) ? new RegExp("^" + rhs.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "is") : null;
  const low = rhs.toLowerCase();
  const eq = (v) => { const sv = toStr(v); return re ? re.test(sv) : sv.toLowerCase() === low; };
  switch (op) {
    case "=": return eq; case "<>": return (v) => !eq(v);
    default: return (v) => { const sv = toStr(v).toLowerCase(); if (typeof v === "number") return false; return op === "<" ? sv < low : op === ">" ? sv > low : op === "<=" ? sv <= low : sv >= low; };
  }
}

/* ---------- comparison & arithmetic ---------- */
function cmp(a, b) {
  const ta = a === null ? (typeof b === "string" ? "s" : "n") : typeof a === "number" ? "n" : typeof a === "boolean" ? "b" : "s";
  const tb = b === null ? (typeof a === "string" ? "s" : "n") : typeof b === "number" ? "n" : typeof b === "boolean" ? "b" : "s";
  const rank = { n: 0, s: 1, b: 2 };
  if (ta !== tb) return rank[ta] - rank[tb];
  if (ta === "n") { const x = a === null ? 0 : a; const y = b === null ? 0 : b; return x < y ? -1 : x > y ? 1 : 0; }
  if (ta === "b") return (a ? 1 : 0) - (b ? 1 : 0);
  const x = toStr(a).toLowerCase(); const y = toStr(b).toLowerCase(); return x < y ? -1 : x > y ? 1 : 0;
}
function binScalar(op, a, b) {
  if (isErr(a)) return a; if (isErr(b)) return b;
  switch (op) {
    case "&": return toStr(a) + toStr(b);
    case "=": return cmp(a, b) === 0; case "<>": return cmp(a, b) !== 0;
    case "<": return cmp(a, b) < 0; case ">": return cmp(a, b) > 0;
    case "<=": return cmp(a, b) <= 0; case ">=": return cmp(a, b) >= 0;
    default: {
      const x = toNum(a); if (isErr(x)) return x; const y = toNum(b); if (isErr(y)) return y;
      switch (op) {
        case "+": return x + y; case "-": return x - y; case "*": return x * y;
        case "/": return y === 0 ? ERR("#DIV/0!", "Division by zero") : x / y;
        case "^": { const r = Math.pow(x, y); return Number.isFinite(r) ? r : ERR("#NUM!"); }
        default: return ERR("#VALUE!");
      }
    }
  }
}
function broadcast(a, b, fn) {
  if (!isArr(a) && !isArr(b)) return fn(a, b);
  const A2 = as2D(a), B2 = as2D(b);
  const rows = Math.max(A2.length, B2.length), cols = Math.max(A2[0].length, B2[0].length);
  const out = [];
  for (let i = 0; i < rows; i++) {
    const row = [];
    for (let j = 0; j < cols; j++) {
      const ra = A2.length === 1 ? A2[0] : A2[i]; const rb = B2.length === 1 ? B2[0] : B2[i];
      const va = ra ? (ra.length === 1 ? ra[0] : ra[j]) : undefined; const vb = rb ? (rb.length === 1 ? rb[0] : rb[j]) : undefined;
      row.push(va === undefined || vb === undefined ? ERR("#N/A") : fn(va, vb));
    }
    out.push(row);
  }
  return out;
}
const mapArr = (v, fn) => (isArr(v) ? v.map((row) => row.map(fn)) : fn(v));

/* ---------- dates ---------- */
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
const serialFromDate = (d) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EXCEL_EPOCH) / 86400000);
const dateFromSerial = (n) => new Date(EXCEL_EPOCH + Math.round(n) * 86400000);

/* ---------- date parsing ---------- */
const MON_IDX = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const utcSerial = (y, m, d) => Math.floor((Date.UTC(y, m, d) - EXCEL_EPOCH) / 86400000);
function parseDateText(t) {
  const s = String(t).trim(); let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) return validYMD(+m[1], +m[2] - 1, +m[3]);
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) return validYMD(+m[3], +m[2] - 1, +m[1]);
  if ((m = /^(\d{1,2})[\s-]([A-Za-z]{3,9})[\s,-]+(\d{2,4})$/.exec(s))) { const mi = MON_IDX[m[2].slice(0, m[2].toLowerCase() === "sept" ? 4 : 3).toLowerCase()]; if (mi !== undefined) return validYMD(+m[3] < 100 ? 2000 + +m[3] : +m[3], mi, +m[1]); }
  if ((m = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/.exec(s))) { const mi = MON_IDX[m[1].slice(0, 3).toLowerCase()]; if (mi !== undefined) return validYMD(+m[3], mi, +m[2]); }
  return null;
}
function validYMD(y, m, d) { if (m < 0 || m > 11 || d < 1 || d > 31 || y < 1900 || y > 9999) return null; const dt = new Date(Date.UTC(y, m, d)); if (dt.getUTCMonth() !== m) return null; return utcSerial(y, m, d); }
const toDate = (v) => { if (isErr(v)) return v; if (typeof v === "number") return Math.floor(v); if (typeof v === "string") { const d = parseDateText(v); if (d !== null) return d; const n = parseLiteral(v); if (typeof n === "number") return Math.floor(n); } if (v === null) return 0; return ERR("#VALUE!", "Not a date"); };
const ymd = (serial) => { const d = dateFromSerial(serial); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: d.getUTCDay() }; };
const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
function textFormat(v, fmt) {
  const f = String(fmt);
  if (/[dmy]/i.test(f.replace(/"[^"]*"/g, "")) && !/[#0]/.test(f)) {
    const ser = toDate(v); if (isErr(ser)) return ser; const t = ymd(ser);
    const DN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]; const MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return f.replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d/gi, (tok) => { const k = tok.toLowerCase(); switch (k) { case "yyyy": return String(t.y); case "yy": return String(t.y).slice(-2); case "mmmm": return MN[t.m]; case "mmm": return MN[t.m].slice(0, 3); case "mm": return String(t.m + 1).padStart(2, "0"); case "m": return String(t.m + 1); case "dddd": return DN[t.w]; case "ddd": return DN[t.w].slice(0, 3); case "dd": return String(t.d).padStart(2, "0"); default: return String(t.d); } });
  }
  const n = toNum(v); if (isErr(n)) return n;
  const pct = f.includes("%"); const x = pct ? n * 100 : n; const dm = /\.(0+)/.exec(f); const dec = dm ? dm[1].length : 0;
  const pre = (/^[^#0.,]*/.exec(f) || [""])[0].replace(/"/g, ""); const post = (/[^#0.,%]*%?[^#0.,]*$/.exec(f) || [""])[0].replace(/"/g, "").replace("%", "");
  let body; if (f.includes(",")) body = new Intl.NumberFormat(/#,##,##0/.test(f) ? "en-IN" : "en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(Math.abs(x)); else body = Math.abs(x).toFixed(dec);
  return (x < 0 ? "-" : "") + pre + body + (pct ? "%" : "") + post;
}

/* ---------- function library ---------- */
const numsOf = (args) => {
  const out = [];
  for (const a of args) {
    if (isArr(a)) { for (const v of a.flat()) { if (isErr(v)) return v; if (typeof v === "number") out.push(v); } }
    else { if (a === null || a === undefined) continue; const n = toNum(a); if (isErr(n)) return n; out.push(n); }
  }
  return out;
};
const withNums = (fn) => (args) => { const n = numsOf(args); return isErr(n) ? n : fn(n); };
const scalar1 = (fn) => (args) => { const v = args[0]; return mapArr(v, (x) => (isErr(x) ? x : fn(x, args))); };
const roundTo = (x, d, mode) => { const f = Math.pow(10, d); const y = x * f; const r = mode === "up" ? Math.sign(y) * Math.ceil(Math.abs(y) - 1e-9) : mode === "down" ? Math.sign(y) * Math.floor(Math.abs(y) + 1e-9) : Math.sign(y) * Math.round(Math.abs(y) + 1e-9); return r / f; };
function criteriaPairs(args, start) {
  const pairs = [];
  for (let i = start; i + 1 < args.length; i += 2) pairs.push([as2D(args[i]), makeCriterion(isArr(args[i + 1]) ? args[i + 1][0][0] : args[i + 1])]);
  return pairs;
}
const matchesAll = (pairs, i, j) => pairs.every(([rng, f]) => rng[i] !== undefined && rng[i][j] !== undefined && f(rng[i][j]));
function lookupVec(v) { const a = as2D(v); if (a.length === 1) return { vec: a[0], vertical: false }; return { vec: a.map((r) => r[0]), vertical: true }; }
function xmatch(needle, vec, mode, search) {
  const idxs = vec.map((_, i) => i); if (search === -1) idxs.reverse();
  if (mode === 2) { const f = makeCriterion(needle); for (const i of idxs) if (f(vec[i])) return i; return -1; }
  for (const i of idxs) if (cmp(vec[i], needle) === 0 && vec[i] !== null) return i;
  if (mode === -1 || mode === 1) {
    let best = -1;
    for (const i of idxs) {
      const v = vec[i]; if (v === null || isErr(v)) continue;
      if (mode === -1 && cmp(v, needle) < 0 && (best < 0 || cmp(v, vec[best]) > 0)) best = i;
      if (mode === 1 && cmp(v, needle) > 0 && (best < 0 || cmp(v, vec[best]) < 0)) best = i;
    }
    return best;
  }
  return -1;
}

const FUNCS = {
  SUM: withNums((n) => n.reduce((a, b) => a + b, 0)),
  AVERAGE: withNums((n) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : ERR("#DIV/0!", "No numbers to average"))),
  MEDIAN: withNums((n) => { if (!n.length) return ERR("#NUM!"); const s = [...n].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }),
  MIN: withNums((n) => (n.length ? Math.min(...n) : 0)),
  MAX: withNums((n) => (n.length ? Math.max(...n) : 0)),
  PRODUCT: withNums((n) => n.reduce((a, b) => a * b, 1)),
  COUNT: (args) => args.reduce((acc, a) => acc + flat(a).filter((v) => typeof v === "number" || (!isArr(a) && typeof parseLiteral(v) === "number" && v !== null)).length, 0),
  COUNTA: (args) => args.reduce((acc, a) => acc + flat(a).filter((v) => v !== null && v !== "").length, 0),
  COUNTBLANK: (args) => flat(args[0]).filter((v) => v === null || v === "").length,
  SUMPRODUCT: (args) => {
    if (!args.length) return ERR("#VALUE!"); const arrs = args.map(as2D); const R = arrs[0].length, C = arrs[0][0].length;
    if (arrs.some((a) => a.length !== R || a[0].length !== C)) return ERR("#VALUE!", "Ranges must be the same size");
    let s = 0; for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { let p = 1; for (const a of arrs) { const v = a[i][j]; if (isErr(v)) return v; p *= typeof v === "number" ? v : typeof v === "boolean" ? (v ? 1 : 0) : 0; } s += p; }
    return s;
  },
  COUNTIF: (args) => { const rng = as2D(args[0]); const f = makeCriterion(isArr(args[1]) ? args[1][0][0] : args[1]); let n = 0; for (const row of rng) for (const v of row) if (f(v)) n++; return n; },
  COUNTIFS: (args) => { const pairs = criteriaPairs(args, 0); if (!pairs.length) return ERR("#VALUE!"); const base = pairs[0][0]; let n = 0; for (let i = 0; i < base.length; i++) for (let j = 0; j < base[0].length; j++) if (matchesAll(pairs, i, j)) n++; return n; },
  SUMIF: (args) => { const rng = as2D(args[0]); const f = makeCriterion(isArr(args[1]) ? args[1][0][0] : args[1]); const sr = args[2] !== undefined && args[2] !== null ? as2D(args[2]) : rng; let s = 0; for (let i = 0; i < rng.length; i++) for (let j = 0; j < rng[0].length; j++) if (f(rng[i][j])) { const v = sr[i] && sr[i][j]; if (isErr(v)) return v; if (typeof v === "number") s += v; } return s; },
  SUMIFS: (args) => { const sr = as2D(args[0]); const pairs = criteriaPairs(args, 1); let s = 0; for (let i = 0; i < sr.length; i++) for (let j = 0; j < sr[0].length; j++) if (matchesAll(pairs, i, j)) { const v = sr[i][j]; if (isErr(v)) return v; if (typeof v === "number") s += v; } return s; },
  AVERAGEIF: (args) => { const rng = as2D(args[0]); const f = makeCriterion(isArr(args[1]) ? args[1][0][0] : args[1]); const sr = args[2] != null ? as2D(args[2]) : rng; let s = 0, n = 0; for (let i = 0; i < rng.length; i++) for (let j = 0; j < rng[0].length; j++) if (f(rng[i][j])) { const v = sr[i] && sr[i][j]; if (typeof v === "number") { s += v; n++; } } return n ? s / n : ERR("#DIV/0!"); },
  AVERAGEIFS: (args) => { const sr = as2D(args[0]); const pairs = criteriaPairs(args, 1); let s = 0, n = 0; for (let i = 0; i < sr.length; i++) for (let j = 0; j < sr[0].length; j++) if (matchesAll(pairs, i, j) && typeof sr[i][j] === "number") { s += sr[i][j]; n++; } return n ? s / n : ERR("#DIV/0!"); },
  ROUND: (args) => broadcast(args[0], args[1] ?? 0, (x, d) => { const a = toNum(x), b = toNum(d); return isErr(a) ? a : isErr(b) ? b : roundTo(a, b); }),
  ROUNDUP: (args) => broadcast(args[0], args[1] ?? 0, (x, d) => { const a = toNum(x), b = toNum(d); return isErr(a) ? a : isErr(b) ? b : roundTo(a, b, "up"); }),
  ROUNDDOWN: (args) => broadcast(args[0], args[1] ?? 0, (x, d) => { const a = toNum(x), b = toNum(d); return isErr(a) ? a : isErr(b) ? b : roundTo(a, b, "down"); }),
  ABS: scalar1((x) => { const n = toNum(x); return isErr(n) ? n : Math.abs(n); }),
  INT: scalar1((x) => { const n = toNum(x); return isErr(n) ? n : Math.floor(n); }),
  SQRT: scalar1((x) => { const n = toNum(x); return isErr(n) ? n : n < 0 ? ERR("#NUM!") : Math.sqrt(n); }),
  MOD: (args) => broadcast(args[0], args[1], (a, b) => { const x = toNum(a), y = toNum(b); if (isErr(x)) return x; if (isErr(y)) return y; if (y === 0) return ERR("#DIV/0!"); return x - y * Math.floor(x / y); }),
  POWER: (args) => broadcast(args[0], args[1], (a, b) => binScalar("^", a, b)),
  XLOOKUP: (args) => {
    const [needle, la, ra, nf, mm, sm] = args; if (la === undefined || ra === undefined) return ERR("#VALUE!", "XLOOKUP needs lookup and return ranges");
    const { vec, vertical } = lookupVec(la); const R = as2D(ra);
    const findOne = (nd) => {
      const i = xmatch(nd, vec, mm == null ? 0 : toNum(mm), sm == null ? 1 : toNum(sm));
      if (i < 0) return nf !== undefined && nf !== null ? nf : ERR("#N/A", "Value not found");
      if (vertical) return R[i] ? (R[i].length === 1 ? R[i][0] : [R[i]]) : ERR("#REF!");
      const col = R.map((row) => row[i]); return col.length === 1 ? col[0] : col.map((v) => [v]);
    };
    if (isArr(needle)) return needle.map((row) => row.map((nd) => { const r = findOne(nd); return isArr(r) ? r[0][0] : r; }));
    return findOne(needle);
  },
  VLOOKUP: (args) => {
    const [needle, tbl, ci, approx] = args; const T = as2D(tbl); const col = toNum(ci); if (isErr(col)) return col;
    if (col < 1 || col > T[0].length) return ERR("#REF!", "Column index outside table");
    const isApprox = approx === undefined || approx === null ? true : toBool(approx);
    if (!isApprox) { for (const row of T) if (cmp(row[0], needle) === 0 && row[0] !== null) return row[col - 1]; return ERR("#N/A", "Value not found"); }
    let best = -1; for (let i = 0; i < T.length; i++) { if (T[i][0] === null) continue; if (cmp(T[i][0], needle) <= 0) best = i; else break; }
    return best < 0 ? ERR("#N/A") : T[best][col - 1];
  },
  INDEX: (args) => {
    const T = as2D(args[0]); let r = args[1] == null ? 0 : toNum(args[1]); let c = args[2] == null ? 0 : toNum(args[2]);
    if (isErr(r)) return r; if (isErr(c)) return c;
    if (T.length === 1 && args[2] == null) { c = r; r = 1; }
    if (r < 0 || c < 0 || r > T.length || c > T[0].length) return ERR("#REF!", "Index outside range");
    if (r === 0 && c === 0) return T; if (r === 0) return T.map((row) => [row[c - 1]]); if (c === 0) return T[r - 1].length === 1 ? T[r - 1][0] : [T[r - 1]];
    return T[r - 1][c - 1];
  },
  MATCH: (args) => {
    const { vec } = lookupVec(args[1]); const type = args[2] == null ? 1 : toNum(args[2]); const nd = args[0];
    if (type === 0) { const i = xmatch(nd, vec, /[*?]/.test(toStr(nd)) ? 2 : 0, 1); return i < 0 ? ERR("#N/A") : i + 1; }
    let best = -1;
    for (let i = 0; i < vec.length; i++) { if (vec[i] === null) continue; if (type > 0 ? cmp(vec[i], nd) <= 0 : cmp(vec[i], nd) >= 0) best = i; else break; }
    return best < 0 ? ERR("#N/A") : best + 1;
  },
  FILTER: (args) => {
    const T = as2D(args[0]); const inc = as2D(args[1]);
    let keep;
    if (inc.length === T.length && inc[0].length === 1) { keep = T.filter((_, i) => toBool(inc[i][0]) === true); }
    else if (inc.length === 1 && inc[0].length === T[0].length) { const cols = inc[0].map((v, j) => (toBool(v) === true ? j : -1)).filter((j) => j >= 0); keep = cols.length ? T.map((row) => cols.map((j) => row[j])) : []; if (keep.length && !keep[0].length) keep = []; }
    else return ERR("#VALUE!", "Include must match the array size");
    if (!keep.length) return args[2] !== undefined && args[2] !== null ? args[2] : ERR("#N/A", "FILTER returned no rows");
    return keep;
  },
  SORT: (args) => {
    const T = as2D(args[0]).map((r) => [...r]); const idx = args[1] == null ? 1 : toNum(args[1]); const ord = args[2] == null ? 1 : toNum(args[2]); const byCol = args[3] == null ? false : toBool(args[3]) === true;
    if (byCol) { const cols = T[0].map((_, j) => T.map((r) => r[j])); cols.sort((a, b) => cmp(a[idx - 1], b[idx - 1]) * (ord < 0 ? -1 : 1)); return T.map((_, i) => cols.map((c) => c[i])); }
    if (idx < 1 || idx > T[0].length) return ERR("#VALUE!", "Sort index outside array");
    return T.sort((a, b) => { const x = a[idx - 1], y = b[idx - 1]; if (x === null && y !== null) return 1; if (y === null && x !== null) return -1; return cmp(x, y) * (ord < 0 ? -1 : 1); });
  },
  UNIQUE: (args) => {
    const T = as2D(args[0]); const byCol = args[1] != null && toBool(args[1]) === true; const once = args[2] != null && toBool(args[2]) === true;
    const items = byCol ? T[0].map((_, j) => T.map((r) => r[j])) : T;
    const key = (r) => r.map((v) => toStr(v).toLowerCase()).join("\u0001");
    const counts = new Map(); for (const r of items) { const k = key(r); counts.set(k, (counts.get(k) || 0) + 1); }
    const seen = new Set(); const out = [];
    for (const r of items) { const k = key(r); if (r.every((v) => v === null || v === "")) continue; if (seen.has(k)) continue; seen.add(k); if (once && counts.get(k) > 1) continue; out.push(r); }
    if (!out.length) return ERR("#N/A");
    return byCol ? T.map((_, i) => out.map((c) => c[i])) : out;
  },
  AND: (args) => { const vals = args.flatMap(flat).filter((v) => v !== null); const e = firstErr(vals); if (e) return e; return vals.map(toBool).every((b) => b === true); },
  OR: (args) => { const vals = args.flatMap(flat).filter((v) => v !== null); const e = firstErr(vals); if (e) return e; return vals.map(toBool).some((b) => b === true); },
  XOR: (args) => { const vals = args.flatMap(flat).filter((v) => v !== null); return vals.map(toBool).filter((b) => b === true).length % 2 === 1; },
  NOT: scalar1((x) => { const b = toBool(x); return isErr(b) ? b : !b; }),
  CONCAT: (args) => { const vals = args.flatMap(flat); const e = firstErr(vals); return e || vals.map(toStr).join(""); },
  CONCATENATE: (args) => { const vals = args.flatMap(flat); const e = firstErr(vals); return e || vals.map(toStr).join(""); },
  TEXTJOIN: (args) => { const d = toStr(args[0]); const ign = toBool(args[1]) === true; const vals = args.slice(2).flatMap(flat); const e = firstErr(vals); if (e) return e; return vals.map(toStr).filter((s) => !ign || s !== "").join(d); },
  TEXTSPLIT: (args) => {
    const s = toStr(args[0]); const cd = args[1] == null ? "" : toStr(args[1]); const rd = args[2] == null ? "" : toStr(args[2]);
    const rows = rd ? s.split(rd) : [s]; const out = rows.map((r) => (cd ? r.split(cd) : [r]).map((x) => parseLiteral(x.trim()) ?? ""));
    const w = Math.max(...out.map((r) => r.length)); return out.map((r) => { while (r.length < w) r.push(ERR("#N/A")); return r; });
  },
  LEFT: (args) => broadcast(args[0], args[1] == null ? 1 : args[1], (s, n) => { const k = toNum(n); return isErr(k) ? k : toStr(s).slice(0, Math.max(0, k)); }),
  RIGHT: (args) => broadcast(args[0], args[1] == null ? 1 : args[1], (s, n) => { const k = toNum(n); const t = toStr(s); return isErr(k) ? k : k <= 0 ? "" : t.slice(-k); }),
  MID: (args) => { const t = toStr(args[0]); const st = toNum(args[1]); const n = toNum(args[2]); if (isErr(st)) return st; if (isErr(n)) return n; return t.substr(Math.max(0, st - 1), Math.max(0, n)); },
  LEN: scalar1((x) => toStr(x).length),
  TRIM: scalar1((x) => toStr(x).trim().replace(/\s+/g, " ")),
  UPPER: scalar1((x) => toStr(x).toUpperCase()),
  LOWER: scalar1((x) => toStr(x).toLowerCase()),
  PROPER: scalar1((x) => toStr(x).toLowerCase().replace(/(^|[^a-z])([a-z])/g, (m, a, b) => a + b.toUpperCase())),
  SUBSTITUTE: (args) => { const t = toStr(args[0]); const f = toStr(args[1]); const r = toStr(args[2]); return f ? t.split(f).join(r) : t; },
  PMT: (args) => {
    const rate = toNum(args[0]), nper = toNum(args[1]), pv = toNum(args[2]); const fv = args[3] == null ? 0 : toNum(args[3]); const type = args[4] == null ? 0 : toNum(args[4]);
    const e = firstErr([rate, nper, pv, fv, type]); if (e) return e; if (nper === 0) return ERR("#NUM!");
    if (rate === 0) return -(pv + fv) / nper;
    const f = Math.pow(1 + rate, nper); return -(rate * (pv * f + fv)) / ((1 + rate * type) * (f - 1));
  },
  TODAY: () => serialFromDate(new Date()),
  NOW: () => { const d = new Date(); return serialFromDate(d) + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400; },
  DATE: (args) => { const y = toNum(args[0]), m = toNum(args[1]), d = toNum(args[2]); const e = firstErr([y, m, d]); if (e) return e; return Math.floor((Date.UTC(y, m - 1, d) - EXCEL_EPOCH) / 86400000); },
  ISBLANK: scalar1((x) => x === null || x === ""),
  ISNUMBER: (args) => mapArr(args[0], (x) => typeof x === "number"),
  ISTEXT: (args) => mapArr(args[0], (x) => typeof x === "string" && x !== ""),
  ISERROR: (args) => mapArr(args[0], (x) => isErr(x)),
  NA: () => ERR("#N/A"),
  SEQUENCE: (args) => { const r = toNum(args[0]); const c = args[1] == null ? 1 : toNum(args[1]); const st = args[2] == null ? 1 : toNum(args[2]); const sp = args[3] == null ? 1 : toNum(args[3]); const e = firstErr([r, c, st, sp]); if (e) return e; if (r < 1 || c < 1 || r * c > 10000) return ERR("#VALUE!"); const out = []; let k = st; for (let i = 0; i < r; i++) { const row = []; for (let j = 0; j < c; j++) { row.push(k); k += sp; } out.push(row); } return out; },
  YEAR: (args) => mapArr(args[0], (x) => { const d = toDate(x); return isErr(d) ? d : ymd(d).y; }),
  MONTH: (args) => mapArr(args[0], (x) => { const d = toDate(x); return isErr(d) ? d : ymd(d).m + 1; }),
  DAY: (args) => mapArr(args[0], (x) => { const d = toDate(x); return isErr(d) ? d : ymd(d).d; }),
  WEEKDAY: (args) => { const type = args[1] == null ? 1 : toNum(args[1]); return mapArr(args[0], (x) => { const d = toDate(x); if (isErr(d)) return d; const w = ymd(d).w; return type === 2 ? (w === 0 ? 7 : w) : type === 3 ? (w + 6) % 7 : w + 1; }); },
  WEEKNUM: (args) => { const d = toDate(args[0]); if (isErr(d)) return d; const t = ymd(d); const jan1 = utcSerial(t.y, 0, 1); const off = ymd(jan1).w; const startMon = args[1] != null && toNum(args[1]) === 2; return Math.floor((d - jan1 + (startMon ? (off + 6) % 7 : off)) / 7) + 1; },
  EOMONTH: (args) => { const d = toDate(args[0]); const k = toNum(args[1] ?? 0); if (isErr(d)) return d; if (isErr(k)) return k; const t = ymd(d); return utcSerial(t.y, t.m + Math.trunc(k) + 1, 0); },
  EDATE: (args) => { const d = toDate(args[0]); const k = toNum(args[1] ?? 0); if (isErr(d)) return d; if (isErr(k)) return k; const t = ymd(d); const tm = t.m + Math.trunc(k); const ty = t.y + Math.floor(tm / 12); const mm = ((tm % 12) + 12) % 12; return utcSerial(ty, mm, Math.min(t.d, daysIn(ty, mm))); },
  DAYS: (args) => { const a = toDate(args[0]), b = toDate(args[1]); return isErr(a) ? a : isErr(b) ? b : a - b; },
  DATEVALUE: (args) => { const d = parseDateText(toStr(args[0])); return d === null ? ERR("#VALUE!", "Not a date") : d; },
  DATEDIF: (args) => {
    const a = toDate(args[0]), b = toDate(args[1]); if (isErr(a)) return a; if (isErr(b)) return b; if (b < a) return ERR("#NUM!", "Start is after end");
    const u = toStr(args[2]).toUpperCase(); const x = ymd(a), y = ymd(b);
    let months = (y.y - x.y) * 12 + (y.m - x.m); if (y.d < x.d) months--;
    if (u === "Y") return Math.floor(months / 12); if (u === "M") return months; if (u === "D") return b - a;
    if (u === "YM") return months % 12; if (u === "MD") return y.d >= x.d ? y.d - x.d : b - utcSerial(y.y, y.m - 1, x.d);
    return ERR("#NUM!", "Unit must be Y, M, D, YM or MD");
  },
  NETWORKDAYS: (args) => {
    let a = toDate(args[0]), b = toDate(args[1]); if (isErr(a)) return a; if (isErr(b)) return b;
    const hol = new Set(args[2] != null ? flat(args[2]).map(toDate).filter((h) => typeof h === "number") : []);
    const sign = b < a ? -1 : 1; if (b < a) [a, b] = [b, a]; if (b - a > 40000) return ERR("#NUM!");
    let n = 0; for (let d = a; d <= b; d++) { const w = ymd(d).w; if (w !== 0 && w !== 6 && !hol.has(d)) n++; } return n * sign;
  },
  WORKDAY: (args) => {
    let d = toDate(args[0]); let k = toNum(args[1]); if (isErr(d)) return d; if (isErr(k)) return k;
    const hol = new Set(args[2] != null ? flat(args[2]).map(toDate).filter((h) => typeof h === "number") : []); const step = k < 0 ? -1 : 1; k = Math.abs(Math.trunc(k));
    while (k > 0) { d += step; const w = ymd(d).w; if (w !== 0 && w !== 6 && !hol.has(d)) k--; } return d;
  },
  TEXT: (args) => mapArr(args[0], (x) => textFormat(x, toStr(args[1]))),
  VALUE: scalar1((x) => { if (typeof x === "number") return x; const d = parseDateText(toStr(x)); if (d !== null) return d; const n = parseLiteral(toStr(x)); return typeof n === "number" ? n : ERR("#VALUE!"); }),
  FIND: (args) => { const f = toStr(args[0]), w = toStr(args[1]); const st = args[2] == null ? 1 : toNum(args[2]); const i = w.indexOf(f, st - 1); return i < 0 ? ERR("#VALUE!", "Text not found") : i + 1; },
  SEARCH: (args) => { const f = toStr(args[0]).toLowerCase(), w = toStr(args[1]).toLowerCase(); const st = args[2] == null ? 1 : toNum(args[2]); const i = w.indexOf(f, st - 1); return i < 0 ? ERR("#VALUE!", "Text not found") : i + 1; },
  EXACT: (args) => toStr(args[0]) === toStr(args[1]),
  REPT: (args) => { const n = toNum(args[1]); return isErr(n) ? n : toStr(args[0]).repeat(Math.max(0, Math.min(10000, Math.floor(n)))); },
  MAXIFS: (args) => { const sr = as2D(args[0]); const pairs = criteriaPairs(args, 1); let best = null; for (let i = 0; i < sr.length; i++) for (let j = 0; j < sr[0].length; j++) if (matchesAll(pairs, i, j) && typeof sr[i][j] === "number" && (best === null || sr[i][j] > best)) best = sr[i][j]; return best ?? 0; },
  MINIFS: (args) => { const sr = as2D(args[0]); const pairs = criteriaPairs(args, 1); let best = null; for (let i = 0; i < sr.length; i++) for (let j = 0; j < sr[0].length; j++) if (matchesAll(pairs, i, j) && typeof sr[i][j] === "number" && (best === null || sr[i][j] < best)) best = sr[i][j]; return best ?? 0; },
  LARGE: (args) => { const n = numsOf([args[0]]); if (isErr(n)) return n; const k = toNum(args[1]); const s2 = [...n].sort((a, b) => b - a); return k >= 1 && k <= s2.length ? s2[k - 1] : ERR("#NUM!"); },
  SMALL: (args) => { const n = numsOf([args[0]]); if (isErr(n)) return n; const k = toNum(args[1]); const s2 = [...n].sort((a, b) => a - b); return k >= 1 && k <= s2.length ? s2[k - 1] : ERR("#NUM!"); },
  RANK: (args) => { const x = toNum(args[0]); if (isErr(x)) return x; const n = numsOf([args[1]]); if (isErr(n)) return n; const asc = args[2] != null && toNum(args[2]) !== 0; if (!n.includes(x)) return ERR("#N/A"); return n.filter((v) => (asc ? v < x : v > x)).length + 1; },
  STDEV: withNums((n) => { if (n.length < 2) return ERR("#DIV/0!"); const m = n.reduce((a, b) => a + b, 0) / n.length; return Math.sqrt(n.reduce((a, b) => a + (b - m) ** 2, 0) / (n.length - 1)); }),
  "STDEV.P": withNums((n) => { if (!n.length) return ERR("#DIV/0!"); const m = n.reduce((a, b) => a + b, 0) / n.length; return Math.sqrt(n.reduce((a, b) => a + (b - m) ** 2, 0) / n.length); }),
  CEILING: (args) => { const x = toNum(args[0]); const s2 = args[1] == null ? 1 : toNum(args[1]); if (isErr(x)) return x; if (isErr(s2)) return s2; return s2 === 0 ? 0 : Math.ceil(x / s2 - 1e-12) * s2; },
  FLOOR: (args) => { const x = toNum(args[0]); const s2 = args[1] == null ? 1 : toNum(args[1]); if (isErr(x)) return x; if (isErr(s2)) return s2; if (s2 === 0) return ERR("#DIV/0!"); return Math.floor(x / s2 + 1e-12) * s2; },
  HLOOKUP: (args) => {
    const [needle, tbl, ri, approx] = args; const T = as2D(tbl); const row = toNum(ri); if (isErr(row)) return row;
    if (row < 1 || row > T.length) return ERR("#REF!", "Row index outside table");
    const isApprox = approx === undefined || approx === null ? true : toBool(approx); const head = T[0];
    if (!isApprox) { const j = head.findIndex((v) => v !== null && cmp(v, needle) === 0); return j < 0 ? ERR("#N/A") : T[row - 1][j]; }
    let best = -1; for (let j = 0; j < head.length; j++) { if (head[j] === null) continue; if (cmp(head[j], needle) <= 0) best = j; else break; } return best < 0 ? ERR("#N/A") : T[row - 1][best];
  },
  CHOOSE: (args) => { const i = toNum(args[0]); if (isErr(i)) return i; return i >= 1 && i < args.length ? args[Math.floor(i)] : ERR("#VALUE!", "Index out of range"); },
  SPARKLINE: (args) => { const vals = flat(args[0]).map((v) => (typeof v === "number" ? v : null)).filter((v) => v !== null); const kind = args[1] == null ? "line" : toStr(args[1]).toLowerCase(); return { spark: vals, kind: kind === "bar" || kind === "column" ? "bar" : "line" }; },
};
FUNCS["RANK.EQ"] = FUNCS.RANK; FUNCS["STDEV.S"] = FUNCS.STDEV; FUNCS["CEILING.MATH"] = FUNCS.CEILING; FUNCS["FLOOR.MATH"] = FUNCS.FLOOR;
const LAZY = new Set(["IF", "IFS", "IFERROR", "IFNA"]);
const FUNC_DOCS = {
  SUM: "SUM(number1, [number2], …)", AVERAGE: "AVERAGE(number1, [number2], …)", MEDIAN: "MEDIAN(number1, …)", MIN: "MIN(number1, …)", MAX: "MAX(number1, …)",
  COUNT: "COUNT(value1, …) — counts numbers", COUNTA: "COUNTA(value1, …) — counts non-empty", COUNTIF: "COUNTIF(range, criteria)", COUNTIFS: "COUNTIFS(range1, criteria1, …)",
  SUMIF: "SUMIF(range, criteria, [sum_range])", SUMIFS: "SUMIFS(sum_range, range1, criteria1, …)", AVERAGEIF: "AVERAGEIF(range, criteria, [avg_range])", AVERAGEIFS: "AVERAGEIFS(avg_range, range1, criteria1, …)",
  ROUND: "ROUND(number, digits)", ROUNDUP: "ROUNDUP(number, digits)", ROUNDDOWN: "ROUNDDOWN(number, digits)", ABS: "ABS(number)", INT: "INT(number)", MOD: "MOD(number, divisor)", POWER: "POWER(number, power)", SQRT: "SQRT(number)",
  XLOOKUP: "XLOOKUP(lookup, lookup_array, return_array, [if_not_found], [match_mode], [search_mode])", VLOOKUP: "VLOOKUP(lookup, table, col_index, [approximate])",
  INDEX: "INDEX(array, row, [col])", MATCH: "MATCH(lookup, array, [match_type])", FILTER: "FILTER(array, include, [if_empty]) — spills", SORT: "SORT(array, [sort_index], [order], [by_col]) — spills", UNIQUE: "UNIQUE(array, [by_col], [exactly_once]) — spills",
  IF: "IF(test, value_if_true, [value_if_false])", IFS: "IFS(test1, value1, [test2, value2], …)", IFERROR: "IFERROR(value, value_if_error)", IFNA: "IFNA(value, value_if_na)",
  AND: "AND(logical1, …)", OR: "OR(logical1, …)", NOT: "NOT(logical)", XOR: "XOR(logical1, …)", CONCAT: "CONCAT(text1, …)", CONCATENATE: "CONCATENATE(text1, …)", TEXTJOIN: "TEXTJOIN(delimiter, ignore_empty, text1, …)",
  TEXTSPLIT: "TEXTSPLIT(text, col_delimiter, [row_delimiter]) — spills", LEFT: "LEFT(text, [chars])", RIGHT: "RIGHT(text, [chars])", MID: "MID(text, start, chars)", LEN: "LEN(text)", TRIM: "TRIM(text)",
  UPPER: "UPPER(text)", LOWER: "LOWER(text)", PROPER: "PROPER(text)", SUBSTITUTE: "SUBSTITUTE(text, old, new)", PMT: "PMT(rate, nper, pv, [fv], [type])", TODAY: "TODAY()", NOW: "NOW()", DATE: "DATE(year, month, day)",
  ISBLANK: "ISBLANK(value)", ISNUMBER: "ISNUMBER(value)", ISTEXT: "ISTEXT(value)", ISERROR: "ISERROR(value)", NA: "NA()", SEQUENCE: "SEQUENCE(rows, [cols], [start], [step]) — spills",
  YEAR: "YEAR(date)", MONTH: "MONTH(date)", DAY: "DAY(date)", WEEKDAY: "WEEKDAY(date, [type]) — 1=Sun…7=Sat", WEEKNUM: "WEEKNUM(date, [type])", EOMONTH: "EOMONTH(start, months) — last day of month", EDATE: "EDATE(start, months)",
  DAYS: "DAYS(end, start)", DATEVALUE: "DATEVALUE(text)", DATEDIF: "DATEDIF(start, end, \"Y\"|\"M\"|\"D\"|\"YM\"|\"MD\")", NETWORKDAYS: "NETWORKDAYS(start, end, [holidays])", WORKDAY: "WORKDAY(start, days, [holidays])",
  TEXT: "TEXT(value, format) — e.g. \"dd-mmm-yyyy\", \"#,##,##0\", \"0.0%\"", VALUE: "VALUE(text)", FIND: "FIND(find, within, [start]) — case-sensitive", SEARCH: "SEARCH(find, within, [start])", EXACT: "EXACT(text1, text2)", REPT: "REPT(text, times)",
  MAXIFS: "MAXIFS(max_range, range1, criteria1, …)", MINIFS: "MINIFS(min_range, range1, criteria1, …)", LARGE: "LARGE(array, k)", SMALL: "SMALL(array, k)", RANK: "RANK(number, ref, [ascending])", "RANK.EQ": "RANK.EQ(number, ref, [ascending])",
  STDEV: "STDEV(number1, …) — sample", "STDEV.S": "STDEV.S(number1, …)", "STDEV.P": "STDEV.P(number1, …) — population", CEILING: "CEILING(number, significance)", FLOOR: "FLOOR(number, significance)",
  HLOOKUP: "HLOOKUP(lookup, table, row_index, [approximate])", CHOOSE: "CHOOSE(index, value1, value2, …)",
  SPARKLINE: "SPARKLINE(range, [\"line\"|\"bar\"]) — in-cell mini chart", PRODUCT: "PRODUCT(number1, …)", SUMPRODUCT: "SUMPRODUCT(array1, [array2], …)", COUNTBLANK: "COUNTBLANK(range)",
};
const FUNC_NAMES = Object.keys(FUNC_DOCS).sort();

/* ---------- engine ---------- */
const LIT_CACHE = new Map();
const litValue = (raw) => { if (typeof raw !== "string") return parseLiteral(raw); let v = LIT_CACHE.get(raw); if (v === undefined) { v = parseLiteral(raw); if (LIT_CACHE.size > 300000) LIT_CACHE.clear(); LIT_CACHE.set(raw, v === undefined ? null : v); } return v; };
const keyOf = (sid, r, c) => sid + "!" + r + "," + c;
const SPILL_RE = /\b(UNIQUE|SORT|FILTER|TEXTSPLIT|SEQUENCE)\s*\(/i;

function createEngine(wb, overrides) {
  const byId = new Map(); const byName = new Map();
  for (const sh of wb.sheets) { byId.set(sh.id, sh); byName.set(sh.name.toLowerCase(), sh); }
  const names = wb.names || {};
  const memo = new Map(); const stack = new Set(); const spill = new Map(); const anchors = new Map();
  const ensured = new Set(); const candidates = new Map();
  const cycles = new Set();

  const rawOf = (sh, r, c) => {
    if (overrides) { const k = keyOf(sh.id, r, c); if (overrides.has(k)) return overrides.get(k); }
    const cell = sh.cells[A(r, c)]; return cell ? cell.v : undefined;
  };
  const sheetFor = (name, ctxSid) => (name ? byName.get(name.toLowerCase()) : byId.get(ctxSid));

  function getCandidates(sh) {
    let list = candidates.get(sh.id);
    if (!list) {
      list = [];
      for (const [addr, cell] of Object.entries(sh.cells)) {
        if (isFormula(cell.v)) { const body = cell.v.slice(1); const ast = parseCached(body); if (SPILL_RE.test(body) || ast.type === "range" || (ast.type === "call" && ["XLOOKUP", "INDEX"].includes(ast.name))) { const p = parseA1(addr); list.push(p); } }
      }
      candidates.set(sh.id, list);
    }
    return list;
  }
  function ensureSpills(sh) {
    if (ensured.has(sh.id)) return; ensured.add(sh.id);
    for (const p of getCandidates(sh)) { const k = keyOf(sh.id, p.r, p.c); if (!stack.has(k) && !memo.has(k)) evalCell(sh, p.r, p.c); }
  }
  function getValue(sh, r, c) {
    const raw = rawOf(sh, r, c);
    if (raw === undefined || raw === null || raw === "") {
      const k = keyOf(sh.id, r, c);
      if (spill.has(k)) return spill.get(k).v;
      ensureSpills(sh);
      if (spill.has(k)) return spill.get(k).v;
      return null;
    }
    const v = evalCell(sh, r, c);
    if (isArr(v)) return v[0][0];
    return v;
  }
  function evalCell(sh, r, c) {
    const k = keyOf(sh.id, r, c);
    if (memo.has(k)) return memo.get(k);
    const raw = rawOf(sh, r, c);
    if (!isFormula(raw)) { const v = litValue(raw); memo.set(k, v); return v; }
    if (stack.has(k)) { cycles.add(k); return ERR("#CIRCULAR!", "Circular reference"); }
    stack.add(k);
    let v;
    try {
      const ast = parseCached(raw.slice(1));
      if (ast.type === "perr") v = ast.err;
      else v = evalNode(ast, { sid: sh.id });
    } catch (e) { v = isErr(e) ? e : ERR("#VALUE!", String(e && e.message || e)); }
    stack.delete(k);
    if (cycles.has(k) && !isErr(v)) v = ERR("#CIRCULAR!", "Circular reference");
    if (isArr(v)) {
      if (v.length === 1 && v[0].length === 1) v = v[0][0];
      else if (!v.length || !v[0].length) v = ERR("#N/A");
      else {
        let blocked = false;
        for (let i = 0; i < v.length && !blocked; i++) for (let j = 0; j < v[0].length; j++) {
          if (i === 0 && j === 0) continue; const tr = r + i, tc = c + j;
          const tRaw = rawOf(sh, tr, tc); const tk = keyOf(sh.id, tr, tc);
          if ((tRaw !== undefined && tRaw !== null && tRaw !== "") || (spill.has(tk) && spill.get(tk).anchor !== k)) { blocked = true; break; }
        }
        if (blocked) v = ERR("#SPILL!", "Spill range isn't blank");
        else {
          for (let i = 0; i < v.length; i++) for (let j = 0; j < v[0].length; j++) {
            if (i === 0 && j === 0) continue; const val = v[i][j];
            spill.set(keyOf(sh.id, r + i, c + j), { v: val === null ? "" : val, anchor: k });
          }
          anchors.set(k, { rows: v.length, cols: v[0].length });
        }
      }
    }
    memo.set(k, v);
    return v;
  }
  function rangeValues(sh, r1, c1, r2, c2) {
    const out = [];
    for (let r = r1; r <= r2; r++) { const row = []; for (let c = c1; c <= c2; c++) { const v = getValue(sh, r, c); row.push(isSpark(v) ? null : v); } out.push(row); }
    return out;
  }
  function resolveName(name, ctx) {
    const key = Object.keys(names).find((n) => n.toLowerCase() === name.toLowerCase());
    if (!key) return ERR("#NAME?", "Unknown name " + name);
    const def = names[key]; const sh = byId.get(def.sheet); if (!sh) return ERR("#REF!");
    const g = parseRangeA1(def.ref); if (!g) return ERR("#REF!");
    if (g.r1 === g.r2 && g.c1 === g.c2) return getValue(sh, g.r1, g.c1);
    return rangeValues(sh, g.r1, g.c1, g.r2, g.c2);
  }
  function evalNode(node, ctx) {
    switch (node.type) {
      case "num": return node.v; case "str": return node.v; case "bool": return node.v; case "err": return ERR(node.v);
      case "empty": return null;
      case "ref": { const sh = sheetFor(node.sheet, ctx.sid); if (!sh) return ERR("#REF!", "Sheet not found"); return getValue(sh, node.r, node.c); }
      case "range": { const sh = sheetFor(node.sheet, ctx.sid); if (!sh) return ERR("#REF!", "Sheet not found"); if ((node.r2 - node.r1 + 1) * (node.c2 - node.c1 + 1) > 200000) return ERR("#VALUE!", "Range too large"); return rangeValues(sh, node.r1, node.c1, node.r2, node.c2); }
      case "name": return resolveName(node.name, ctx);
      case "un": { const a = evalNode(node.a, ctx); return mapArr(a, (x) => { const n = toNum(x); return isErr(n) ? n : node.op === "-" ? -n : n; }); }
      case "pct": { const a = evalNode(node.a, ctx); return mapArr(a, (x) => { const n = toNum(x); return isErr(n) ? n : n / 100; }); }
      case "bin": { const l = evalNode(node.l, ctx); const r = evalNode(node.r, ctx); return broadcast(l, r, (a, b) => binScalar(node.op, a, b)); }
      case "call": return callFn(node, ctx);
      default: return ERR("#VALUE!");
    }
  }
  function callFn(node, ctx) {
    const name = node.name;
    if (LAZY.has(name)) {
      const a = node.args;
      if (name === "IF") {
        if (a.length < 2) return ERR("#VALUE!", "IF needs at least 2 arguments");
        const t = evalNode(a[0], ctx);
        if (isArr(t)) { const tv = evalNode(a[1], ctx); const fv = a[2] ? evalNode(a[2], ctx) : false; return broadcast(broadcast(t, tv, (x, y) => [x, y]), fv, (xy, f) => { const b = toBool(xy[0]); return isErr(b) ? b : b ? xy[1] : f; }); }
        const b = toBool(t); if (isErr(b)) return b;
        return b ? evalNode(a[1], ctx) : a[2] ? evalNode(a[2], ctx) ?? 0 : false;
      }
      if (name === "IFS") {
        for (let i = 0; i + 1 < a.length; i += 2) { const b = toBool(evalNode(a[i], ctx)); if (isErr(b)) return b; if (b) return evalNode(a[i + 1], ctx); }
        return ERR("#N/A", "No IFS condition was true");
      }
      if (name === "IFERROR" || name === "IFNA") {
        const v = evalNode(a[0], ctx);
        const bad = (x) => isErr(x) && (name === "IFERROR" || x.err === "#N/A");
        if (isArr(v)) { if (!v.flat().some(bad)) return v; const alt = a[1] ? evalNode(a[1], ctx) : ""; return v.map((row) => row.map((x) => (bad(x) ? (isArr(alt) ? alt[0][0] : alt) : x))); }
        return bad(v) ? (a[1] ? evalNode(a[1], ctx) : "") : v;
      }
    }
    const fn = FUNCS[name];
    if (!fn) return ERR("#NAME?", "Unknown function " + name);
    const args = node.args.map((n) => evalNode(n, ctx));
    const passErrs = ["COUNT", "COUNTA", "COUNTBLANK", "ISERROR", "ISNUMBER", "ISTEXT", "ISBLANK", "COUNTIF", "COUNTIFS", "XLOOKUP", "VLOOKUP", "INDEX", "MATCH", "FILTER", "SORT", "UNIQUE", "SUMIF", "SUMIFS", "AVERAGEIF", "AVERAGEIFS", "SPARKLINE"];
    if (!passErrs.includes(name)) { for (const v of args) if (isErr(v)) return v; }
    const res = fn(args, ctx);
    return res === undefined ? null : res;
  }

  /* public */
  const sheetValue = (sid, r, c) => { const sh = byId.get(sid); if (!sh) return null; return getValue(sh, r, c); };
  const cellResult = (sid, r, c) => { const sh = byId.get(sid); if (!sh) return null; const raw = rawOf(sh, r, c); if (raw === undefined || raw === null || raw === "") return getValue(sh, r, c); return evalCell(sh, r, c); };
  const computeSheet = (sid) => {
    const sh = byId.get(sid); const values = new Map(); if (!sh) return { values, spill: new Map(), anchors: new Map() };
    for (const addr of Object.keys(sh.cells)) { const p = parseA1(addr); if (!p) continue; const v = evalCell(sh, p.r, p.c); values.set(addr, isArr(v) ? v[0][0] : v); }
    ensureSpills(sh);
    const sp = new Map(); const prefix = sid + "!";
    for (const [k, o] of spill) if (k.startsWith(prefix)) { const [r, c] = k.slice(prefix.length).split(",").map(Number); sp.set(A(r, c), o.v); values.set(A(r, c), o.v); }
    const an = new Map(); for (const [k, o] of anchors) if (k.startsWith(prefix)) { const [r, c] = k.slice(prefix.length).split(",").map(Number); an.set(A(r, c), o); }
    return { values, spill: sp, anchors: an };
  };
  const lazyValues = (sid) => {
    const sh = byId.get(sid); let full = null;
    const materialize = () => { if (!full) full = computeSheet(sid).values; return full; };
    return {
      get(addr) { if (full) return full.get(addr); if (!sh) return undefined; const p = parseA1(addr); if (!p) return undefined; const raw = rawOf(sh, p.r, p.c); const v = getValue(sh, p.r, p.c); if ((raw === undefined || raw === "" || raw === null) && v === null) return undefined; return v; },
      [Symbol.iterator]() { return materialize()[Symbol.iterator](); },
      entries() { return materialize().entries(); }, keys() { return materialize().keys(); },
      get size() { return materialize().size; },
    };
  };
  const evalExpr = (node, sid) => { try { return evalNode(node, { sid }); } catch (e) { return isErr(e) ? e : ERR("#VALUE!"); } };
  const evalFormulaText = (text, sid) => { const body = text[0] === "=" ? text.slice(1) : text; const ast = parseCached(body); if (ast.type === "perr") return ast.err; const v = evalExpr(ast, sid); return v; };
  return { sheetValue, cellResult, computeSheet, lazyValues, evalExpr, evalFormulaText, cycles, sheetFor };
}

/* ---------- dependency graph ---------- */
function collectRefs(ast, out) {
  if (!ast) return out;
  switch (ast.type) {
    case "ref": out.push({ sheet: ast.sheet, r1: ast.r, c1: ast.c, r2: ast.r, c2: ast.c }); break;
    case "range": out.push({ sheet: ast.sheet, r1: ast.r1, c1: ast.c1, r2: ast.r2, c2: ast.c2 }); break;
    case "name": out.push({ name: ast.name }); break;
    case "bin": collectRefs(ast.l, out); collectRefs(ast.r, out); break;
    case "un": case "pct": collectRefs(ast.a, out); break;
    case "call": ast.args.forEach((a) => collectRefs(a, out)); break;
    default: break;
  }
  return out;
}
/* Returns list of resolved refs {sid, r1,c1,r2,c2, viaName} for a formula */
function resolvedRefs(wb, sid, raw) {
  if (!isFormula(raw)) return [];
  const ast = parseCached(raw.slice(1)); if (ast.type === "perr") return [];
  const byName = new Map(wb.sheets.map((s) => [s.name.toLowerCase(), s.id]));
  const out = [];
  for (const ref of collectRefs(ast, [])) {
    if (ref.name) {
      const key = Object.keys(wb.names || {}).find((n) => n.toLowerCase() === ref.name.toLowerCase());
      if (key) { const d = wb.names[key]; const g = parseRangeA1(d.ref); if (g) out.push({ sid: d.sheet, ...g, viaName: key }); }
    } else {
      const s = ref.sheet ? byName.get(ref.sheet.toLowerCase()) : sid;
      if (s) out.push({ sid: s, r1: ref.r1, c1: ref.c1, r2: ref.r2, c2: ref.c2 });
    }
  }
  return out;
}
function buildDependencyGraph(wb) {
  const nodes = new Map();
  for (const sh of wb.sheets) for (const [addr, cell] of Object.entries(sh.cells)) {
    if (!isFormula(cell.v)) continue; const p = parseA1(addr);
    nodes.set(keyOf(sh.id, p.r, p.c), { sid: sh.id, r: p.r, c: p.c, refs: resolvedRefs(wb, sh.id, cell.v) });
  }
  return nodes;
}
/* DFS three-colour cycle detection over formula cells */
function findCycles(wb, graph) {
  const g = graph || buildDependencyGraph(wb);
  const color = new Map(); const inCycle = new Set();
  const edges = (k) => {
    const n = g.get(k); if (!n) return [];
    const out = [];
    for (const rf of n.refs) {
      if ((rf.r2 - rf.r1 + 1) * (rf.c2 - rf.c1 + 1) > 5000) continue;
      for (let r = rf.r1; r <= rf.r2; r++) for (let c = rf.c1; c <= rf.c2; c++) { const k2 = keyOf(rf.sid, r, c); if (g.has(k2)) out.push(k2); }
    }
    return out;
  };
  for (const start of g.keys()) {
    if (color.get(start)) continue;
    const st = [[start, edges(start), 0]]; const path = [start]; color.set(start, 1);
    while (st.length) {
      const top = st[st.length - 1];
      if (top[2] >= top[1].length) { color.set(top[0], 2); st.pop(); path.pop(); continue; }
      const nx = top[1][top[2]++];
      const col = color.get(nx);
      if (col === 1) { const i = path.indexOf(nx); for (let j = i; j < path.length; j++) inCycle.add(path[j]); }
      else if (!col) { color.set(nx, 1); path.push(nx); st.push([nx, edges(nx), 0]); }
    }
  }
  return inCycle;
}
const refContains = (rf, sid, r, c) => rf.sid === sid && r >= rf.r1 && r <= rf.r2 && c >= rf.c1 && c <= rf.c2;

/* ---------- display formatting ---------- */
const INR0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const INR2 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const USD0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const USD2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (serial) => { const d = dateFromSerial(serial); return String(d.getUTCDate()).padStart(2, "0") + "-" + MONTHS[d.getUTCMonth()] + "-" + d.getUTCFullYear(); };
const fmtLakh = (n) => { const a = Math.abs(n); const s = n < 0 ? "-" : ""; if (a >= 1e7) return s + "₹" + (a / 1e7).toFixed(2) + " Cr"; if (a >= 1e5) return s + "₹" + (a / 1e5).toFixed(2) + " L"; return s + "₹" + INR0.format(a); };
function formatValue(v, fmt, dec) {
  if (v === null || v === undefined) return "";
  if (isErr(v)) return v.err;
  if (isSpark(v)) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") {
    const d = dec;
    switch (fmt) {
      case "inr": return (v < 0 ? "-₹" : "₹") + (d != null ? new Intl.NumberFormat("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }).format(Math.abs(v)) : Math.abs(v) >= 100 ? INR0.format(Math.abs(v)) : INR2.format(Math.abs(v)));
      case "lakh": return fmtLakh(v);
      case "usd": return (v < 0 ? "-$" : "$") + (d != null ? new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).format(Math.abs(v)) : Math.abs(v) >= 1000 ? USD0.format(Math.abs(v)) : USD2.format(Math.abs(v)));
      case "pct": { const p = v * 100; const dd = d != null ? d : Math.abs(p - Math.round(p)) < 1e-9 ? 0 : 1; return p.toFixed(dd) + "%"; }
      case "num": return new Intl.NumberFormat("en-IN", { minimumFractionDigits: d ?? 0, maximumFractionDigits: d ?? 2 }).format(v);
      case "date": return fmtDate(v);
      default: {
        if (d != null) return v.toFixed(d);
        if (Number.isInteger(v)) return Math.abs(v) >= 1e15 ? v.toExponential(4) : String(v);
        const r = +v.toPrecision(10); return Math.abs(r) < 1e-6 && r !== 0 ? r.toExponential(3) : String(r);
      }
    }
  }
  return String(v);
}
const plainNumber = (v) => (typeof v === "number" ? String(+v.toPrecision(12)) : toStr(v));

/* ---------- goal seek (secant with bracketing bisection fallback) ---------- */
function goalSeek(wb, targetSid, targetAddr, target, inputSid, inputAddr) {
  const tp = parseA1(targetAddr), ip = parseA1(inputAddr);
  const key = keyOf(inputSid, ip.r, ip.c);
  let iterations = 0;
  const f = (x) => {
    iterations++;
    const eng = createEngine(wb, new Map([[key, x]]));
    const v = eng.sheetValue(targetSid, tp.r, tp.c);
    return typeof v === "number" ? v - target : NaN;
  };
  const sh = wb.sheets.find((s) => s.id === inputSid);
  const start = parseLiteral(sh.cells[inputAddr] ? sh.cells[inputAddr].v : 0);
  let x0 = typeof start === "number" ? start : 0;
  let f0 = f(x0);
  if (Number.isNaN(f0)) return { ok: false, message: "The target cell does not return a number." };
  const tol = Math.max(1e-7, Math.abs(target) * 1e-9);
  if (Math.abs(f0) <= tol) return { ok: true, x: x0, iterations, achieved: target + f0 };
  let x1 = x0 === 0 ? 1 : x0 * 1.05; let f1 = f(x1);
  for (let i = 0; i < 60 && Number.isFinite(f1); i++) {
    if (Math.abs(f1) <= tol) return { ok: true, x: x1, iterations, achieved: target + f1 };
    if (f1 === f0) break;
    const x2 = x1 - f1 * (x1 - x0) / (f1 - f0);
    if (!Number.isFinite(x2)) break;
    x0 = x1; f0 = f1; x1 = x2; f1 = f(x1);
  }
  // bracketing fallback
  let a = typeof start === "number" ? start : 0; let fa = f(a); let step = Math.max(1, Math.abs(a) * 0.1); let b = a, fb = fa; let found = false;
  for (let k = 0; k < 60 && !found; k++) {
    for (const cand of [a + step, a - step]) { const fc = f(cand); if (Number.isFinite(fc) && Number.isFinite(fa) && Math.sign(fc) !== Math.sign(fa)) { b = cand; fb = fc; found = true; break; } }
    step *= 2;
  }
  if (!found) return { ok: false, message: "Could not find a value of the input that reaches the target. Check that the target depends on the input cell.", iterations };
  let lo = Math.min(a, b), hi = Math.max(a, b); let flo = lo === a ? fa : fb;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2; const fm = f(mid);
    if (Math.abs(fm) <= tol || (hi - lo) / 2 < 1e-12) return { ok: true, x: mid, iterations, achieved: target + fm };
    if (Math.sign(fm) === Math.sign(flo)) { lo = mid; flo = fm; } else hi = mid;
  }
  const mid = (lo + hi) / 2; return { ok: true, x: mid, iterations, achieved: target + f(mid) };
}

/* ---------- workbook helpers ---------- */
const uid = () => Math.random().toString(36).slice(2, 9);
const UR_CACHE = new WeakMap();
function usedRange(sheet) {
  const hit = UR_CACHE.get(sheet.cells); if (hit !== undefined) return hit;
  let r2 = -1, c2 = -1;
  for (const addr of Object.keys(sheet.cells)) { const c = sheet.cells[addr]; if (c.v === undefined || c.v === null || c.v === "") continue; const p = parseA1(addr); if (p.r > r2) r2 = p.r; if (p.c > c2) c2 = p.c; }
  const out = r2 < 0 ? null : { r1: 0, c1: 0, r2, c2 }; UR_CACHE.set(sheet.cells, out); return out;
}
function parseTSV(text) {
  const delim = text.indexOf("\t") >= 0 ? "\t" : ",";
  return parseDelimited(text, delim);
}
function parseDelimited(text, delim) {
  const rows = []; let row = []; let cur = ""; let q = false; let i = 0;
  const s = text.replace(/\r\n?/g, "\n");
  while (i < s.length) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i += 2; continue; } q = false; i++; continue; } cur += ch; i++; continue; }
    if (ch === '"' && cur === "") { q = true; i++; continue; }
    if (ch === delim) { row.push(cur); cur = ""; i++; continue; }
    if (ch === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; i++; continue; }
    cur += ch; i++;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const csvCell = (s, delim) => { const t = String(s ?? ""); return t.includes(delim) || t.includes('"') || t.includes("\n") ? '"' + t.replace(/"/g, '""') + '"' : t; };
