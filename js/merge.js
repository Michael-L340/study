/* 由 _工作区/同步规则/merge.mjs 生成，不要在这里改：改原文件，跑测试，再运行 脚本/build_merge.sh */
const Merge = (() => {
// 学习记录的合并规则。不依赖浏览器、不读时钟、不产生随机数，只接受参数、返回新对象。
// 性质：merge(a,b)与先后次序无关、与分组无关、重复做结果不变（见merge.test.mjs）。

// ---------- 基础 ----------
// 键按字母排序的JSON。判断「和云端一样吗」必须用它，否则键的顺序不同会让两台设备轮流空写。
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object')
    return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort()
      .map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}
const bigger = (a, b) => (a === undefined ? b : b === undefined ? a : canon(a) >= canon(b) ? a : b);
// 逐个键合并；f没管到的键取内容较大的一份，所以不认识的字段不会丢
function byKey(a, b, f = {}) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
    out[k] = a[k] === undefined ? b[k] : b[k] === undefined ? a[k] : (f[k] || bigger)(a[k], b[k]);
  return out;
}
const later = key => (a, b) => (key(a) === key(b) ? bigger(a, b) : key(a) > key(b) ? a : b);

// 新时间：不早于已经见过的任何时间。seen传「这份记录里已有的时间」。
function stamp(nowMs, ...seen) {
  let t = nowMs;
  for (const s of seen) if (s) t = Math.max(t, Date.parse(s) + 1);
  return new Date(t).toISOString();
}

// ---------- 进度 ----------
function mergeItem(a, b) {
  const out = byKey(a, b, {
    dur: Math.max,
    done: later(d => d.at),
    pages: (p, q) => byKey(p, q, new Proxy({}, { get: () => later(x => x[1]) })),
  });
  // pos和posAt是一对，必须整对取
  const p = later(x => x.posAt || '')({ pos: a.pos, posAt: a.posAt }, { pos: b.pos, posAt: b.posAt });
  for (const k of ['pos', 'posAt']) if (p[k] === undefined) delete out[k]; else out[k] = p[k];
  return out;
}
const mergeProgress = (a, b) => mergeFile(a, b, mergeItem);

// ---------- 批注 ----------
// 一条批注 = 不变的on、created + 当前版本（平铺在顶层）+ hist（其余所有版本）+ del
// 每个版本有rev（随机编号）和base（从哪几版改来的）。版本只增不改，合并就是取并集。
const RECORD = new Set(['on', 'created', 'del', 'hist']);
function versions(n) {
  const cur = {};
  for (const k in n) if (!RECORD.has(k)) cur[k] = n[k];
  return [cur, ...(n.hist || [])];
}
const order = (x, y) => (x.edited === y.edited ? (x.rev < y.rev ? 1 : -1) : x.edited < y.edited ? 1 : -1);
// 末端版本：没有别的版本是从它改出来的。多于一个，说明两台设备各改过。最新的排第一。
function heads(vs) {
  const old = new Set(vs.flatMap(v => v.base || []));
  return vs.filter(v => !old.has(v.rev)).sort(order);
}
function build(rec, vs) {
  const cur = heads(vs)[0];
  return { ...rec, ...cur, hist: vs.filter(v => v !== cur).sort(order) };
}
function mergeNote(a, b) {
  const all = new Map();
  for (const v of [...versions(a), ...versions(b)])
    all.set(v.rev, all.has(v.rev) ? byKey(all.get(v.rev), v) : v);
  const rec = {};
  for (const k of ['on', 'created']) { const v = bigger(a[k], b[k]); if (v !== undefined) rec[k] = v; }
  rec.del = a.del && b.del ? later(d => d.at)(a.del, b.del) : a.del || b.del || null;
  return build(rec, [...all.values()]);
}
const mergeNotes = (a, b) => mergeFile(a, b, mergeNote);

// 界面用的判断，全部现算，不存标记
const same = v => { const { rev, base, edited, device, ...c } = v; return canon(c); };
function conflicts(n) {            // 「待处理」里要列出的另一份内容
  const [cur, ...rest] = heads(versions(n));
  return rest.filter(v => same(v) !== same(cur));
}
function hidden(n) {               // 在回收站里吗：删除时见过所有末端版本才算
  return !!n.del?.on && heads(versions(n)).every(v => n.del.seen.includes(v.rev));
}

// ---------- 改动（rev由调用方给，例如crypto.randomUUID().slice(0,8)） ----------
const times = n => [n.del?.at, ...versions(n).map(v => v.edited)];
function create({ on, rev, now, device, ...content }) {
  const t = stamp(now);
  return { on, created: t, ...content, rev, base: [], edited: t, device, del: null, hist: [] };
}
function edit(n, patch, { rev, now, device }) {
  const [cur, ...rest] = versions(n);
  const next = { ...cur, ...patch, rev, base: [cur.rev], edited: stamp(now, ...times(n)), device };
  return build({ on: n.on, created: n.created, del: n.del }, [next, cur, ...rest]);
}
// 「待处理」里选定一份：留哪份都用这个，之后不再提示
function choose(n, keepRev, { rev, now, device }) {
  const vs = versions(n), keep = vs.find(v => v.rev === keepRev);
  const next = { ...keep, rev, base: heads(vs).map(v => v.rev), edited: stamp(now, ...times(n)), device };
  return build({ on: n.on, created: n.created, del: n.del }, [next, ...vs]);
}
const remove = (n, { now }) =>
  ({ ...n, del: { on: true, at: stamp(now, ...times(n)), seen: heads(versions(n)).map(v => v.rev).sort() } });
