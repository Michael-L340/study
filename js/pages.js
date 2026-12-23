/* 书页：从私有仓库取图，看过的存在这台设备里，断网也能看。大小一律按「页宽800」来量。 */
const Pages = (() => {
  const W = 800, metas = {}, texts = {}, flows = {}, urls = new Map(), going = {};
  const pad = p => String(p).padStart(4, '0');
  /** 存的时候带上版本，书重新整理过就会重新取，不会新旧混着 */
  const ver = id => id + '@' + (Store.B[id].v || 0), tver = id => id + '@' + (Store.B[id].tv || 0), slot = (id, p) => `${ver(id)}/${pad(p)}`;
  /** 每页多高、正文在哪一块 */
  const meta = id => metas[id] ||= (async () => {
    let m = await Local.get('kv', 'meta/' + ver(id));
    if (!m) { m = await Hub.json(`books/${id}/meta.json`); Local.put('kv', 'meta/' + ver(id), m); }
    return m;
  })().catch(e => { delete metas[id]; throw e; });
  /** 整本的文字，第一次搜的时候才取 */
  const text = id => texts[id] ||= (async () => {
    let t = await Local.get('kv', 'text/' + tver(id));
    if (!t) { t = await Hub.json(`books/${id}/text.json`); Local.put('kv', 'text/' + tver(id), t); }
    return t.map(([p, s]) => [p, s.replace(/\s+/g, ' ')]);
  })().catch(e => { delete texts[id]; throw e; });
  /** 大字版：一段段文字和一块块图。每块是 [种类, 文字, 在原页上的位置, 层级] */
  const flow = id => flows[id] ||= (async () => {
    const k = 'flow/' + id + '@' + Store.B[id].fv; let f = await Local.get('kv', k);
    if (!f) { f = await Hub.json(`books/${id}/flow.json`); Local.put('kv', k, f); }
    return f;
  })().catch(e => { delete flows[id]; throw e; });
  const fetchPage = (id, p) => going[id + p] ||= Hub.file(`books/${id}/img/${pad(p)}.webp`).then(async b => { await Local.put('pages', slot(id, p), b); return b; }).finally(() => { delete going[id + p]; });
  /** 这一页的图片地址。同时最多留40张，多了把最早的放掉 */
  const url = async (id, p) => {
    const k = slot(id, p), had = urls.get(k); if (had) { urls.delete(k); urls.set(k, had); return had; }
    const b = await Local.get('pages', k) || await fetchPage(id, p);
    if (urls.has(k)) return urls.get(k);
    const u = URL.createObjectURL(new Blob([b], { type: 'image/webp' })); urls.set(k, u);
    if (urls.size > 40) { const [o, v] = urls.entries().next().value; urls.delete(o); URL.revokeObjectURL(v); }
    return u;
  };
  /** 这一页已经在手边了吗 */
  const has = async (id, p) => urls.has(slot(id, p)) || !!await Local.get('pages', slot(id, p));
  /** 清掉旧版本留下的 */
  const tidy = async () => {
    const ok = new Set(Object.keys(Store.B).flatMap(id => ['meta/' + ver(id), 'text/' + tver(id), ver(id), 'flow/' + id + '@' + Store.B[id].fv])); for (const x of Store.lessons) if (x.sub) ok.add(`sub/${x.id}@${x.sub}`);
    for (const k of await Local.keys('kv')) if (/^(meta|text|sub|flow)\//.test(k) && !ok.has(k)) await Local.del('kv', k);
    for (const k of await Local.keys('pages')) if (!ok.has(k.split('/')[0])) await Local.del('pages', k);
  };
  /** 提前存好后面n页，一张一张来；换书或再次调用就停掉上一轮 */
  let round = 0;
  const ahead = async (id, p, n = 30) => {
    const me = ++round, N = Store.B[id].pages;
    for (let i = p + 1; i <= Math.min(N, p + n); i++) {
      if (me !== round || !navigator.onLine) return;
      if (await Local.get('pages', slot(id, i))) continue;
      try { await fetchPage(id, i); } catch { return; }
    }
  };
  /** 批注里框住的那一小块，画在s里，宽最多max */
  const crop = async (s, [id, p, r], k) => {
    try { const m = await meta(id), u = await url(id, p); if (s.isConnected) s.innerHTML = `<i style="width:${W}px;height:${m.h[p - 1]}px;transform:scale(${k}) translate(${-r[0] * W}px,${-r[1] * m.h[p - 1]}px)"><img src="${u}" alt="" width="${W}" height="${m.h[p - 1]}"></i>`; }
    catch { s.classList.add('gone'); s.textContent = '联网后能看到这块图'; }
  };
  return { W, meta, text, flow, url, has, tidy, ahead, stop: () => { round++; }, crop };
})();
