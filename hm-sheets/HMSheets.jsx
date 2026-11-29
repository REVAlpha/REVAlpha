import React, { useState, useEffect, useMemo, useRef, useCallback, memo } from "react";
import { createRoot } from "react-dom/client";
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell as PieCell,
  ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip, Legend, ComposedChart, Treemap, FunnelChart, Funnel, LabelList, ReferenceLine,
} from "recharts";
import {
  Search, Mic, MicOff, Undo2, Redo2, Upload, Download, Bold, Italic, AlignLeft, AlignCenter, AlignRight,
  Palette, IndianRupee, DollarSign, Percent, CheckSquare, Tag, BarChart3, Bot, Table2, MessageCircle, Moon, Sun,
  Plus, X, Copy, Trash2, Pencil, ChevronDown, ChevronRight, Sparkles, Send, Lock, Filter, ArrowDownAZ, ArrowUpAZ,
  Scissors, ClipboardPaste, Eraser, Rows3, Columns3, SlidersHorizontal, Target, ScanEye, ShieldCheck, History,
  Presentation, GitCompare, RotateCcw, Save, FileSpreadsheet, FileJson, FileText, FilePlus2, Wand2, Hash,
  AlertTriangle, CircleDot, Info, Check, Replace, ListFilter, PaintBucket, Type, Gauge, Camera, Eye, EyeOff,
  LayoutPanelLeft, PanelBottom, PanelRight, Command, Keyboard, CornerDownLeft, Image as ImageIcon, LineChart as LineIcon,
  PieChart as PieIcon, AreaChart as AreaIcon, ScatterChart as ScatterIcon, Calculator, Snowflake, Split, CopyMinus, Highlighter,
  ArrowDownToLine, Languages, Zap, CalendarDays, StickyNote, ListOrdered, Kanban, GanttChart, LayoutGrid, Settings2, ClipboardList, Workflow, ChevronLeft, ExternalLink, Users, Wifi, WifiOff, CloudUpload, Layers, Sigma, Braces,
} from "lucide-react";
import * as XLSX from "xlsx-js-style";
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
      if (src[j] === "[") {
        let depth = 0, q = j; for (; q < n; q++) { if (src[q] === "[") depth++; else if (src[q] === "]") { depth--; if (depth === 0) break; } }
        if (depth !== 0) throw ERR("#ERROR!", "Missing ] in table reference");
        toks.push({ t: "sref", table: id, spec: src.slice(j + 1, q), s: start, e: q + 1 }); i = q + 1; continue;
      }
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
    if (ch === "[") { let depth = 0, q = i; for (; q < n; q++) { if (src[q] === "[") depth++; else if (src[q] === "]") { depth--; if (depth === 0) break; } } if (depth !== 0) throw ERR("#ERROR!", "Missing ]"); toks.push({ t: "sref", table: "", spec: src.slice(i + 1, q), s: start, e: q + 1 }); i = q + 1; continue; }
    if (ch === "{") { let q = i + 1; let inS = false; for (; q < n; q++) { if (src[q] === '"') inS = !inS; else if (src[q] === "}" && !inS) break; } if (q >= n) throw ERR("#ERROR!", "Missing }"); toks.push({ t: "arr", v: src.slice(i + 1, q), s: start, e: q + 1 }); i = q + 1; continue; }
    if (ch === "}") throw ERR("#ERROR!", "Unexpected }");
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
  function postfix() {
    let a = primary();
    for (;;) {
      if (isOp("%")) { const t = next(); a = { type: "pct", a, s: a.s, e: t.e }; continue; }
      if (peek() && peek().t === "lp" && (a.type === "call" || a.paren || a.type === "name")) {
        next(); const args = [];
        if (peek() && peek().t === "rp") { const rp = next(); a = { type: "invoke", fn: a, args, s: a.s, e: rp.e }; continue; }
        for (;;) { args.push(comparison()); const sep = next(); if (!sep) fail("Missing )"); if (sep.t === "rp") { a = { type: "invoke", fn: a, args, s: a.s, e: sep.e }; break; } if (sep.t !== "comma") fail("Expected , or )"); }
        continue;
      }
      return a;
    }
  }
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
      case "sref": return { type: "sref", table: t.table, spec: t.spec, s: t.s, e: t.e };
      case "arr": {
        const rows = t.v.split(";").map((row) => row.split(",").map((x) => { const y = x.trim(); if (/^".*"$/.test(y)) return y.slice(1, -1).replace(/""/g, '"'); if (/^(true|false)$/i.test(y)) return /^true$/i.test(y); const n2 = Number(y); return y === "" ? null : Number.isFinite(n2) ? n2 : y; }));
        const w = Math.max(...rows.map((r) => r.length)); rows.forEach((r) => { while (r.length < w) r.push(null); });
        return { type: "arrlit", v: rows, s: t.s, e: t.e };
      }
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
const padTo = (rows, w) => rows.map((r) => { const o = [...r]; while (o.length < w) o.push(ERR("#N/A")); return o; });
const regexOf = (pat, ci, flags) => { try { return new RegExp(toStr(pat), (ci ? "i" : "") + (flags || "")); } catch (e) { return ERR("#VALUE!", "Invalid regular expression"); } };
Object.assign(FUNCS, {
  VSTACK: (args) => { const as = args.map(as2D); const w = Math.max(...as.map((a) => a[0].length)); return as.flatMap((a) => padTo(a, w)); },
  HSTACK: (args) => { const as = args.map(as2D); const h = Math.max(...as.map((a) => a.length)); return Array.from({ length: h }, (_, i) => as.flatMap((a) => (a[i] ? a[i] : a[0].map(() => ERR("#N/A"))))); },
  TAKE: (args) => { const T = as2D(args[0]); const r = args[1] == null ? T.length : toNum(args[1]); const c = args[2] == null ? T[0].length : toNum(args[2]); if (!r || !c) return ERR("#CALC!", "Empty result"); const rows = r > 0 ? T.slice(0, r) : T.slice(r); return rows.map((row) => (c > 0 ? row.slice(0, c) : row.slice(c))); },
  DROP: (args) => { const T = as2D(args[0]); const r = args[1] == null ? 0 : toNum(args[1]); const c = args[2] == null ? 0 : toNum(args[2]); const rows = r >= 0 ? T.slice(r) : T.slice(0, r); const out = rows.map((row) => (c >= 0 ? row.slice(c) : row.slice(0, c))); return out.length && out[0].length ? out : ERR("#CALC!", "Empty result"); },
  CHOOSECOLS: (args) => { const T = as2D(args[0]); const idx = args.slice(1).flatMap(flat).map(toNum); if (idx.some((i) => isErr(i) || !i || Math.abs(i) > T[0].length)) return ERR("#VALUE!", "Column index out of range"); return T.map((row) => idx.map((i) => row[i > 0 ? i - 1 : row.length + i])); },
  CHOOSEROWS: (args) => { const T = as2D(args[0]); const idx = args.slice(1).flatMap(flat).map(toNum); if (idx.some((i) => isErr(i) || !i || Math.abs(i) > T.length)) return ERR("#VALUE!", "Row index out of range"); return idx.map((i) => T[i > 0 ? i - 1 : T.length + i]); },
  TOCOL: (args) => { const ign = args[1] == null ? 0 : toNum(args[1]); const byCol = args[2] != null && toBool(args[2]) === true; const T = as2D(args[0]); const list = byCol ? T[0].flatMap((_, j) => T.map((r) => r[j])) : T.flat(); const keep = list.filter((v) => !((ign === 1 || ign === 3) && (v === null || v === "")) && !((ign === 2 || ign === 3) && isErr(v))); return keep.length ? keep.map((v) => [v]) : ERR("#CALC!"); },
  TOROW: (args) => { const r = FUNCS.TOCOL(args); return isErr(r) ? r : [r.map((x) => x[0])]; },
  WRAPROWS: (args) => { const v = flat(args[0]); const n = toNum(args[1]); if (isErr(n) || n < 1) return ERR("#VALUE!"); const pad = args[2] == null ? ERR("#N/A") : args[2]; const out = []; for (let i = 0; i < v.length; i += n) { const row = v.slice(i, i + n); while (row.length < n) row.push(pad); out.push(row); } return out; },
  WRAPCOLS: (args) => { const r = FUNCS.WRAPROWS(args); return isErr(r) ? r : r[0].map((_, j) => r.map((row) => row[j])); },
  TRANSPOSE: (args) => { const T = as2D(args[0]); return T[0].map((_, j) => T.map((r) => r[j])); },
  XMATCH: (args) => { const { vec } = lookupVec(args[1]); const i = xmatch(args[0], vec, args[2] == null ? 0 : toNum(args[2]), args[3] == null ? 1 : toNum(args[3])); return i < 0 ? ERR("#N/A") : i + 1; },
  SORTBY: (args) => { const T = as2D(args[0]).map((r, i) => ({ r, i })); const keys = []; for (let k = 1; k < args.length; k += 2) keys.push({ v: as2D(args[k]).map((r) => r[0]), d: args[k + 1] == null ? 1 : toNum(args[k + 1]) }); if (keys.some((k) => k.v.length !== T.length)) return ERR("#VALUE!", "by_array must match the array's rows"); T.sort((a, b) => { for (const k of keys) { const c = cmp(k.v[a.i], k.v[b.i]); if (c) return c * (k.d < 0 ? -1 : 1); } return 0; }); return T.map((x) => x.r); },
  REGEXTEST: (args) => { const re = regexOf(args[1], args[2] != null && toNum(args[2]) === 1); if (isErr(re)) return re; return mapArr(args[0], (x) => re.test(toStr(x))); },
  REGEXEXTRACT: (args) => {
    const mode = args[2] == null ? 0 : toNum(args[2]); const re = regexOf(args[1], args[3] != null && toNum(args[3]) === 1, mode === 1 ? "g" : ""); if (isErr(re)) return re; const t = toStr(args[0]);
    if (mode === 1) { const all = [...t.matchAll(re)].map((m) => [m[0]]); return all.length ? all : ERR("#N/A", "No match"); }
    const m = re.exec(t); if (!m) return ERR("#N/A", "No match"); if (mode === 2) return m.length > 1 ? [m.slice(1).map((x) => x ?? "")] : ERR("#N/A", "Pattern has no groups"); return m[0];
  },
  REGEXREPLACE: (args) => { const occ = args[3] == null ? 0 : toNum(args[3]); const re = regexOf(args[1], args[4] != null && toNum(args[4]) === 1, "g"); if (isErr(re)) return re; const rep = toStr(args[2]); return mapArr(args[0], (x) => { let n = 0; const t = toStr(x); if (!occ) return t.replace(re, rep); const all = [...t.matchAll(re)]; const target = occ > 0 ? occ : all.length + occ + 1; return t.replace(re, (...m) => { n++; return n === target ? m[0].replace(new RegExp(re.source, re.flags.replace("g", "")), rep) : m[0]; }); }); },
  SUBTOTAL: (args) => { const f = toNum(args[0]) % 100; const rest = args.slice(1); const map = { 1: "AVERAGE", 2: "COUNT", 3: "COUNTA", 4: "MAX", 5: "MIN", 6: "PRODUCT", 7: "STDEV", 8: "STDEV.P", 9: "SUM" }; const fn = FUNCS[map[f]]; return fn ? fn(rest) : ERR("#VALUE!", "SUBTOTAL function number must be 1-9 or 101-109"); },
  PERCENTOF: (args) => { const a = numsOf([args[0]]), b = numsOf([args[1]]); if (isErr(a)) return a; if (isErr(b)) return b; const sb = b.reduce((x, y) => x + y, 0); return sb ? a.reduce((x, y) => x + y, 0) / sb : ERR("#DIV/0!"); },
  QUERY: (args) => { try { return runQuery(as2D(args[0]), args[1], args[2]); } catch (e) { return isErr(e) ? e : ERR("#VALUE!", String(e.message || e)); } },
  "FORECAST.LINEAR": (args) => { const x = toNum(args[0]); const ys = as2D(args[1]).flat(), xs = as2D(args[2]).flat(); const pts = ys.map((y, i) => [xs[i], y]).filter(([a, b]) => typeof a === "number" && typeof b === "number"); if (pts.length < 2) return ERR("#DIV/0!"); const mx = pts.reduce((s2, p) => s2 + p[0], 0) / pts.length, my = pts.reduce((s2, p) => s2 + p[1], 0) / pts.length; const sxx = pts.reduce((s2, p) => s2 + (p[0] - mx) ** 2, 0); if (!sxx) return ERR("#DIV/0!"); const b = pts.reduce((s2, p) => s2 + (p[0] - mx) * (p[1] - my), 0) / sxx; return mapArr(x, (xx) => my + b * (toNum(xx) - mx)); },
  "FORECAST.ETS": (args) => etsCall(args, "value"),
  "FORECAST.ETS.CONFINT": (args) => etsCall(args, "confint"),
  "FORECAST.ETS.SEASONALITY": (args) => etsCall([null, args[0], args[1], args[2]], "season"),
});
function etsCall(args, kind) {
  const ys0 = as2D(args[1]).flat(), xs0 = as2D(args[2]).flat(); const pts = ys0.map((y, i) => [toDate(xs0[i]), y]).filter(([x, y]) => typeof x === "number" && typeof y === "number").sort((a, b) => a[0] - b[0]);
  if (pts.length < 3) return ERR("#VALUE!", "Need at least 3 points");
  const steps = pts.slice(1).map((p, i) => p[0] - pts[i][0]).sort((a, b) => a - b); const step = steps[Math.floor(steps.length / 2)] || 1;
  const seasonArg = kind === "confint" ? args[4] : args[3]; const season = seasonArg == null ? -1 : toNum(seasonArg) === 1 ? -1 : toNum(seasonArg);
  const M = etsModel(pts.map((p) => p[1]), isErr(season) ? -1 : season);
  if (kind === "season") return M.m;
  const last = pts[pts.length - 1][0];
  return mapArr(args[0], (t0) => { const t = toDate(t0); if (isErr(t)) return t; const h = Math.max(1, Math.round((t - last) / step)); if (kind === "value") return etsForecast(M, h); const conf = args[3] == null ? 0.95 : toNum(args[3]); const z = conf >= 0.99 ? 2.576 : conf >= 0.95 ? 1.96 : conf >= 0.9 ? 1.645 : 1.282; return z * M.sigma * Math.sqrt(h); });
}
FUNCS.FORECAST = FUNCS["FORECAST.LINEAR"];
FUNCS.ROWS = (args) => as2D(args[0]).length; FUNCS.COLUMNS = (args) => as2D(args[0])[0].length;
const ENGINE_FNS = new Set(["ROW", "COLUMN", "LET", "LAMBDA", "MAP", "REDUCE", "SCAN", "BYROW", "BYCOL", "MAKEARRAY", "GROUPBY", "PIVOTBY", "DATATABLE", "PY"]);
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
  LET: "LET(name, value, [name2, value2, …], calculation)", LAMBDA: "LAMBDA(param1, …, calculation) — save in Name Manager to reuse",
  MAP: "MAP(array, LAMBDA(x, …))", REDUCE: "REDUCE(initial, array, LAMBDA(acc, x, …))", SCAN: "SCAN(initial, array, LAMBDA(acc, x, …))", BYROW: "BYROW(array, LAMBDA(row, …))", BYCOL: "BYCOL(array, LAMBDA(col, …))", MAKEARRAY: "MAKEARRAY(rows, cols, LAMBDA(r, c, …))",
  GROUPBY: "GROUPBY(row_fields, values, function, [field_headers], [total_depth], [sort_order], [filter])", PIVOTBY: "PIVOTBY(row_fields, col_fields, values, function, [field_headers])",
  VSTACK: "VSTACK(array1, array2, …)", HSTACK: "HSTACK(array1, array2, …)", TAKE: "TAKE(array, rows, [cols])", DROP: "DROP(array, rows, [cols])", CHOOSECOLS: "CHOOSECOLS(array, col1, …)", CHOOSEROWS: "CHOOSEROWS(array, row1, …)",
  TOCOL: "TOCOL(array, [ignore], [by_col])", TOROW: "TOROW(array, [ignore], [by_col])", WRAPROWS: "WRAPROWS(vector, wrap_count, [pad])", WRAPCOLS: "WRAPCOLS(vector, wrap_count, [pad])", TRANSPOSE: "TRANSPOSE(array)", XMATCH: "XMATCH(lookup, array, [match_mode], [search_mode])", SORTBY: "SORTBY(array, by_array1, [order1], …)",
  REGEXTEST: "REGEXTEST(text, pattern, [case_insensitive])", REGEXEXTRACT: "REGEXEXTRACT(text, pattern, [0 first|1 all|2 groups], [case_insensitive])", REGEXREPLACE: "REGEXREPLACE(text, pattern, replacement, [occurrence], [case_insensitive])",
  SUBTOTAL: "SUBTOTAL(function_num, ref1, …) — 9 SUM, 1 AVERAGE, 2 COUNT, 4 MAX, 5 MIN", PERCENTOF: "PERCENTOF(subset, all)", QUERY: "QUERY(data, \"select C, sum(K) where L = 'Active' group by C order by sum(K) desc\", [headers])",
  ROWS: "ROWS(array)", COLUMNS: "COLUMNS(array)", ROW: "ROW([ref])", COLUMN: "COLUMN([ref])", "FORECAST.LINEAR": "FORECAST.LINEAR(x, known_y, known_x)", FORECAST: "FORECAST(x, known_y, known_x)", "FORECAST.ETS": "FORECAST.ETS(target_date, values, timeline, [seasonality])", "FORECAST.ETS.CONFINT": "FORECAST.ETS.CONFINT(target_date, values, timeline, [confidence], [seasonality])", "FORECAST.ETS.SEASONALITY": "FORECAST.ETS.SEASONALITY(values, timeline)",
  DATATABLE: "DATATABLE(result_cell, input_cell, values, [input_cell2, values2]) — what-if table, spills", PY: "PY(\"python code\") — use xl(\"A1:B9\") for data; pandas available",
  SPARKLINE: "SPARKLINE(range, [\"line\"|\"bar\"]) — in-cell mini chart", PRODUCT: "PRODUCT(number1, …)", SUMPRODUCT: "SUMPRODUCT(array1, [array2], …)", COUNTBLANK: "COUNTBLANK(range)",
};
const FUNC_NAMES = Object.keys(FUNC_DOCS).sort();

