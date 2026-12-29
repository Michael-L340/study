/* 外壳：换页、左栏和底栏、不同屏幕的排法、从批注跳转时的回看条 */
const App = (() => {
  const app = $('#app'), main = $('#main'), side = $('#side'), tabs = $('#tabs');
  const pages = { home: Home, toc: Toc, video: Video, book: Book, notes: Notes };
  let at = null, page = null, mode = '', hash = '', from = 'home', review = null;

  /** 内容没变就不动，免得把正在点的东西换掉 */
  const paint = (el, html) => { if (el && el._h !== html) { el.innerHTML = html; el._h = html; } };

  const parse = h => {
    let m;
    if (Store.L[h]) return { v: 'video', id: h };
    if ((m = /^(.+)-p(\d+)$/.exec(h)) && Store.B[m[1]]) return { v: 'book', id: m[1], page: clamp(+m[2], 1, Store.B[m[1]].pages) };
    if ((m = /^toc-(.+)$/.exec(h)) && (Store.C.route.some(r => r.id === m[1]) || Store.B[m[1]])) return { v: 'toc', id: m[1] };
    return { v: h === 'toc' || h === 'notes' ? h : 'home' };
  };
  const go = (h, opt = {}) => {
    if (!opt.review) review = null;
    hash = h;
    try { if (location.hash !== '#' + h) location.hash = h; } catch { /* 不让改网址也照样换页 */ }
    render(opt);
  };
  /** 只改网址，不重画。翻书用，免得按一次返回只退一页 */
  const move = h => { hash = h; at = parse(h); try { history.replaceState(null, '', '#' + h); } catch { /* 同上 */ } chrome(); };
  // 用浏览器的后退回到批注总览，也回到刚才那条
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== hash) { const id = review && review.back === h ? review.ids[review.i] : undefined; review = null; hash = h; render(id === undefined ? {} : { back: id }); } });

  function render(opt) {
    UI.close();
    const next = parse(hash);
    if (page?.same?.(next)) { at = next; page.focus(next, opt); chrome(); return; }
    if (at && !['video', 'book'].includes(at.v)) from = at.v;
    page?.leave?.();
    at = next;
    app.dataset.view = next.v;
    main.innerHTML = ''; main._h = null;
    page = pages[next.v].show(main, next, opt);
    chrome();
  }

  /* ---------- 从批注跳过来看一眼 ----------
     回看时不改「学到哪里」，点了「从这里接着学」才算。 */
  const place = n => Store.isVideo(n.on) ? n.on : n.on + '-p' + n.page;
  const jump = () => {
    const n = Store.note(review.ids[review.i]); if (!n) return;
    go(place(n), { review: true, note: n.id, t: n.t, play: true });
  };
  const startReview = (ids, i, back) => { review = { ids, i: Math.max(0, i), back }; jump(); };
  const step = d => { review.i = clamp(review.i + d, 0, review.ids.length - 1); jump(); };
  const reviewBar = () => !review ? '' : `<div class="rv"><button type="button" data-rv="back">${UI.icon('left')}<span>${review.back === 'home' ? '首页' : '全部批注'}</span></button><p><span class="num">${review.i + 1}</span>/${review.ids.length}</p>
    <button type="button" data-rv="prev" ${review.i ? '' : 'disabled'} aria-label="上一条批注">${UI.icon('left')}<span>上一条</span></button><button type="button" data-rv="next" ${review.i < review.ids.length - 1 ? '' : 'disabled'} aria-label="下一条批注"><span>下一条</span>${UI.icon('right')}</button><button type="button" class="stay" data-rv="stay">从这里接着学</button></div>`;
  const onReview = k => {
    if (k === 'back') { const b = review.back, id = review.ids[review.i]; review = null; go(b, { back: id }); }
    if (k === 'prev') step(-1);
    if (k === 'next') step(1);
    if (k === 'stay') { review = null; page.stay?.(); UI.toast('好，以后从这里接着学'); chrome(); }
  };

  /* ---------- 左栏、底栏 ---------- */
  const navs = [['home', 'home', '首页'], ['toc', 'list', '目录'], ['notes', 'pen', '批注']];
  const syncText = () => { const s = Store.Sync; return { ok: '已同步', busy: '正在同步', off: '没网，先存在这台设备', wait: '没传上去，过会儿再试', key: '要重新输密码', broken: '云端有个文件坏了', old: '网站要更新', full: '没存上，浏览器不让存' }[s.state]; };
  const syncDot = () => `<span class="sync ${Store.Sync.state}">${syncText()}</span>`;
  const topbar = () => `<header class="bar"><b class="brand">交易学习</b><span class="sy">${syncDot()}</span><button type="button" class="ib" data-set aria-label="设置">${UI.icon('tune')}</button></header>`;

  const zh = window.Intl?.Segmenter && new Intl.Segmenter('zh', { granularity: 'word' }), words = t => (zh ? [...zh.segment(t)].map(w => w.segment) : [...t]);
  /** 标题和时长。时长靠右，跟标题最后一行同一行；放不下要换行时，带着最后一两个词一起换，不会自己占一行 */
  const timed = x => {
    let k = x.t.length; for (const w of words(x.t).reverse()) { if (x.t.length - k >= 4) break; k -= w.length; }
    const len = x.d ? UI.mins(x.d) : '';
    return `<span class="tl"><span class="tt">${esc(x.t.slice(0, k))}<span class="nb">${esc(x.t.slice(k))}${len && `<i class="gap" aria-hidden="true">${len}</i>`}</span></span>${len && `<span class="len">${len}</span>`}</span>`;
  };
  function sideList() {
    const id = at.v === 'video' || at.v === 'book' ? at.id : Store.resume() || Store.flat[0];
    if (at.v === 'toc') return `<h2>学习路线</h2><ol>${Store.C.route.map((r, i) => { const s = Store.routeStat(r), on = r.id === Store.prefs.toc || r.books?.includes(Store.prefs.toc); return `<li><button type="button" class="${on ? 'cur' : ''}" data-toc="${r.id}"><span class="tick">${UI.state(s.over, s.f)}</span><span class="tt">${esc(r.t)}</span></button></li>`; }).join('')}</ol>`;
    if (at.v === 'notes') return Notes.sources();
    if (Store.isVideo(id)) {
      const sr = Store.seriesOf(id), s = sr.stages[Store.L[id].stage];
      return `<h2>${esc(s.t)}<button type="button" data-toc="${sr.id}">全部${sr.lessons.length}集</button></h2><ol style="--n:${Math.max(...s.items.map(x => String(x.n).length))}">${s.items.map(x => `<li><button type="button" class="${x.id === id && at.v === 'video' ? 'cur' : ''}" data-go="${x.id}"><span class="tick">${UI.state(Store.done(x.id), Store.frac(x.id))}</span><span class="num no">${x.n}</span>${timed(x)}</button></li>`).join('')}</ol>`;
    }
    const b = Store.B[id], here = Store.chapterAt(id, at.v === 'book' ? page?.page?.() || at.page : Store.posOf(id));
    return `<h2>${esc(b.title)}</h2><ol>${b.toc.map(c => `<li><button type="button" class="lv${Math.min(3, c[2] || 1)}${c === here ? ' cur' : ''}" data-go="${id}-p${c[1]}"><span class="tt">${esc(c[0])}</span><span class="num">${c[1]}</span></button></li>`).join('')}</ol>`;
  }
  function chrome() {
    if (!at) return;
    const cnt = Store.live().length, btn = ([v, ic, t]) => `<button type="button" data-nav="${v}" ${at.v === v || (v === 'toc' && (at.v === 'video' || at.v === 'book')) ? 'aria-current="page"' : ''}>${UI.icon(ic)}<span>${t}</span>${v === 'notes' ? `<i class="num">${cnt}</i>` : ''}</button>`;
    paint(tabs, navs.map(btn).join(''));
    if (mode === 'wide' || mode === 'desk') {
      if (!$('.sb', side)) side.innerHTML = `<b class="brand">交易学习</b><nav aria-label="主导航"></nav><div class="sb scroll"></div><footer><span class="sy"></span><button type="button" class="ib" data-set aria-label="设置">${UI.icon('tune')}</button></footer>`;
      paint($('nav', side), navs.map(btn).join(''));
      const sb = $('.sb', side), was = sb._h;
      paint(sb, sideList());
      if (sb._h !== was) { const c = $('.cur', sb); if (c) { const y = c.offsetTop; if (y < sb.scrollTop + 30 || y > sb.scrollTop + sb.clientHeight - 60) sb.scrollTop = Math.max(0, y - sb.clientHeight * .4); } }
    }
    $$('.sy', app).forEach(e => paint(e, syncDot()));
    $$('.rvh', main).forEach(e => paint(e, reviewBar()));
  }

  /* ---------- 屏幕大小决定排法 ---------- */
  const pick = (w, h) => h < 480 && w > h ? 'land' : w < 640 ? 'phone' : w < 940 ? 'mid' : w < 1240 ? 'desk' : 'wide';
  const fit = new ResizeObserver(() => {
    const w = app.clientWidth, h = app.clientHeight, m = pick(w, h);
    app.style.setProperty('--aw', w + 'px'); app.style.setProperty('--ah', h + 'px');
    if (m !== mode) { mode = app.dataset.mode = m; page?.mode?.(m); chrome(); }
    page?.resize?.();
  });

  app.addEventListener('click', e => {
    const t = e.target.closest('[data-go],[data-toc],[data-nav],[data-set],[data-rv]'); if (!t) return;
    const d = t.dataset;
    if (t.closest('#sheet')) UI.close();
    if (d.rv) return onReview(d.rv);
    if (d.set !== undefined) return Settings.show();
    if (d.toc) return go('toc-' + d.toc);
    if (d.nav) { if (d.nav === 'toc' && (at.v === 'video' || at.v === 'book')) return up(); return go(d.nav); }
    go(d.go, { play: d.play !== undefined || at.v !== 'home' });
  });
  // 鼠标点过的按钮不留焦点，不然接着按空格会又按一次那个按钮
  app.addEventListener('click', e => { if (e.detail > 0 && !e.target.closest('#sheet')) e.target.closest('button')?.blur(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) { e.preventDefault(); UI.close(); } });
  app.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('g[data-toc]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  /** 返回上一层：从哪来回哪去；目录会停在这一集 */
  const up = () => {
    go('toc-' + (at.v === 'video' ? Store.L[at.id].in : at.id), { focus: at.id });
  };
  const back = () => (review ? onReview('back') : from === 'home' ? go('home') : from === 'notes' ? go('notes', { back: '' }) : up());
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select') || !$('#sheet').hidden) return;
    if (e.repeat && ' bBnN'.includes(e.key)) return e.preventDefault();
    page?.key?.(e);
  });

  const start = () => {
    mode = app.dataset.mode = pick(app.clientWidth, app.clientHeight);
    app.style.setProperty('--aw', app.clientWidth + 'px'); app.style.setProperty('--ah', app.clientHeight + 'px');
    fit.observe(app);
    hash = location.hash.slice(1);
    render({});
    Store.on(chrome);
    Store.Sync.start();
    if (Store.loadDraft()) UI.toast('上次写到一半的批注，已经替你存好了');
    // 键盘弹出来时，把弹层抬到键盘上面
    const vv = window.visualViewport, kb = () => app.style.setProperty('--kb', Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px');
    vv?.addEventListener('resize', kb); vv?.addEventListener('scroll', kb);
  };

  return { start, syncText, go, move, back, up, paint, topbar, startReview, reviewBar, chrome, get mode() { return mode; }, get review() { return review; }, get at() { return at; } };
})();