const restore = (n, { now }) => ({ ...n, del: { on: false, at: stamp(now, ...times(n)), seen: [] } });

// ---------- 整个文件 ----------
const empty = () => ({ version: 1, items: {} });
function mergeFile(a, b, f) {
  const out = byKey(a, b, { version: Math.max, items: (x, y) => {
    const m = {};
    for (const id of new Set([...Object.keys(x), ...Object.keys(y)]))
      m[id] = !x[id] ? y[id] : !y[id] ? x[id] : f(x[id], y[id]);
    return m;
  } });
  return out;
}
// 写回前的最后一道检查：两边有的编号和版本，合并后一个都不能少。返回缺少的清单，空数组才准写。
function missing(merged, ...sources) {
  const out = [];
  for (const s of sources) for (const [id, r] of Object.entries(s.items)) {
    const m = merged.items[id];
    if (!m) { out.push(id); continue; }
    if (r.rev) { const has = new Set(versions(m).map(v => v.rev)); for (const v of versions(r)) if (!has.has(v.rev)) out.push(id + '/' + v.rev); }
    for (const p of Object.keys(r.pages || {})) if (!m.pages?.[p]) out.push(id + '/p' + p);
  }
  return out;
}
// 批注按月分文件。月份写在编号里（n-202612-…），一经发出不变，所以一条批注永远在同一个文件。
const noteId = (nowMs, uuid) => 'n-' + new Date(nowMs).toISOString().slice(0, 7).replace('-', '') + '-' + uuid;
const fileOf = id => { const m = /^n-(\d{4})(\d{2})-/.exec(id); return m ? `notes/${m[1]}-${m[2]}.json` : 'notes/other.json'; };
// 写进仓库的文本：一条一行，键有序
function text(file) {
  const { items, ...head } = file;
  const lines = Object.keys(items).sort().map(id => JSON.stringify(id) + ':' + canon(items[id]));
  return canon(head).slice(0, -1) + ',"items":{\n' + lines.join(',\n') + '\n}}\n';
}

// ---------- 进度的写入和读取（界面只调用这几个） ----------
const lastPosAt = file => Object.values(file.items).reduce((m, x) => (x.posAt > m ? x.posAt : m), '');
const put = (file, id, item) => ({ ...file, items: { ...file.items, [id]: item } });
// 从批注总览跳进来只是看一眼时，不要调用setPos
const setPos = (file, id, { type, pos, dur, now }) =>
  put(file, id, { ...file.items[id], type, pos, posAt: stamp(now, lastPosAt(file)), ...(dur ? { dur: Math.round(dur) } : {}) });
// 时间要同时晚于上次标记和上次位置：位置可能是时钟偏快的设备写的，只看done.at的话「继续学习」会停在原处
const setDone = (file, id, v, { type = 'video', now }) => {
  const it = file.items[id];
  return put(file, id, { type, ...it, done: { v, at: stamp(now, it?.done?.at, it?.posAt) } });
};
function setPages(file, id, from, to, v, { now }) {
  const it = file.items[id] || { type: 'book' }, pages = { ...it.pages };
  for (let p = from; p <= to; p++) pages[p] = [v ? 1 : 0, stamp(now, pages[p]?.[1])];
  return put(file, id, { ...it, pages });
}
// 停在末尾：视频离结尾不到5秒，书在最后一页
const atEnd = (it, pages) => (it.type === 'book' ? it.pos >= (pages || Infinity) : !!it.dur && it.pos >= it.dur - 5);
// 手动标了「没看」之后还没再打开过
const reset = it => it.done?.v === false && it.done.at >= (it.posAt || '');
// 打开时从哪里开始。标「没看」时不改pos（改pos会带动posAt，「继续学习」就跑到这一条来了），打开时再判断要不要从头
const startAt = it => {
  const first = it?.type === 'book' ? 1 : 0;
  if (!it?.pos || reset(it)) return first;
  return it.type !== 'book' && atEnd(it) ? first : it.pos;
};
// 看完了，而且没有在重看
const finished = (it, pages) => !!it?.done?.v && (it.done.at >= (it.posAt || '') || !it.pos || atEnd(it, pages));
// 首页「继续学习」去哪：最近学的那条；它已经看完，就按路线往后找第一个没看完的，后面没有再从头找。全看完返回null
// route是展开后的编号数组，pagesOf是每本书的页数
function resume(file, route, pagesOf = {}) {
  const last = Object.keys(file.items).filter(id => file.items[id].posAt)
    .sort((x, y) => (file.items[x].posAt < file.items[y].posAt ? 1 : -1))[0];
  const todo = id => !file.items[id]?.done?.v;
  if (!last) return route.find(todo) ?? route[0];
  if (!finished(file.items[last], pagesOf[last])) return last;
  const i = route.indexOf(last);
  return [...route.slice(i + 1), ...route.slice(0, i + 1)].find(todo) ?? null;
}
return { canon, stamp, mergeProgress, versions, heads, mergeNotes, conflicts, hidden, create, edit, choose, remove, restore, empty, missing, noteId, fileOf, text, setPos, setDone, setPages, startAt, finished, resume };
})();
