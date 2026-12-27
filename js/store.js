/* 学习记录的唯一读写口：路线、看到哪、看过没看过、批注和书签、同步。
   合并规则在 merge.js，这里不另写一套。 */
const Store = (() => {
  // 视频系列可以有好几个：第一个在video和stages里，后加的在extra里（老版本的网站不认识extra，会跳过，不会出错）
  const C0 = window.CATALOG, more = C0.extra || [], KEY = 'study-1', V = C0.video.id;
  const C = { ...C0, route: [...C0.route, ...more.map(({ id, t, s }) => ({ id, t, s, kind: 'video' }))] };
  const lessons = [], L = {}, B = C.books, routeAt = {}, series = {};
  for (const s of [{ ...C.video, stages: C.stages }, ...more]) {
    series[s.id] = { ...s, lessons: [] };
    s.stages.forEach((g, i) => g.items.forEach(x => { x.stage = i; x.in = s.id; lessons.push(x); series[s.id].lessons.push(x); L[x.id] = x; }));
  }
  /** 这一集属于哪个系列 */
  const seriesOf = id => series[L[id]?.in];
  /** 从头到尾的一条直线：一本看完再看下一本 */
  const flat = C.route.flatMap((r, i) => {
    const ids = r.kind === 'video' ? series[r.id].lessons.map(x => x.id) : r.books || [r.id];
    ids.forEach(id => { routeAt[id] = i; });
    return ids;
  });
  const flatAt = Object.fromEntries(flat.map((id, i) => [id, i]));
  const device = /iPhone|iPad|Android/i.test(navigator.userAgent) ? '手机' : '电脑';

  let prog = Merge.empty(), notes = Merge.empty();
  /* 位置分两步记。先记成「只比上一次新一点点」：另一台设备要是有更新的位置，合并时它赢，不会被这台的旧位置盖掉。
     和云端对过、确实没有更新的，再盖上真正的时间。
     soft：还没对过的 {编号: [暂用的时间, 真正的时间]}；own：这个浏览器自己记的位置的时间，分得出是不是另一台设备 */
  let soft = {}, own = {};
  const addOwn = (id, ...ts) => { own[id] = [...new Set([...(own[id] || []), ...ts])].sort().slice(-50); };
  const prefs = { rate: 1, zoom: 1, zoomD: 1, big: true, bigD: false, fs: 21, toc: V, sort: 'route', kind: 'all' };
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s?.prog?.items && s?.notes?.items) { prog = s.prog; notes = s.notes; Object.assign(prefs, s.prefs); soft = s.soft || {}; if (s.own) own = s.own; else for (const id in prog.items) if (prog.items[id].posAt) addOwn(id, prog.items[id].posAt); }
  } catch { /* 浏览器不让存，就只在这次打开时有效 */ }

  const subs = new Set();
  let saveTimer, emitting = false, dirty = false, full = false;
  /** 别的标签页也可能刚写过：先把存着的并进来再写，谁也不盖掉谁 */
  const pull = () => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY)); if (!s?.prog?.items || !s?.notes?.items) return;
      prog = Merge.mergeProgress(prog, s.prog); notes = Merge.mergeNotes(notes, s.notes);
      for (const id in s.own) addOwn(id, ...s.own[id]);
      for (const id in s.soft) if (prog.items[id]?.posAt === s.soft[id][0]) soft[id] = s.soft[id];
    } catch { /* 读不出来就用手上这份 */ }
  };
  const flush = () => {
    clearTimeout(saveTimer); saveTimer = 0; if (!dirty) return;
    pull();
    try { localStorage.setItem(KEY, JSON.stringify({ prog, notes, prefs, soft, own })); dirty = false; if (full) { full = false; emit(); } }
    catch { if (!full) { full = true; emit(); UI.toast('没存上，浏览器不让存。去设置里下载一份备份，免得丢'); } }
  };
  const save = () => { dirty = true; if (!saveTimer) saveTimer = setTimeout(flush, 250); };
  addEventListener('storage', e => { if (e.key === KEY) { pull(); emit(); } });
  const emit = () => { if (emitting) return; emitting = true; queueMicrotask(() => { emitting = false; subs.forEach(f => f()); }); };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  const now = () => Date.now(), rev = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(16).slice(2).padEnd(12, '0')).slice(0, 8);
  /** wait：多久之内传到云端。写了字、手动标的3秒，学到哪里的位置可以慢一点 */
  const changed = (wait = 3e3) => { save(); emit(); Sync.touch(wait); };
  const known = id => !!(L[id] || B[id]);

  /* ---------- 读 ---------- */
  const item = id => prog.items[id];
  const isVideo = id => !!L[id];
  const done = id => !!item(id)?.done?.v;
  const pageRead = (id, p) => !!item(id)?.pages?.[p]?.[0];
  const pagesRead = (id, from = 1, to = Infinity) => {
    const pg = item(id)?.pages; let n = 0;
    if (pg) for (const p in pg) if (pg[p][0] && +p >= from && +p <= to) n++;
    return n;
  };
  const posOf = id => isVideo(id) ? Merge.startAt(item(id)) : Math.floor(spotOf(id));
  /** 书的精确位置，13.42是第13页往下42% */
  const spotOf = id => clamp(Merge.startAt(item(id)) || 1, 1, B[id].pages + .999);
  const lenOf = id => item(id)?.dur || L[id]?.d || 0;
  /** 学了多少，0到1 */
  const frac = id => done(id) ? 1 : isVideo(id) ? (lenOf(id) ? clamp(posOf(id) / lenOf(id), 0, .99) : 0) : pagesRead(id) / B[id].pages;
  const routeStat = r => {
    if (r.kind === 'video') { const xs = series[r.id].lessons, n = xs.filter(x => done(x.id)).length; return { n, of: xs.length, unit: '集', f: n / xs.length, over: n === xs.length }; }
    const ids = r.books || [r.id], of = ids.reduce((s, i) => s + B[i].pages, 0);
    const n = ids.reduce((s, i) => s + (item(i)?.done?.v ? B[i].pages : pagesRead(i)), 0);
    return { n, of, unit: '页', f: n / of, over: ids.every(done) };
  };
  const name = id => L[id] ? { t: L[id].t, s: `${seriesOf(id).s}第${L[id].n}集` } : { t: (B[id].series || '') + B[id].title, s: '书' };
  /** 这条路线上，id之后第一个没看完的；后面都看完了就从头找 */
  const nextTodo = id => {
    const i = id in flatAt ? flatAt[id] : -1;
    return flat.slice(i + 1).find(x => !done(x)) || flat.find(x => !done(x)) || null;
  };
  /** 「继续学习」去哪。全看完了返回null */
  const pagesOf = Object.fromEntries(Object.values(B).map(b => [b.id, b.pages]));
  const resume = () => Merge.resume({ ...prog, items: Object.fromEntries(Object.entries(prog.items).filter(([id]) => known(id)).map(([id, x]) => [id, isSoft(id, x.posAt) ? { ...x, posAt: soft[id][1] } : x])) }, flat, pagesOf);
  /** 这一页上开始的第一章；这页没有新的章，就是前面最近的一章 */
  const chapterAt = (id, p) => { const on = B[id].toc.find(x => x[1] === p); if (on) return on; let c = null; for (const x of B[id].toc) if (x[1] <= p) c = x; else break; return c; };

  /* ---------- 写进度 ---------- */
  const isSoft = (id, at) => !!at && soft[id]?.[0] === at;
  const stampPos = (id, posAt) => { prog = { ...prog, items: { ...prog.items, [id]: { ...item(id), posAt } } }; };
  const setPos = (id, pos, dur) => {
    const was = item(id), at = Merge.stamp(0, was?.posAt, was?.done?.at);
    prog = Merge.setPos(prog, id, { type: isVideo(id) ? 'video' : 'book', pos: isVideo(id) ? Math.round(pos) : pos, dur, now: now() });
    soft[id] = [at, item(id).posAt]; stampPos(id, at); changed(isVideo(id) ? 3e5 : 6e4);
  };
  /** 对过了：还是这台的位置最新的，盖上真正的时间 */
  const firm = () => {
    const ids = Object.keys(soft); if (!ids.length) return;
    for (const id of ids) if (isSoft(id, item(id)?.posAt)) { const at = Merge.stamp(Date.parse(soft[id][1]), soft[id][0]); stampPos(id, at); addOwn(id, at); }
    soft = {}; dirty = true; flush();
  };
  /** 打开一集一本时用：每问一次，有另一台设备的、没见过的新位置就返回那一条。cold：网址里的旧页码打开的，连已经同步下来的也算没见过 */
  const watch = (id, cold) => {
    let seen = cold ? '' : item(id)?.posAt || '';
    return () => {
      const c = Sync.cloud(id), x = [item(id), c].find(x => x?.posAt > seen && !isSoft(id, x.posAt) && !own[id]?.includes(x.posAt));
      for (const y of [c, x]) if (y?.posAt > seen) seen = y.posAt;
      return x;
    };
  };
  /** 只改看过没看过，不动位置。看完的、标了没看的，下次打开从头放，这由Merge.startAt判断 */
  const setDone = (id, v) => { if (done(id) === v && item(id)?.done) return; prog = Merge.setDone(prog, id, v, { type: isVideo(id) ? 'video' : 'book', now: now() }); changed(); };
  const setPages = (id, a, b, v) => { prog = Merge.setPages(prog, id, a, b, v, { now: now() }); changed(); };
  /** 「到这里为止都标成看过」：只标还没标过的 */
  const upTo = (id, n) => series[id] ? series[id].lessons.slice(0, n).filter(x => !done(x.id)).map(x => x.id) : Array.from({ length: n }, (_, i) => i + 1).filter(p => !pageRead(id, p));
  const markUpTo = (id, n) => {
    for (const x of upTo(id, n)) prog = series[id] ? Merge.setDone(prog, x, true, { type: 'video', now: now() }) : Merge.setPages(prog, id, x, x, 1, { now: now() });
    if (!series[id] && n >= B[id].pages && !done(id)) prog = Merge.setDone(prog, id, true, { type: 'book', now: now() });
    changed();
  };

  /* ---------- 批注和书签 ---------- */
  const live = () => Object.entries(notes.items).filter(([, n]) => !Merge.hidden(n) && known(n.on)).map(([id, n]) => ({ id, ...n }));
  /** 回收站。刚加就撤销的书签不列出来，记录本身还在 */
  const slip = n => n.kind === 'mark' && !n.text && Date.parse(n.del.at) - Date.parse(n.created) < 1e4;
  const trash = () => Object.entries(notes.items).filter(([, n]) => Merge.hidden(n) && !slip(n) && known(n.on)).map(([id, n]) => ({ id, ...n })).sort((a, b) => a.del.at < b.del.at ? 1 : -1);
  const byPlace = (a, b) => (flatAt[a.on] - flatAt[b.on]) || ((a.t ?? a.page) - (b.t ?? b.page)) || (a.created < b.created ? -1 : 1);
  const notesOn = id => live().filter(n => n.on === id).sort(byPlace);
  const note = id => notes.items[id] && { id, ...notes.items[id] };
  const put = (id, n) => { notes = { ...notes, items: { ...notes.items, [id]: n } }; changed(); };
  const newId = () => Merge.noteId(now(), rev());
  const addNote = (x, id = newId()) => { put(id, Merge.create({ ...x, rev: rev(), now: now(), device })); return id; };

  /* 写到一半的字：切走、关掉时先单独存一份，下次打开直接变成批注，不会丢 */
  const DRAFT = KEY + '-draft';
  let draft = null;
  /** 写到一半的字。edit：改的是已经有的一条 */
  const setDraft = d => { draft = d; if (!d) try { localStorage.removeItem(DRAFT); } catch { /* 没存过 */ } };
  const keepDraft = () => { if (draft?.x.text) try { localStorage.setItem(DRAFT, JSON.stringify(draft)); } catch { /* 存不进去 */ } };
  const loadDraft = () => {
    try { const d = JSON.parse(localStorage.getItem(DRAFT)); localStorage.removeItem(DRAFT); if (d?.x?.text && known(d.x.on) && d.edit && notes.items[d.id]) { if (d.x.text !== note(d.id).text) editNote(d.id, { text: d.x.text }); else return null; flush(); return d.id; }
      if (d?.x?.text && known(d.x.on) && !d.edit && !notes.items[d.id]) { addNote(d.x, d.id); flush(); return d.id; } } catch { /* 没有草稿 */ }
    return null;
  };
  addEventListener('pagehide', keepDraft);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keepDraft(); });
  const editNote = (id, patch) => put(id, Merge.edit(notes.items[id], patch, { rev: rev(), now: now(), device }));
  const removeNote = id => put(id, Merge.remove(notes.items[id], { now: now() }));
  const restoreNote = id => put(id, Merge.restore(notes.items[id], { now: now() }));
  /** 两台设备改了同一条：选一份，另一份留在旧版本里 */
  const chooseNote = (id, keep) => put(id, Merge.choose(notes.items[id], keep, { rev: rev(), now: now(), device }));

  /* ---------- 同步 ----------
     先存在这台设备，再和云端逐条合并。合并后一条都不能少才写回；
     写的时候云端刚好被另一台改过，GitHub会拒绝，那就重新读、重新合并，不会互相盖掉。 */
  const Sync = (() => {
    const GAPS = 15e3, seen = {}; // seen：每个文件读到或写成的那一版 {sha, file}
    let down = 0, state = 'busy', due = Infinity, timer = 0, last = 0, going = null, at = 0, broken = [];
    // unsent：有没有还没传上去的。记在本机，关掉再开也知道
    let unsent = false; try { unsent = !!localStorage.getItem(KEY + '-unsent'); } catch { /* 读不到就当没有 */ }
    let dirtyUp = unsent;
    const mark = v => { unsent = v; try { if (v) localStorage.setItem(KEY + '-unsent', '1'); else localStorage.removeItem(KEY + '-unsent'); } catch { /* 存不进去 */ } };
    const set = s => { if (s !== state) { state = s; emit(); } };
    const nap = ms => new Promise(r => setTimeout(r, ms));
    const plan = (ms, gap = GAPS) => { const t = Math.max(Date.now() + ms, last + gap); if (t < due) { due = t; clearTimeout(timer); timer = setTimeout(run, t - Date.now()); } };
    const touch = ms => { dirtyUp = true; mark(true); if (!navigator.onLine) set('off'); plan(ms); };
    /** 本机记录按云端的文件分开：进度一个，批注每个月一个 */
    const split = () => {
      const out = { 'progress.json': prog };
      for (const [id, n] of Object.entries(notes.items)) (out[Merge.fileOf(id)] ||= Merge.empty()).items[id] = n;
      // 云端哪个文件里已经有的，就还留在那个文件里
      for (const p in seen) if (p !== 'progress.json') for (const id in seen[p].file.items) if (notes.items[id]) (out[p] ||= Merge.empty()).items[id] = notes.items[id];
      return out;
    };
    const round = async () => {
      const tree = await Hub.list(); pull(); broken = [];
      for (const p in tree) {
        if (!/^(progress|notes\/[\w-]+)\.json$/.test(p) || seen[p]?.sha === tree[p]) continue;
        const k = 'blob/' + tree[p], had = await Local.get('kv', k), text = had || await Hub.blob(tree[p]); let file = null;
        try { file = JSON.parse(text); } catch { /* 坏了 */ }
        if (!file?.items) { broken.push(p); console.warn('云端这个文件坏了，先不动它：' + p); continue; }
        if (file.version > 1) throw new Hub.Fail(-1, '网站要更新');
        if (!had) { Local.put('kv', k, text); if (seen[p]) Local.del('kv', 'blob/' + seen[p].sha); }
        const f = p === 'progress.json' ? Merge.mergeProgress : Merge.mergeNotes, mine = p === 'progress.json' ? prog : notes, m = f(mine, file), lost = Merge.missing(m, mine, file);
        if (lost.length) throw new Error('合并后少了记录：' + lost[0]);
        if (p === 'progress.json') prog = m; else notes = m;
        seen[p] = { sha: tree[p], file }; save(); emit();
      }
      firm(); const mine = split();
      for (const p in mine) {
        if (broken.includes(p)) continue;
        const was = seen[p]; if (was ? Merge.canon(mine[p]) === Merge.canon(was.file) : !Object.keys(mine[p].items).length) continue;
        if (was && Merge.missing(mine[p], was.file).length) throw new Error('本机比云端少，不写：' + p);
        try { const file = mine[p], sha = await Hub.write(p, Merge.text(file), tree[p], `${device}：${p === 'progress.json' ? '进度' : '批注'}`); seen[p] = { sha, file }; }
        catch (e) { if (e.status === 409 || e.status === 422) return false; throw e; }
      }
      return true;
    };
    /** 断网超过一分钟，就是真的在离线看：位置照实际时间算。刚断一下的不算，等对过再说 */
    const cut = () => { down ||= Date.now(); if (Date.now() - down > 6e4) firm(); };
    const once = async () => {
      if (!Hub.ready) return set('key'); if (!navigator.onLine) { cut(); return set('off'); }
      last = Date.now(); dirtyUp = false; set('busy');
      try {
        for (let i = 0; ; i++) { if (await round()) break; if (i === 2) throw new Error('云端一直在变'); await nap(700 * (i + 1)); }
        at = Date.now(); down = 0; if (!dirtyUp && !broken.length) mark(false); set(dirtyUp ? 'busy' : broken.length ? 'broken' : 'ok');
      } catch (e) {
        dirtyUp = true; cut(); console.warn('同步没成功', e.status ?? '', e.message);
        const shut = e.status === 401 || e.status === 404 || (e.status === 403 && !e.busy);
        set(e.status === 0 ? 'off' : shut ? 'key' : e.status === -1 ? 'old' : 'wait'); plan(shut || e.status === -1 ? 3e5 : 6e4);
      }
    };
    /** 同一时间只有一个标签页在做 */
    const run = () => { clearTimeout(timer); due = Infinity; return going ||= (navigator.locks ? navigator.locks.request('study-sync', once) : once()).finally(() => { going = null; if (dirtyUp && due === Infinity) plan(3e3); }); };
    /** 暂停、离开这一集这本书时：有没传的就快点传 */
    const soon = () => { if (dirtyUp) plan(3e3); };
    const start = () => {
      run(); setInterval(() => { if (!document.hidden) plan(0, 3e5); }, 6e4);
      addEventListener('online', () => plan(500, 0)); addEventListener('offline', () => { cut(); set('off'); });
      document.addEventListener('visibilitychange', () => { if (document.hidden) { if (dirtyUp) run(); } else plan(300); });
    };
    return { touch, soon, start, now: () => plan(0, 0), get state() { return full ? 'full' : state; }, get pending() { return unsent; }, forget: () => mark(false), get at() { return at; },
      /** 云端那份里这一条的进度 */
      cloud: id => seen['progress.json']?.file.items[id] };
  })();

  const setPref = (k, v) => { prefs[k] = v; save(); };

  return {
    C, V, L, B, lessons, series, seriesOf, flat, flatAt, routeAt, item, isVideo, done, pageRead, pagesRead, posOf, spotOf, lenOf, frac, routeStat, name, nextTodo, resume, chapterAt,
    setPos, watch, setDone, setPages, upTo, markUpTo,
    live, trash, byPlace, notesOn, note, newId, addNote, setDraft, loadDraft, editNote, removeNote, restoreNote, chooseNote,
    Sync, flush, setPref,
    /** 退出登录：清掉这台设备上的记录 */
    wipe: () => { dirty = false; Sync.forget(); clearTimeout(saveTimer); setDraft(null); try { localStorage.removeItem(KEY); } catch { /* 本来就没存 */ } }, get prefs() { return prefs; },
    dump: () => ({ version: 1, made: new Date().toISOString(), progress: prog, notes }),
    on: f => { subs.add(f); return () => subs.delete(f); },
  };
})();