/* ---------- engine ---------- */
const LIT_CACHE = new Map();
const litValue = (raw) => { if (typeof raw !== "string") return parseLiteral(raw); let v = LIT_CACHE.get(raw); if (v === undefined) { v = parseLiteral(raw); if (LIT_CACHE.size > 300000) LIT_CACHE.clear(); LIT_CACHE.set(raw, v === undefined ? null : v); } return v; };
const keyOf = (sid, r, c) => sid + "!" + r + "," + c;
const SPILL_RE = /\b(UNIQUE|SORT|SORTBY|FILTER|TEXTSPLIT|SEQUENCE|GROUPBY|PIVOTBY|VSTACK|HSTACK|TAKE|DROP|CHOOSECOLS|CHOOSEROWS|TOCOL|TOROW|WRAPROWS|WRAPCOLS|MAP|SCAN|BYROW|BYCOL|MAKEARRAY|QUERY|DATATABLE|PY|REGEXEXTRACT|LET|TRANSPOSE)\s*\(|\[|\{/i;
const isLambda = (v) => v && typeof v === "object" && (v.lambda || v.fnref);
let DT_DEPTH = 0;
/* Python bridge: filled in by the app (Pyodide). get(key) -> {state, value|msg} */
const PYBRIDGE = { get: () => null, request: () => {} };
/* Holt-Winters (additive) for FORECAST.ETS, cached by series */
const ETS_CACHE = new Map();
function etsModel(ys, season) {
  const key = season + "|" + ys.join(","); const hit = ETS_CACHE.get(key); if (hit) return hit;
  const n = ys.length; let m = season;
  if (m === -1) { // auto-detect seasonality from autocorrelation of differenced series
    const d = ys.slice(1).map((y, i) => y - ys[i]); const mean = d.reduce((a, b) => a + b, 0) / (d.length || 1); const v = d.reduce((a, b) => a + (b - mean) ** 2, 0) || 1;
    let best = 0, bestAc = 0.3; for (let lag = 2; lag <= Math.min(Math.floor(n / 2), 366); lag++) { let s2 = 0; for (let i = lag; i < d.length; i++) s2 += (d[i] - mean) * (d[i - lag] - mean); const ac = s2 / v; if (ac > bestAc) { bestAc = ac; best = lag; } }
    m = best;
  }
  if (m < 2 || n < 2 * m) m = 0;
  let bestM = null; const grid = [0.1, 0.2, 0.35, 0.5, 0.7, 0.9]; const bgrid = [0.01, 0.05, 0.15, 0.3]; const ggrid = m ? [0.05, 0.15, 0.3, 0.5] : [0];
  for (const a of grid) for (const b of bgrid) for (const g of ggrid) {
    let L = m ? ys.slice(0, m).reduce((x, y) => x + y, 0) / m : ys[0]; let T = m && n >= 2 * m ? (ys.slice(m, 2 * m).reduce((x, y) => x + y, 0) - ys.slice(0, m).reduce((x, y) => x + y, 0)) / (m * m) : n > 1 ? ys[1] - ys[0] : 0;
    const S = m ? ys.slice(0, m).map((y) => y - L) : []; let sse = 0; let cnt = 0;
    for (let t = m ? m : 1; t < n; t++) { const sI = m ? S[t % m] : 0; const f = L + T + sI; const e = ys[t] - f; sse += e * e; cnt++; const Lp = L; L = a * (ys[t] - sI) + (1 - a) * (L + T); T = b * (L - Lp) + (1 - b) * T; if (m) S[t % m] = g * (ys[t] - L) + (1 - g) * sI; }
    if (!bestM || sse < bestM.sse) bestM = { a, b, g, L, T, S: [...S], sse, m, n, sigma: Math.sqrt(sse / Math.max(1, cnt)) };
  }
  if (ETS_CACHE.size > 200) ETS_CACHE.clear(); ETS_CACHE.set(key, bestM); return bestM;
}
const etsForecast = (M, h) => M.L + h * M.T + (M.m ? M.S[(M.n - 1 + h) % M.m] : 0);
/* QUERY: select / where / group by / order by / limit over a 2D array */
function runQuery(data, q, headersArg) {
  if (!data.length) return ERR("#N/A");
  const hasHead = headersArg != null ? toNum(headersArg) > 0 : data[0].every((v) => typeof v === "string") && data.length > 1 && data[1].some((v) => typeof v === "number");
  const head = hasHead ? data[0].map((h, i) => toStr(h) || colName(i)) : data[0].map((_, i) => colName(i)); const rows = hasHead ? data.slice(1) : data;
  const colOf = (tok) => { const t = tok.trim().replace(/^`|`$/g, ""); const L = /^[A-Za-z]{1,2}$/.test(t) ? colIndex(t) : -1; if (L >= 0 && L < head.length) return L; const hi = head.findIndex((h) => h.toLowerCase() === t.toLowerCase()); if (hi >= 0) return hi; const cm = /^Col(\d+)$/i.exec(t); if (cm) return +cm[1] - 1; throw ERR("#VALUE!", "Unknown column " + t); };
  const src = String(q); const kw = /\b(select|where|group\s+by|pivot|order\s+by|limit|offset|label)\b/gi; const parts = {}; let m2; const marks = [];
  while ((m2 = kw.exec(src))) { const inStr = (src.slice(0, m2.index).match(/'/g) || []).length % 2 === 1; if (!inStr) marks.push({ k: m2[1].toLowerCase().replace(/\s+/g, " "), i: m2.index, e: kw.lastIndex }); }
  marks.forEach((mk, i) => { parts[mk.k] = src.slice(mk.e, i + 1 < marks.length ? marks[i + 1].i : src.length).trim(); });
  let out = rows;
  if (parts.where) {
    const ors = parts.where.split(/\s+or\s+/i).map((o) => o.split(/\s+and\s+/i));
    const test = (row, cond) => { const mm = /^\s*(.+?)\s*(>=|<=|!=|<>|=|>|<|contains|starts with|ends with|is not null|is null)\s*(.*)$/i.exec(cond); if (!mm) throw ERR("#VALUE!", "Bad condition " + cond); const v = row[colOf(mm[1])]; const op = mm[2].toLowerCase(); let rhs = mm[3].trim(); if (op === "is null") return v === null || v === ""; if (op === "is not null") return !(v === null || v === ""); rhs = /^'.*'$/.test(rhs) || /^".*"$/.test(rhs) ? rhs.slice(1, -1) : parseLiteral(rhs); const sv = toStr(v).toLowerCase(), sr = toStr(rhs).toLowerCase(); if (op === "contains") return sv.includes(sr); if (op === "starts with") return sv.startsWith(sr); if (op === "ends with") return sv.endsWith(sr); const c2 = cmp(v, rhs); return op === "=" ? c2 === 0 : op === "!=" || op === "<>" ? c2 !== 0 : op === ">" ? c2 > 0 : op === "<" ? c2 < 0 : op === ">=" ? c2 >= 0 : c2 <= 0; };
    out = out.filter((row) => ors.some((ands) => ands.every((c2) => test(row, c2))));
  }
  const sel = (parts.select || "*").trim();
  const items = sel === "*" ? head.map((_, i) => ({ c: i })) : sel.split(",").map((x) => { const am = /^\s*(sum|avg|count|min|max)\s*\(\s*(.+?)\s*\)\s*$/i.exec(x); return am ? { agg: am[1].toLowerCase(), c: colOf(am[2]) } : { c: colOf(x) }; });
  let result; let labels = items.map((it) => (it.agg ? it.agg + " " + head[it.c] : head[it.c]));
  const aggF = (agg, list) => { const nums = list.filter((v) => typeof v === "number"); if (agg === "count") return list.filter((v) => v !== null && v !== "").length; if (!nums.length) return null; if (agg === "sum") return nums.reduce((a, b) => a + b, 0); if (agg === "avg") return nums.reduce((a, b) => a + b, 0) / nums.length; if (agg === "min") return Math.min(...nums); return Math.max(...nums); };
  if (parts["group by"] || items.some((it) => it.agg)) {
    const gcols = parts["group by"] ? parts["group by"].split(",").map(colOf) : []; const groups = new Map();
    for (const row of out) { const k = gcols.map((g) => toStr(row[g])).join("\u0001"); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(row); }
    result = [...groups.values()].map((grp) => items.map((it) => (it.agg ? aggF(it.agg, grp.map((r) => r[it.c])) : grp[0][it.c])));
  } else result = out.map((row) => items.map((it) => row[it.c]));
  if (parts["order by"]) { const keys = parts["order by"].split(",").map((x) => { const mm = /^(.+?)(\s+(asc|desc))?$/i.exec(x.trim()); const t = mm[1].trim(); const am = /^(sum|avg|count|min|max)\s*\((.+)\)$/i.exec(t); const idx = am ? items.findIndex((it) => it.agg === am[1].toLowerCase() && it.c === colOf(am[2])) : items.findIndex((it) => !it.agg && it.c === colOf(t)); return { idx, dir: mm[3] && mm[3].toLowerCase() === "desc" ? -1 : 1 }; }).filter((k) => k.idx >= 0); result.sort((a, b) => { for (const k of keys) { const c2 = cmp(a[k.idx], b[k.idx]); if (c2) return c2 * k.dir; } return 0; }); }
  if (parts.offset) result = result.slice(parseInt(parts.offset, 10) || 0);
  if (parts.limit) result = result.slice(0, parseInt(parts.limit, 10) || 0);
  if (parts.label) { for (const l of parts.label.split(",")) { const mm = /^\s*(.+?)\s+'(.*)'\s*$/.exec(l); if (!mm) continue; const t = mm[1].trim(); const am = /^(sum|avg|count|min|max)\s*\((.+)\)$/i.exec(t); const idx = am ? items.findIndex((it) => it.agg === am[1].toLowerCase() && it.c === colOf(am[2])) : items.findIndex((it) => !it.agg && it.c === colOf(t)); if (idx >= 0) labels[idx] = mm[2]; } }
  return [labels, ...result.map((r) => r.map((v) => (v === undefined ? null : v)))];
}

function createEngine(wb, overrides) {
  const byId = new Map(); const byName = new Map();
  for (const sh of wb.sheets) { byId.set(sh.id, sh); byName.set(sh.name.toLowerCase(), sh); }
  const names = wb.names || {};
  const tables = new Map();
  for (const sh of wb.sheets) for (const t of sh.tables || []) { const g = parseRangeA1(t.range); if (g) tables.set(t.name.toLowerCase(), { ...t, sh, g }); }
  const tableAt = (sid, r, c) => { for (const t of tables.values()) if (t.sh.id === sid && r >= t.g.r1 && r <= t.g.r2 && c >= t.g.c1 && c <= t.g.c2) return t; return null; };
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
      else v = evalNode(ast, { sid: sh.id, r, c });
      if (isLambda(v)) v = ERR("#CALC!", "A function can't be shown in a cell. Call it, e.g. =MyFunc(A1)");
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
  const nameStack = new Set();
  function resolveName(name, ctx) {
    const lname = name.toLowerCase();
    if (ctx.scope && ctx.scope.has(lname)) return ctx.scope.get(lname);
    const key = Object.keys(names).find((n) => n.toLowerCase() === lname);
    if (!key) { const up = name.toUpperCase(); if (FUNCS[up] || ENGINE_FNS.has(up)) return { fnref: up }; return ERR("#NAME?", "Unknown name " + name); }
    const def = names[key];
    if (def.formula) { if (nameStack.has(lname)) return ERR("#CIRCULAR!"); nameStack.add(lname); try { const ast = parseCached(String(def.formula).replace(/^=/, "")); return ast.type === "perr" ? ast.err : evalNode(ast, { sid: ctx.sid, r: ctx.r, c: ctx.c }); } finally { nameStack.delete(lname); } }
    const sh = byId.get(def.sheet); if (!sh) return ERR("#REF!");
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
      case "sref": return resolveSref(node, ctx);
      case "arrlit": return node.v;
      case "val": return node.v;
      case "invoke": { const fv = evalNode(node.fn, ctx); if (!isLambda(fv)) return isErr(fv) ? fv : ERR("#VALUE!", "Not a function"); return applyFn(fv, node.args.map((a) => evalNode(a, ctx)), ctx); }
      case "un": { const a = evalNode(node.a, ctx); return mapArr(a, (x) => { const n = toNum(x); return isErr(n) ? n : node.op === "-" ? -n : n; }); }
      case "pct": { const a = evalNode(node.a, ctx); return mapArr(a, (x) => { const n = toNum(x); return isErr(n) ? n : n / 100; }); }
      case "bin": { const l = evalNode(node.l, ctx); const r = evalNode(node.r, ctx); return broadcast(l, r, (a, b) => binScalar(node.op, a, b)); }
      case "call": return callFn(node, ctx);
      default: return ERR("#VALUE!");
    }
  }
  function resolveSref(node, ctx) {
    let t = node.table ? tables.get(node.table.toLowerCase()) : tableAt(ctx.sid, ctx.r ?? -1, ctx.c ?? -1);
    if (!t) return ERR("#REF!", node.table ? "No table named " + node.table : "Not inside a table");
    const { g, sh } = t; const hdr = []; for (let c = g.c1; c <= g.c2; c++) hdr.push(toStr(getValue(sh, g.r1, c)).trim().toLowerCase());
    const dataR1 = g.r1 + 1, dataR2 = g.r2 - (t.totals ? 1 : 0);
    let spec = node.spec.trim(); let rows = [dataR1, dataR2]; let cols = [g.c1, g.c2]; let thisRow = false;
    const parts = spec.startsWith("[") ? spec.split(/\]\s*,\s*\[|\]\s*:\s*\[/).map((x) => x.replace(/^\[|\]$/g, "")) : [spec];
    const colSpan = /\]\s*:\s*\[/.test(spec);
    const colsFound = [];
    for (let part of parts) {
      part = part.trim(); if (!part) continue;
      if (part.startsWith("@")) { thisRow = true; part = part.slice(1).replace(/^\[|\]$/g, "").trim(); if (!part) continue; }
      const sp = part.toLowerCase();
      if (sp === "#all") rows = [g.r1, g.r2]; else if (sp === "#data") rows = [dataR1, dataR2]; else if (sp === "#headers") rows = [g.r1, g.r1]; else if (sp === "#totals") { if (!t.totals) return ERR("#REF!", "Table has no total row"); rows = [g.r2, g.r2]; } else if (sp === "#this row") thisRow = true;
      else { const ci = hdr.indexOf(part.replace(/'(.)/g, "$1").toLowerCase()); if (ci < 0) return ERR("#REF!", "No column [" + part + "] in " + t.name); colsFound.push(g.c1 + ci); }
    }
    if (colsFound.length) cols = colSpan && colsFound.length === 2 ? [Math.min(...colsFound), Math.max(...colsFound)] : [colsFound[0], colsFound[colsFound.length - 1]];
    if (thisRow) { const r = ctx.r; if (r === undefined || r < dataR1 || r > g.r2) return ERR("#VALUE!", "@ needs a formula inside the table's rows"); rows = [r, r]; }
    if (rows[0] === rows[1] && cols[0] === cols[1]) return getValue(sh, rows[0], cols[0]);
    if (rows[1] < rows[0]) return [[null]];
    return rangeValues(sh, rows[0], cols[0], rows[1], cols[1]);
  }
  function applyFn(fv, args, ctx) {
    if (fv.fnref) { const f = FUNCS[fv.fnref]; if (f) { for (const v of args) if (isErr(v)) return v; return f(args, ctx); } return callFn({ type: "call", name: fv.fnref, args: args.map((v) => ({ type: "val", v })) }, ctx); }
    if (args.length > fv.params.length) return ERR("#VALUE!", "Too many arguments");
    const scope = new Map(fv.scope); fv.params.forEach((p, i) => scope.set(p, args[i] === undefined ? null : args[i]));
    return evalNode(fv.body, { ...ctx, scope });
  }
  const colsOf = (a) => { const A2 = as2D(a); return A2[0].map((_, j) => A2.map((r) => r[j])); };
  function aggregate(fv, list, ctx) { const v = applyFn(fv, [list.map((x) => [x])], ctx); return isArr(v) ? v[0][0] : v; }
  function groupBy(rowF, vals, fv, fh, totalDepth, sortOrder, filt, ctx) {
    const R = as2D(rowF), V = as2D(vals); if (R.length !== V.length) return ERR("#VALUE!", "row_fields and values must have the same number of rows");
    let start = 0; const auto = fh == null; const fhv = auto ? (V.length > 1 && V[0].some((x) => typeof x === "string") && V[1].some((x) => typeof x === "number") ? 3 : 0) : toNum(fh);
    if (fhv === 1 || fhv === 3) start = 1;
    const keep = filt ? as2D(filt).map((r) => toBool(r[0]) === true) : null;
    const groups = new Map();
    for (let i = start; i < R.length; i++) { if (keep && !keep[i]) continue; const key = R[i].map(toStr).join("\u0001"); if (!groups.has(key)) groups.set(key, { keys: R[i], rows: [] }); groups.get(key).rows.push(V[i]); }
    let out = [...groups.values()].map((g) => [...g.keys, ...V[0].map((_, j) => aggregate(fv, g.rows.map((r) => r[j]), ctx))]);
    const nk = R[0].length; const so = sortOrder == null ? 1 : toNum(sortOrder); const idx = Math.abs(so) - 1;
    if (idx >= 0) out.sort((a, b) => cmp(a[idx], b[idx]) * (so < 0 ? -1 : 1));
    const td = totalDepth == null ? 1 : toNum(totalDepth);
    if (td !== 0) { const all = []; for (const g of groups.values()) all.push(...g.rows); const tot = [..."x".repeat(nk)].map((_, i) => (i === 0 ? "Total" : "")).concat(V[0].map((_, j) => aggregate(fv, all.map((r) => r[j]), ctx))); out.push(tot); }
    if (fhv === 3 || fhv === 2) out.unshift([...R[0].map((h, i) => (fhv === 3 ? h : "Row Field " + (i + 1))), ...V[0].map((h, j) => (fhv === 3 ? h : "Value " + (j + 1)))]);
    return out.length ? out : ERR("#N/A");
  }
  function pivotBy(rowF, colF, vals, fv, ctx, fh) {
    const R = as2D(rowF), C = as2D(colF), V = as2D(vals); if (R.length !== V.length || C.length !== V.length) return ERR("#VALUE!", "Fields and values must have the same number of rows");
    const auto = fh == null; const fhv = auto ? (V.length > 1 && typeof V[0][0] === "string" && typeof V[1][0] === "number" ? 3 : 0) : toNum(fh); const start = fhv === 1 || fhv === 3 ? 1 : 0;
    const rk = [], ck = [], cells = new Map(); const rs = new Set(), cs = new Set();
    for (let i = start; i < V.length; i++) { const a = toStr(R[i][0]), b = toStr(C[i][0]); if (!rs.has(a)) { rs.add(a); rk.push(R[i][0]); } if (!cs.has(b)) { cs.add(b); ck.push(C[i][0]); } const k = a + "\u0001" + b; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(V[i][0]); }
    rk.sort(cmp); ck.sort(cmp);
    const out = [[fhv === 3 ? R[0][0] : "", ...ck, "Total"]];
    for (const a of rk) { const row = [a]; const all = []; for (const b of ck) { const l = cells.get(toStr(a) + "\u0001" + toStr(b)); row.push(l ? aggregate(fv, l, ctx) : null); if (l) all.push(...l); } row.push(aggregate(fv, all, ctx)); out.push(row); }
    const totRow = ["Total"]; const every = []; for (const b of ck) { const l = []; for (const a of rk) { const x = cells.get(toStr(a) + "\u0001" + toStr(b)); if (x) l.push(...x); } every.push(...l); totRow.push(aggregate(fv, l, ctx)); } totRow.push(aggregate(fv, every, ctx)); out.push(totRow);
    return out;
  }
  function engineFn(name, node, ctx) {
    const a = node.args; const ev = (i) => (a[i] === undefined || a[i].type === "empty" ? null : evalNode(a[i], ctx));
    switch (name) {
      case "ROW": case "COLUMN": { const x = a[0]; if (!x || x.type === "empty") return name === "ROW" ? (ctx.r ?? 0) + 1 : (ctx.c ?? 0) + 1; if (x.type === "ref") return name === "ROW" ? x.r + 1 : x.c + 1; if (x.type === "range") return name === "ROW" ? Array.from({ length: x.r2 - x.r1 + 1 }, (_, i) => [x.r1 + i + 1]) : [Array.from({ length: x.c2 - x.c1 + 1 }, (_, i) => x.c1 + i + 1)]; return ERR("#VALUE!"); }
      case "LET": {
        if (a.length < 3 || a.length % 2 === 0) return ERR("#VALUE!", "LET needs name, value pairs and a final calculation");
        const scope = new Map(ctx.scope || []); const c2 = { ...ctx, scope };
        for (let i = 0; i + 1 < a.length; i += 2) { if (a[i].type !== "name") return ERR("#VALUE!", "LET names must be plain names"); scope.set(a[i].name.toLowerCase(), evalNode(a[i + 1], c2)); }
        return evalNode(a[a.length - 1], c2);
      }
      case "LAMBDA": {
        if (!a.length) return ERR("#VALUE!", "LAMBDA needs a calculation");
        const params = a.slice(0, -1).map((x) => (x.type === "name" ? x.name.toLowerCase() : null)); if (params.includes(null)) return ERR("#VALUE!", "LAMBDA parameters must be names");
        return { lambda: true, params, body: a[a.length - 1], scope: new Map(ctx.scope || []) };
      }
      case "MAP": { const fv = ev(a.length - 1); if (!isLambda(fv)) return ERR("#VALUE!", "MAP needs a LAMBDA"); const arrs = a.slice(0, -1).map((_, i) => as2D(ev(i))); return arrs[0].map((row, i) => row.map((_, j) => { const v = applyFn(fv, arrs.map((x) => (x[i] ? x[i][j] : null)), ctx); return isArr(v) ? v[0][0] : v; })); }
      case "REDUCE": { const fv = ev(2); if (!isLambda(fv)) return ERR("#VALUE!", "REDUCE needs a LAMBDA"); let acc = ev(0); for (const v of as2D(ev(1)).flat()) acc = applyFn(fv, [acc, v], ctx); return acc; }
      case "SCAN": { const fv = ev(2); if (!isLambda(fv)) return ERR("#VALUE!", "SCAN needs a LAMBDA"); let acc = ev(0); return as2D(ev(1)).map((row) => row.map((v) => { acc = applyFn(fv, [acc, v], ctx); return isArr(acc) ? acc[0][0] : acc; })); }
      case "BYROW": { const fv = ev(1); if (!isLambda(fv)) return ERR("#VALUE!", "BYROW needs a LAMBDA"); return as2D(ev(0)).map((row) => { const v = applyFn(fv, [[row]], ctx); return [isArr(v) ? v[0][0] : v]; }); }
      case "BYCOL": { const fv = ev(1); if (!isLambda(fv)) return ERR("#VALUE!", "BYCOL needs a LAMBDA"); return [colsOf(ev(0)).map((col) => { const v = applyFn(fv, [col.map((x) => [x])], ctx); return isArr(v) ? v[0][0] : v; })]; }
      case "MAKEARRAY": { const r = toNum(ev(0)), c = toNum(ev(1)), fv = ev(2); if (isErr(r)) return r; if (isErr(c)) return c; if (!isLambda(fv)) return ERR("#VALUE!", "MAKEARRAY needs a LAMBDA"); if (r * c > 100000 || r < 1 || c < 1) return ERR("#VALUE!"); return Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => { const v = applyFn(fv, [i + 1, j + 1], ctx); return isArr(v) ? v[0][0] : v; })); }
      case "GROUPBY": { const fv = ev(2); if (!isLambda(fv)) return ERR("#VALUE!", "GROUPBY needs a function such as SUM"); return groupBy(ev(0), ev(1), fv, ev(3), ev(4), ev(5), ev(6), ctx); }
      case "PIVOTBY": { const fv = ev(3); if (!isLambda(fv)) return ERR("#VALUE!", "PIVOTBY needs a function such as SUM"); return pivotBy(ev(0), ev(1), ev(2), fv, ctx, ev(4)); }
      case "DATATABLE": {
        if (DT_DEPTH > 0) return ERR("#CIRCULAR!", "Data tables can't nest");
        const target = a[0]; const in1 = a[1]; if (!target || target.type !== "ref" || !in1 || in1.type !== "ref") return ERR("#VALUE!", "DATATABLE(result_cell, input_cell, values, [input_cell2, values2])");
        const tSh = sheetFor(target.sheet, ctx.sid), i1Sh = sheetFor(in1.sheet, ctx.sid); if (!tSh || !i1Sh) return ERR("#REF!");
        const vals1 = as2D(ev(2)).flat().filter((x) => x !== null && x !== ""); const in2 = a[3]; const vals2 = in2 ? as2D(ev(4)).flat().filter((x) => x !== null && x !== "") : null;
        if (vals1.length * (vals2 ? vals2.length : 1) > 2500) return ERR("#VALUE!", "Data table too large (max 2,500 results)");
        const k1 = keyOf(i1Sh.id, in1.r, in1.c); const i2Sh = in2 ? sheetFor(in2.sheet, ctx.sid) : null; const k2 = in2 ? keyOf(i2Sh.id, in2.r, in2.c) : null;
        const run = (x, y) => { const ov = new Map(overrides || []); ov.set(k1, String(x)); if (k2) ov.set(k2, String(y)); DT_DEPTH++; try { const v = createEngine(wb, ov).sheetValue(tSh.id, target.r, target.c); return isArr(v) ? v[0][0] : v; } finally { DT_DEPTH--; } };
        if (!vals2) return vals1.map((x) => [x, run(x)]);
        return [["", ...vals2], ...vals1.map((x) => [x, ...vals2.map((y) => run(x, y))])];
      }
      case "PY": {
        const code = toStr(ev(0)); const refs = [...code.matchAll(/xl\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
        const inputs = {}; for (const ref of refs) { const ast = parseCached(ref); const v = ast.type === "perr" ? ast.err : evalNode(ast, ctx); if (isErr(v)) return v; inputs[ref] = as2D(v).map((row) => row.map((x) => (isSpark(x) ? null : x))); }
        const key = code + "\u0001" + JSON.stringify(inputs); const st = PYBRIDGE.get(key);
        if (!st) { PYBRIDGE.request(key, code, inputs); return ERR("#BUSY!", "Python is running"); }
        if (st.state === "running") return ERR("#BUSY!", "Python is running");
        if (st.state === "error") return ERR("#PYTHON!", st.msg);
        return st.value;
      }
      default: return ERR("#NAME?");
    }
  }
  function callFn(node, ctx) {
    const name = node.name;
    if (ENGINE_FNS.has(name)) return engineFn(name, node, ctx);
    if (!FUNCS[name] && !LAZY.has(name)) {
      const lname = name.toLowerCase();
      let fv = ctx.scope && ctx.scope.get(lname);
      if (!fv) { const key = Object.keys(names).find((n) => n.toLowerCase() === lname); if (key && names[key].formula) fv = resolveName(key, ctx); }
      if (isLambda(fv)) return applyFn(fv, node.args.map((x) => (x.type === "empty" ? null : evalNode(x, ctx))), ctx);
      if (isErr(fv)) return fv;
    }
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
    case "sref": out.push({ sref: ast }); break;
    case "invoke": collectRefs(ast.fn, out); ast.args.forEach((a) => collectRefs(a, out)); break;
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
    if (ref.sref) {
      let hit = null; for (const sh of wb.sheets) for (const t of sh.tables || []) { if (ref.sref.table ? t.name.toLowerCase() === ref.sref.table.toLowerCase() : sh.id === sid) { const g = parseRangeA1(t.range); if (g) hit = { sid: sh.id, ...g, viaName: t.name }; } }
      if (hit) out.push(hit);
    } else if (ref.name) {
      const key = Object.keys(wb.names || {}).find((n) => n.toLowerCase() === ref.name.toLowerCase());
      if (key && wb.names[key].ref) { const d = wb.names[key]; const g = parseRangeA1(d.ref); if (g) out.push({ sid: d.sheet, ...g, viaName: key }); }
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
/* Custom number formats: "pos;neg;zero;text" with [Red]/[Green]/[Blue] colours */
function formatCustom(v, code) {
  if (v === null || v === undefined) return { t: "" };
  if (isErr(v)) return { t: v.err }; if (typeof v === "boolean") return { t: v ? "TRUE" : "FALSE" };
  const secs = []; let cur = ""; let q = false; for (const ch of String(code)) { if (ch === '"') q = !q; if (ch === ";" && !q) { secs.push(cur); cur = ""; } else cur += ch; } secs.push(cur);
  let sec; let num = v;
  if (typeof v !== "number") { const tsec = secs[3]; if (!tsec) return { t: String(v) }; sec = tsec; const cm = /\[(Red|Green|Blue|Black|Magenta|Cyan|Yellow|White)\]/i.exec(sec); return { t: sec.replace(/\[[^\]]*\]/g, "").replace(/"/g, "").replace("@", String(v)), color: cm ? cm[1].toLowerCase() : null }; }
  if (v < 0 && secs[1] !== undefined) { sec = secs[1]; num = Math.abs(v); } else if (v === 0 && secs[2] !== undefined) sec = secs[2]; else sec = secs[0];
  const cm = /\[(Red|Green|Blue|Black|Magenta|Cyan|Yellow|White)\]/i.exec(sec); const body = sec.replace(/\[[^\]]*\]/g, "");
  let t; if (!/[0#?dmyhs]/i.test(body.replace(/"[^"]*"/g, ""))) t = body.replace(/"/g, ""); else { t = textFormat(num, body); if (isErr(t)) t = String(v); }
  return { t: String(t), color: cm ? cm[1].toLowerCase() : null };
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
/* =====================================================================
 * Section 6c: team workspace — workbook diff/undo deltas and the shared
 * database sync engine (claude.ai `db` capability).
 *
 * Store layout (all JSON documents, at most 256 KiB each):
 *   hm/meta                     {title, names, order, ts, by}
 *   sheets/<sid>                sheet settings (no cells / notes / pages)
 *   cells/<sid>~<k>             {sid, k, cells: {A1: [raw, style|0] | null}}  rows k*100 … k*100+99
 *   notes/<sid>                 {notes: {A1: {t, ts, by} | null}}
 *   pages/<sid>                 {pages: {key: {body, ts, by} | null}}
 *   snaps/<id>                  {name, ts, by, names, sheets:[settings]}
 *   snapcells/<id>~<sid>~<k>    {snap, sid, k, cells}
 *   logs/<userId>~<yyyymmdd>    {by, day, entries:[…]}   one writer per document
 * Cell edits are merged per cell with update(); arrays and null replace
 * whole fields, so two people editing different cells of a block both win.
 * ===================================================================== */
const CHUNK = 100;
const CFG_KEYS = ["name", "colW", "rowH", "rows", "cols", "freezeRow", "freezeCol", "freezeRows", "freezeCols", "cf", "validation", "sliders", "charts", "views", "automations", "tables", "merges", "hiddenRows", "hiddenCols", "groups", "query"];
const LOCAL_KEYS = ["activeView", "filter", "slice"];
const chunkOf = (addr) => { const p = parseA1(addr); return p ? Math.floor(p.r / CHUNK) : 0; };
const encCell = (cell) => (cell ? [cell.v === undefined ? "" : cell.v, cell.s && Object.keys(cell.s).length ? cell.s : 0] : null);
const decCell = (a) => (Array.isArray(a) ? (a[1] ? { v: a[0], s: a[1] } : { v: a[0] }) : null);
const cfgOf = (s) => { const o = {}; for (const k of CFG_KEYS) if (s[k] !== undefined) o[k] = s[k]; return o; };
const inRanges = (ranges, addr) => { if (!ranges || !ranges.length) return null; const p = parseA1(addr); if (!p) return null; for (const pr of ranges) { const g = parseRangeA1(pr.range); if (g && p.r >= g.r1 && p.r <= g.r2 && p.c >= g.c1 && p.c <= g.c2) return pr; } return null; };
const stripNullsDeep = (m) => { const o = {}; for (const [k, v] of Object.entries(m || {})) { if (v === null || v === undefined) continue; o[k] = v && typeof v === "object" && !Array.isArray(v) ? stripNullsDeep(v) : v; } return o; };
const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0"); };

/* ---------- deltas: what a change touched (drives selective undo + sync) ---------- */
function diffMapKeys(a, b, into) {
  a = a || {}; b = b || {}; if (a === b) return;
  for (const k in b) if (a[k] !== b[k]) into.add(k);
  for (const k in a) if (!(k in b)) into.add(k);
}
function diffWb(a, b) {
  const d = { meta: a.title !== b.title || a.names !== b.names || a.scenarios !== b.scenarios || a.macros !== b.macros, order: a.sheets.map((s) => s.id).join("|") !== b.sheets.map((s) => s.id).join("|"), sheets: new Map(), snaps: a.snapshots !== b.snapshots, empty: true };
  const am = new Map(a.sheets.map((s) => [s.id, s])); const bm = new Map(b.sheets.map((s) => [s.id, s]));
  for (const id of new Set([...am.keys(), ...bm.keys()])) {
    const x = am.get(id), y = bm.get(id); if (x === y) continue;
    const e = { added: !x, removed: !y, cfg: new Set(), local: new Set(), addrs: new Set(), notes: new Set(), pages: new Set(), comments: new Set(), protect: false };
    if (x && y) {
      for (const k of CFG_KEYS) if (x[k] !== y[k]) e.cfg.add(k);
      for (const k of LOCAL_KEYS) if (x[k] !== y[k]) e.local.add(k);
      diffMapKeys(x.cells, y.cells, e.addrs); diffMapKeys(x.notes, y.notes, e.notes); diffMapKeys(x.pages, y.pages, e.pages); diffMapKeys(x.comments, y.comments, e.comments); e.protect = x.protect !== y.protect;
      if (!e.cfg.size && !e.local.size && !e.addrs.size && !e.notes.size && !e.pages.size && !e.comments.size && !e.protect) continue;
    }
    d.sheets.set(id, e);
  }
  d.empty = !d.meta && !d.order && !d.snaps && d.sheets.size === 0;
  d.onlyLocal = !d.meta && !d.order && !d.snaps && [...d.sheets.values()].every((e) => !e.added && !e.removed && !e.cfg.size && !e.addrs.size && !e.notes.size && !e.pages.size && !e.comments.size && !e.protect);
  return d;
}
/* Copy everything a delta touched from `src` into `cur` (undo: src = state before; redo: state after) */
function applyDelta(cur, src, d) {
  const out = { ...cur };
  if (d.meta) { out.title = src.title; out.names = src.names; out.scenarios = src.scenarios; out.macros = src.macros; }
  if (d.snaps) out.snapshots = src.snapshots;
  const srcMap = new Map(src.sheets.map((s) => [s.id, s])); const sheets = [...cur.sheets];
  for (const [id, e] of d.sheets) {
    const s = srcMap.get(id); const i = sheets.findIndex((x) => x.id === id);
    if (!s) { if (i >= 0) sheets.splice(i, 1); continue; }
    if (i < 0) { const at = src.sheets.findIndex((x) => x.id === id); sheets.splice(Math.min(Math.max(0, at), sheets.length), 0, s); continue; }
    if (e.added || e.removed) { sheets[i] = s; continue; }
    const c = { ...sheets[i] };
    e.cfg.forEach((k) => { c[k] = s[k]; }); e.local.forEach((k) => { c[k] = s[k]; });
    const copyKeys = (field, keys) => { if (!keys.size) return; const m = { ...(c[field] || {}) }; const from = s[field] || {}; keys.forEach((k) => { if (from[k] !== undefined) m[k] = from[k]; else delete m[k]; }); c[field] = m; };
    copyKeys("cells", e.addrs); copyKeys("notes", e.notes); copyKeys("pages", e.pages); copyKeys("comments", e.comments); if (e.protect) c.protect = s.protect;
    sheets[i] = c;
  }
  if (d.order) { const pos = new Map(src.sheets.map((s, i) => [s.id, i])); sheets.sort((x, y) => (pos.get(x.id) ?? 1e9) - (pos.get(y.id) ?? 1e9)); }
  out.sheets = sheets;
  return out;
}
function deepMerge(a, b) {
  const out = { ...(a || {}) };
  for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k]) ? deepMerge(out[k], v) : v;
  return out;
}
const stripNulls = (m) => { const o = {}; for (const [k, v] of Object.entries(m || {})) if (v !== null && v !== undefined) o[k] = v; return o; };

/* ---------- sync engine ---------- */
class Collab {
  constructor(db, me, hooks) {
    this.db = db; this.me = me || { id: null }; this.hooks = hooks;
    this.c = { meta: null, sheets: new Map(), cells: new Map(), notes: new Map(), pages: new Map(), snaps: new Map(), logs: new Map(), protect: new Map(), pcells: new Map(), comments: new Map() };
    this.loaded = new Set(); this.unsubs = []; this.known = new Set();
    this.queue = new Map(); this.inflight = new Set(); this.recent = new Map(); this.dirty = new Map(); this.timer = null;
    this.snapCache = new Map(); this.myLog = []; this.myLogDoc = null; this.cellsMemo = new Map(); this.stopped = false;
  }
  start() {
    const sub = (name, ref, apply) => {
      const u = ref.onSnapshot((snap) => { apply(snap); this.loaded.add(name); if (!snap.metadata || !snap.metadata.fromCache) this.hooks.onFresh && this.hooks.onFresh(name); this.changed(); }, (e) => this.hooks.onError && this.hooks.onError(e, name));
      this.unsubs.push(u);
    };
    const coll = (name, field) => sub(name, this.db.collection(name), (snap) => { const m = new Map(); for (const d of snap.docs) { m.set(d.id, d.data()); this.known.add(name + "/" + d.id); } for (const k of this.c[field].keys()) if (!m.has(k)) this.known.delete(name + "/" + k); this.c[field] = m; });
    sub("hm", this.db.doc("hm/meta"), (snap) => { this.c.meta = snap.exists ? snap.data() : null; if (snap.exists) this.known.add("hm/meta"); });
    coll("sheets", "sheets"); coll("cells", "cells"); coll("notes", "notes"); coll("pages", "pages"); coll("snaps", "snaps"); coll("protect", "protect"); coll("pcells", "pcells"); coll("comments", "comments");
    const since = dayKey(Date.now() - 14 * 86400000);
    sub("logs", this.db.collection("logs").where("day", ">=", since), (snap) => { const m = new Map(); for (const d of snap.docs) m.set(d.id, d.data()); this.c.logs = m; });
  }
  stop() { this.stopped = true; this.unsubs.forEach((u) => { try { u(); } catch (e) { /* ignore */ } }); this.unsubs = []; }
  ready() { return ["hm", "sheets", "cells", "notes", "pages", "snaps", "logs", "protect", "pcells", "comments"].every((n) => this.loaded.has(n)); }
  isEmpty() { return !this.c.meta; }
  changed() { if (this.ready() && this.hooks.onRemote) { clearTimeout(this.rt); this.rt = setTimeout(() => this.hooks.onRemote(), 30); } }
  busy(path) { if (this.queue.has(path) || this.inflight.has(path)) return true; const t = this.recent.get(path); return t !== undefined && Date.now() - t < 2500; }
  pendingCount() { return this.queue.size + this.inflight.size; }

  /* rebuild the workbook from the store, keeping local values that are still being written */
  build(cur) {
    const curMap = new Map(cur.sheets.map((s) => [s.id, s]));
    const meta = this.busy("hm/meta") || !this.c.meta ? { title: cur.title, names: cur.names, scenarios: cur.scenarios, macros: cur.macros, order: cur.sheets.map((s) => s.id) } : this.c.meta;
    const order = [...(meta.order || [])];
    for (const s of cur.sheets) if (!order.includes(s.id) && this.busy("sheets/" + s.id)) order.push(s.id);
    const sheets = [];
    for (const sid of order) {
      const cs = curMap.get(sid); const cfgPath = "sheets/" + sid;
      let cfg;
      if (this.busy(cfgPath)) { if (!cs) continue; cfg = cfgOf(cs); } else { cfg = this.c.sheets.get(sid); if (!cfg) { if (cs) { sheets.push(cs); continue; } continue; } }
      // cells from chunk docs (memoised on the chunk snapshot objects)
      const chunks = []; for (const [id, data] of this.c.cells) if (data && data.sid === sid) chunks.push(data);
      const memo = this.cellsMemo.get(sid); let cells;
      if (memo && memo.chunks.length === chunks.length && memo.chunks.every((c, i) => c === chunks[i])) cells = memo.cells;
      else { cells = {}; for (const ch of chunks) for (const [a, v] of Object.entries(ch.cells || {})) { const c = decCell(v); if (c && !(c.v === "" && !c.s)) cells[a] = c; } this.cellsMemo.set(sid, { chunks, cells }); }
      const protect = this.busy("protect/" + sid) && cs ? cs.protect || [] : ((this.c.protect.get(sid) || {}).ranges || []);
      if (protect.length) { cells = { ...cells }; for (const a of Object.keys(cells)) if (inRanges(protect, a)) delete cells[a]; for (const [id, data] of this.c.pcells) { if (!data || data.sid !== sid) continue; for (const [a, v] of Object.entries(data.cells || {})) { if (!inRanges(protect, a)) continue; const c = decCell(v); if (c && !(c.v === "" && !c.s)) cells[a] = c; } } }
      const dirty = this.dirty.get(sid);
      if (dirty && dirty.size && cs) { cells = { ...cells }; const now = Date.now(); for (const [a, exp] of dirty) { if (exp < now) { dirty.delete(a); continue; } if (cs.cells[a]) cells[a] = cs.cells[a]; else delete cells[a]; } }
      const mapDoc = (coll, field) => { const path = coll + "/" + sid; if (this.busy(path) && cs) return cs[field] || {}; const doc = this.c[coll].get(sid); return doc ? stripNulls(doc[field]) : cs && !this.c[coll].size && !this.loaded.has(coll) ? cs[field] || {} : {}; };
      const comments = this.busy("comments/" + sid) && cs ? cs.comments || {} : stripNullsDeep((this.c.comments.get(sid) || {}).threads);
      sheets.push({ ...cfg, id: sid, cells, protect, comments, notes: mapDoc("notes", "notes"), pages: mapDoc("pages", "pages"), activeView: cs ? cs.activeView : (LS.get("hmsheets.views", {}) || {})[sid] || "grid", filter: cs ? cs.filter || null : null, slice: cs ? cs.slice || null : null, tables: cfg.tables || [], merges: cfg.merges || [], hiddenRows: cfg.hiddenRows || [], hiddenCols: cfg.hiddenCols || [], groups: cfg.groups || [],
        colW: cfg.colW || {}, rowH: cfg.rowH || {}, rows: Math.max(cfg.rows || 0, 1000), cols: cfg.cols || 26, cf: cfg.cf || [], validation: cfg.validation || {}, sliders: cfg.sliders || {}, charts: cfg.charts || [], views: cfg.views || [], automations: cfg.automations || [] });
    }
    if (!sheets.length) return null;
    // checkpoints: metadata from the store, cell contents loaded on demand
    const curSnaps = new Map((cur.snapshots || []).map((s) => [s.id, s]));
    const snaps = [];
    for (const [id, m] of this.c.snaps) snaps.push({ id, name: m.name, ts: m.ts, by: m.by || null, names: m.names || {}, sheets: this.snapCache.get(id) || (curSnaps.get(id) && curSnaps.get(id).sheets) || null, meta: m.sheets || [] });
    for (const s of cur.snapshots || []) if (!this.c.snaps.has(s.id) && this.busy("snaps/" + s.id)) snaps.push(s);
    snaps.sort((a, b) => a.ts - b.ts);
    // edit log: everyone's documents plus my entries not yet confirmed
    const log = []; const seen = new Set();
    for (const d of this.c.logs.values()) for (const e of d.entries || []) { const k = e.ts + "|" + e.sid + "|" + e.addr + "|" + e.a + "|" + (e.by || ""); if (!seen.has(k)) { seen.add(k); log.push(e); } }
    for (const e of this.myLog) { const k = e.ts + "|" + e.sid + "|" + e.addr + "|" + e.a + "|" + (e.by || ""); if (!seen.has(k)) { seen.add(k); log.push(e); } }
    log.sort((a, b) => a.ts - b.ts);
    return { ...cur, title: meta.title || cur.title, names: meta.names || {}, scenarios: meta.scenarios || [], macros: meta.macros || [], sheets, snapshots: snaps.slice(-20), log: log.slice(-500) };
  }

  /* ---- writes ---- */
  enqueue(path, op) {
    const prev = this.queue.get(path);
    if (prev && op.kind === "update") {
      if (prev.kind === "set") op = { kind: "set", body: deepMerge(prev.body, op.body), field: op.field };
      else if (prev.kind === "update") op = { kind: "update", body: deepMerge(prev.body, op.body), field: op.field, full: op.full };
    }
    if (op.kind === "set" && op.field) op = { ...op, body: { ...op.body, [op.field]: stripNulls(op.body[op.field]) } };
    this.queue.set(path, op); this.kick();
  }
  kick(delay) { if (this.timer) return; this.timer = setTimeout(() => { this.timer = null; this.flush(); }, delay ?? 220); }
  flush() {
    if (this.stopped) return;
    for (const [path, op] of [...this.queue]) {
      if (this.inflight.size >= 6) break; if (this.inflight.has(path)) continue;
      this.queue.delete(path); this.inflight.add(path);
      let body = op.body; let kind = op.kind;
      if (kind === "update" && !this.known.has(path)) { kind = "set"; body = op.full ? op.full() : body; if (op.field) body = { ...body, [op.field]: stripNulls(body[op.field]) }; }
      const ref = this.db.doc(path);
      const p = kind === "delete" ? ref.delete() : kind === "set" ? ref.set(body) : ref.update(body);
      this.hooks.onSync && this.hooks.onSync(this.pendingCount());
      p.then(() => { if (kind === "delete") this.known.delete(path); else this.known.add(path); this.done(path); })
        .catch((e) => {
          this.inflight.delete(path);
          const code = e && e.code;
          if (code === "resource_exhausted" || code === "unavailable") { if (!this.queue.has(path)) this.queue.set(path, op); this.kick(1500 + Math.random() * 1500); }
          else if (code === "invalid_argument" && kind === "update" && op.full) { this.known.delete(path); if (!this.queue.has(path)) this.queue.set(path, op); this.kick(300); }
          else { this.recent.set(path, Date.now()); this.hooks.onWriteError && this.hooks.onWriteError(e, path); }
          this.hooks.onSync && this.hooks.onSync(this.pendingCount());
        });
    }
    if (this.queue.size) this.kick(120);
  }
  done(path) {
    this.inflight.delete(path); const now = Date.now(); this.recent.set(path, now);
    for (const m of this.dirty.values()) for (const [a, exp] of m) if (exp === Infinity) m.set(a, now + 3000);
    this.hooks.onSync && this.hooks.onSync(this.pendingCount());
    setTimeout(() => this.changed(), 2600);
    if (this.queue.size) this.kick(60);
  }
  markDirty(sid, addrs) { let m = this.dirty.get(sid); if (!m) { m = new Map(); this.dirty.set(sid, m); } for (const a of addrs) m.set(a, Infinity); }

  writeSheetAll(s) {
    this.enqueue("sheets/" + s.id, { kind: "set", body: cfgOf(s) });
    this.enqueue("protect/" + s.id, { kind: "set", body: { ranges: s.protect || [] } });
    this.enqueue("comments/" + s.id, { kind: "set", body: { threads: s.comments || {} }, field: "threads" });
    this.writeProtected(s);
    const byChunk = new Map(); for (const [a, cell] of Object.entries(s.cells || {})) { if (inRanges(s.protect, a)) continue; const k = chunkOf(a); if (!byChunk.has(k)) byChunk.set(k, {}); byChunk.get(k)[a] = encCell(cell); }
    for (const [path] of [...this.c.cells].map(([id]) => ["cells/" + id])) { const id = path.slice(6); const data = this.c.cells.get(id); if (data && data.sid === s.id && !byChunk.has(data.k)) this.enqueue(path, { kind: "delete" }); }
    for (const [k, cells] of byChunk) this.enqueue(`cells/${s.id}~${k}`, { kind: "set", body: { sid: s.id, k, cells } });
    this.enqueue("notes/" + s.id, { kind: "set", body: { notes: s.notes || {} }, field: "notes" });
    this.enqueue("pages/" + s.id, { kind: "set", body: { pages: s.pages || {} }, field: "pages" });
    this.markDirty(s.id, Object.keys(s.cells || {}));
  }
  writeProtected(s) {
    const byChunk = new Map(); for (const [a, cell] of Object.entries(s.cells || {})) { if (!inRanges(s.protect, a)) continue; const k = chunkOf(a); if (!byChunk.has(k)) byChunk.set(k, {}); byChunk.get(k)[a] = encCell(cell); }
    for (const [id, data] of this.c.pcells) if (data && data.sid === s.id && !byChunk.has(data.k)) this.enqueue("pcells/" + id, { kind: "delete" });
    for (const [k, cells] of byChunk) this.enqueue(`pcells/${s.id}~${k}`, { kind: "set", body: { sid: s.id, k, cells } });
  }
  push(prev, next, d) {
    if (d.meta || d.order) this.enqueue("hm/meta", { kind: "set", body: { title: next.title, names: next.names || {}, scenarios: next.scenarios || [], macros: next.macros || [], order: next.sheets.map((s) => s.id), ts: Date.now(), by: this.me.id || null } });
    const nm = new Map(next.sheets.map((s) => [s.id, s]));
    for (const [sid, e] of d.sheets) {
      const y = nm.get(sid);
      if (e.local.size && y) { const v = LS.get("hmsheets.views", {}) || {}; v[sid] = y.activeView || "grid"; LS.set("hmsheets.views", v); }
      if (e.removed) {
        this.enqueue("sheets/" + sid, { kind: "delete" }); this.enqueue("notes/" + sid, { kind: "delete" }); this.enqueue("pages/" + sid, { kind: "delete" });
        for (const [id, data] of this.c.cells) if (data && data.sid === sid) this.enqueue("cells/" + id, { kind: "delete" });
        continue;
      }
      if (e.added) { this.writeSheetAll(y); continue; }
      if (e.cfg.size) this.enqueue("sheets/" + sid, { kind: "set", body: cfgOf(y) });
      if (e.protect) {
        // protection changed: rewrite the locked cells and the normal blocks those ranges touch
        this.enqueue("protect/" + sid, { kind: "set", body: { ranges: y.protect || [] } }); this.writeProtected(y);
        const x = (prev.sheets.find((q) => q.id === sid) || {}); const touched = new Set(); for (const pr of [...(x.protect || []), ...(y.protect || [])]) { const g = parseRangeA1(pr.range); if (g) for (let k = Math.floor(g.r1 / CHUNK); k <= Math.floor(g.r2 / CHUNK); k++) touched.add(k); }
        for (const k of touched) { const cells = {}; const r0 = k * CHUNK, r1 = r0 + CHUNK - 1; for (const [a, cell] of Object.entries(y.cells)) { const p = parseA1(a); if (p && p.r >= r0 && p.r <= r1 && !inRanges(y.protect, a)) cells[a] = encCell(cell); } this.enqueue(`cells/${sid}~${k}`, { kind: "set", body: { sid, k, cells } }); }
      }
      if (e.comments.size) { const m = {}; for (const t of e.comments) m[t] = (y.comments || {})[t] ?? null; this.enqueue("comments/" + sid, { kind: "update", body: { threads: m }, field: "threads", full: () => ({ threads: { ...(y.comments || {}) } }) }); }
      if (e.addrs.size) {
        const locked = [...e.addrs].filter((a) => inRanges(y.protect, a));
        if (locked.length) { const groupsP = new Map(); for (const a of locked) { const k = chunkOf(a); if (!groupsP.has(k)) groupsP.set(k, []); groupsP.get(k).push(a); } for (const [k, addrs] of groupsP) { const cells = {}; for (const a of addrs) cells[a] = encCell(y.cells[a]); const fullP = () => { const out = {}; const r0 = k * CHUNK, r1 = r0 + CHUNK - 1; const ys = nm.get(sid); for (const [a, cell] of Object.entries(ys ? ys.cells : {})) { const p = parseA1(a); if (p && p.r >= r0 && p.r <= r1 && inRanges(ys.protect, a)) out[a] = encCell(cell); } return { sid, k, cells: out }; }; this.enqueue(`pcells/${sid}~${k}`, { kind: "update", body: { sid, k, cells }, field: "cells", full: fullP }); } this.markDirty(sid, locked); }
      }
      if (e.addrs.size) {
        const groups = new Map(); for (const a of e.addrs) { if (inRanges(y.protect, a)) continue; const k = chunkOf(a); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
        for (const [k, addrs] of groups) {
          const path = `cells/${sid}~${k}`;
          const fullChunk = () => { const cells = {}; const r0 = k * CHUNK, r1 = r0 + CHUNK - 1; const ys = nm.get(sid); for (const [a, cell] of Object.entries(ys ? ys.cells : {})) { const p = parseA1(a); if (p && p.r >= r0 && p.r <= r1) cells[a] = encCell(cell); } return { sid, k, cells }; };
          if (addrs.length > 250) { const body = fullChunk(); this.enqueue(path, { kind: "set", body }); this.markDirty(sid, [...addrs, ...Object.keys(body.cells)]); }
          else { const cells = {}; for (const a of addrs) cells[a] = encCell(y.cells[a]); this.enqueue(path, { kind: "update", body: { sid, k, cells }, field: "cells", full: fullChunk }); this.markDirty(sid, addrs); }
        }
      }
      const mapField = (coll, field, keys) => { if (!keys.size) return; const m = {}; for (const k of keys) m[k] = (y[field] || {})[k] ?? null; this.enqueue(coll + "/" + sid, { kind: "update", body: { [field]: m }, field, full: () => ({ [field]: { ...(y[field] || {}) } }) }); };
      mapField("notes", "notes", e.notes); mapField("pages", "pages", e.pages);
    }
    if (d.snaps) {
      const before = new Map((prev.snapshots || []).map((s) => [s.id, s])); const after = new Map((next.snapshots || []).map((s) => [s.id, s]));
      for (const [id, s] of after) if (!before.has(id) && s.sheets && !this.c.snaps.has(id)) this.writeSnapshot(s);
      for (const [id] of before) if (!after.has(id)) { this.enqueue("snaps/" + id, { kind: "delete" }); this.deleteSnapCells(id); }
    }
  }
  writeSnapshot(s) {
    this.snapCache.set(s.id, s.sheets);
    this.enqueue("snaps/" + s.id, { kind: "set", body: { name: s.name, ts: s.ts, by: this.me.id || null, names: s.names || {}, sheets: s.sheets.map((x) => ({ id: x.id, ...cfgOf(x), notes: x.notes || {} })) } });
    for (const sh of s.sheets) { const byChunk = new Map(); for (const [a, cell] of Object.entries(sh.cells || {})) { const k = chunkOf(a); if (!byChunk.has(k)) byChunk.set(k, {}); byChunk.get(k)[a] = encCell(cell); } for (const [k, cells] of byChunk) this.enqueue(`snapcells/${s.id}~${sh.id}~${k}`, { kind: "set", body: { snap: s.id, sid: sh.id, k, cells } }); }
  }
  async deleteSnapCells(id) { try { const q = await this.db.collection("snapcells").where("snap", "==", id).get(); for (const d of q.docs) this.enqueue("snapcells/" + d.id, { kind: "delete" }); } catch (e) { /* leave orphans; they do not affect the workbook */ } }
  async loadSnapshot(id) {
    if (this.snapCache.has(id)) return this.snapCache.get(id);
    const m = this.c.snaps.get(id); if (!m) return null;
    const q = await this.db.collection("snapcells").where("snap", "==", id).get();
    const sheets = (m.sheets || []).map((x) => { const cells = {}; for (const d of q.docs) { const data = d.data(); if (data.sid !== x.id) continue; for (const [a, v] of Object.entries(data.cells || {})) { const c = decCell(v); if (c) cells[a] = c; } } return { ...x, cells, pages: {}, views: x.views || [], automations: x.automations || [] }; });
    this.snapCache.set(id, sheets); this.changed(); return sheets;
  }
  appendLog(entries) {
    if (!this.me.id || !entries.length) return;
    const stamped = entries.map((e) => ({ ...e, by: this.me.id }));
    this.myLog.push(...stamped); if (this.myLog.length > 300) this.myLog = this.myLog.slice(-300);
    const day = dayKey(Date.now()); const id = this.me.id + "~" + day;
    const existing = this.c.logs.get(id); const base = this.myLogDoc && this.myLogDoc.day === day ? this.myLogDoc.entries : existing ? [...(existing.entries || [])] : [];
    const all = [...base, ...stamped].slice(-400); this.myLogDoc = { day, entries: all };
    this.enqueue("logs/" + id, { kind: "set", body: { by: this.me.id, day, entries: all } });
  }
  uploadAll(wb) {
    this.enqueue("hm/meta", { kind: "set", body: { title: wb.title, names: wb.names || {}, scenarios: wb.scenarios || [], macros: wb.macros || [], order: wb.sheets.map((s) => s.id), ts: Date.now(), by: this.me.id || null } });
    for (const s of wb.sheets) this.writeSheetAll(s);
  }
}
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
