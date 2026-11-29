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
