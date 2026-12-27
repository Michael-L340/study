/* 目录：路线上每一项点开都在这里。视频分段，书按章，成套的先选卷。 */
const Toc = (() => {
  const keep = {};
  const flag = n => n ? `<span class="flag" aria-label="${n}条批注和书签">${UI.icon('pen')}<span class="num">${n}</span></span>` : '';

  const lesson = (x, cur, cnt) => `<li class="ls${x.id === cur ? ' cur' : ''}" id="ls-${x.id}"><button type="button" class="tick" data-tick="${x.id}" aria-pressed="${Store.done(x.id)}" aria-label="第${x.n}集，${Store.done(x.id) ? '看过，点一下改成没看' : '没看，点一下标成看过'}">${UI.state(Store.done(x.id), Store.frac(x.id))}</button>
    <button type="button" class="lk" data-go="${x.id}"><span class="num">${x.n}</span><span class="tt">${esc(x.t)}${x.sub ? '' : '<small>没有字幕</small>'}</span>${flag(cnt[x.id])}<span class="len">${UI.span(x.d)}</span></button></li>`;

  function lessons(sr, q, cur, cnt) {
    let hit = 0;
    const html = sr.stages.map((s, i) => {
      const xs = q ? s.items.filter(x => (x.t + x.o + x.n).toLowerCase().includes(q)) : s.items;
      if (!xs.length) return '';
      hit += xs.length;
      const n = s.items.filter(x => Store.done(x.id)).length; let g = '';
      return `<section class="stage"><header><h3><span class="num">${i + 1}</span>${esc(s.t)}</h3><p>${esc(s.about || '')}</p><span class="amt"><span class="num">${n}</span>/${s.items.length}集，${UI.span(s.items.reduce((a, x) => a + x.d, 0))}</span></header>
        <ol>${xs.map(x => (x.g && x.g !== g ? `<li class="grp">${g = x.g}</li>` : '') + lesson(x, cur, cnt)).join('')}</ol></section>`;
    }).join('');
    return hit ? html : '<p class="none">没有找到。换个词试试。</p>';
  }
  function chapters(id, q, cnt) {
    const b = Store.B[id], here = Store.item(id)?.posAt ? Store.chapterAt(id, Store.posOf(id)) : null;
    const rows = b.toc.map((c, i) => {
      const next = b.toc.slice(i + 1).find(x => x[1] > c[1]), to = next ? next[1] - 1 : b.pages, all = to - c[1] + 1, n = Store.done(id) ? all : Store.pagesRead(id, c[1], to);
      return { c, all, n, html: `<li class="ls lv${Math.min(3, c[2] || 1)}${c === here ? ' cur' : ''}"><span class="tick">${UI.state(n >= all, n / all)}</span><button type="button" class="lk" data-go="${id}-p${c[1]}"><span class="tt">${esc(c[0])}</span>${flag(cnt[id + ':' + i])}<span class="len">第<span class="num">${c[1]}</span>页</span></button></li>` };
    }).filter(r => !q || r.c[0].toLowerCase().includes(q));
    return rows.length ? `<section class="stage"><ol>${rows.map(r => r.html).join('')}</ol></section>` : '<p class="none">没有找到。换个词试试。</p>';
  }
  const volumes = r => `<section class="stage"><ol>${r.books.map((id, i) => {
    const b = Store.B[id], f = Store.frac(id), n = Store.pagesRead(id);
    return `<li class="ls"><span class="tick">${UI.state(Store.done(id), f)}</span><button type="button" class="lk" data-toc="${id}"><span class="num">${i + 1}</span><span class="tt">${esc(b.title)}</span><span class="len">${n && f < 1 ? `<span class="num">${n}</span>/` : ''}${b.pages}页</span></button></li>`;
  }).join('')}</ol></section>`;

  const counts = () => {
    const c = {};
    for (const n of Store.live()) {
      c[n.on] = (c[n.on] || 0) + 1;
      if (Store.B[n.on]) { const i = Store.B[n.on].toc.findLastIndex(x => x[1] <= n.page); if (i >= 0) c[n.on + ':' + i] = (c[n.on + ':' + i] || 0) + 1; }
    }
    return c;
  };

  /** 在别处看过一部分：到第几集为止，一次标完。点之前写明会新标几个 */
  function many(id, to) {
    const video = !!Store.series[id], max = video ? Store.series[id].lessons.length : Store.B[id].pages, u = video ? '集' : '页';
    UI.sheet(`前面的都看过了`, `<p>在别处看过的，不用一${u}一${u}点。</p>
      <p class="range"><label for="mk">第1${u}到第</label><input id="mk" type="number" inputmode="numeric" min="1" max="${max}" value="${to}" autofocus><span>${u}，都标成看过</span></p>
      <p class="btns"><button type="button" class="b red" data-ok></button><button type="button" class="b" data-x>不标了</button></p>`, el => {
      const inp = $('#mk', el), ok = $('[data-ok]', el), n = () => clamp(Math.round(+inp.value) || 0, 0, max);
      const say = () => { const c = Store.upTo(id, n()).length; ok.textContent = c ? `标成看过，会新标${c}${u}` : '这些都标过了'; ok.disabled = !c; };
      inp.addEventListener('input', say); say();
      ok.onclick = () => { const c = Store.upTo(id, n()).length; Store.markUpTo(id, n()); UI.close(); UI.toast(`新标了${c}${u}`); };
    });
  }

  function pick() {
    const cur = Store.prefs.toc;
    UI.sheet('学习路线', `<ol class="route">${Store.C.route.map((r, i) => { const s = Store.routeStat(r); return `<li><button type="button" class="row${r.id === cur || r.books?.includes(cur) ? ' cur' : ''}" data-toc="${r.id}" data-x><span class="num">${i + 1}</span><b>${esc(r.t)}</b><span class="amt">${s.over ? '看完了' : s.n ? `<span class="num">${s.n}</span>/${s.of}${s.unit}` : s.of + s.unit}</span><span class="meter"><i style="width:${s.f * 100}%"></i></span></button></li>`; }).join('')}</ol>`);
  }

  function show(el, _, opt) {
    let id = _.id || Store.prefs.toc;
    if (!Store.C.route.some(x => x.id === id) && !Store.B[id]) id = Store.V;
    Store.setPref('toc', id);
    const r = Store.C.route.find(x => x.id === id) || Store.C.route.find(x => x.books?.includes(id)), vol = r.id !== id;
    const book = Store.B[id], video = Store.series[id], series = !!r.books && !vol;
    el.innerHTML = `<section class="toc scroll">${App.topbar()}<header class="th"><div class="tw">
        ${vol ? `<button type="button" class="up" data-toc="${r.id}">${UI.icon('left')}${esc(r.t)}</button>` : ''}
        <h1><button type="button" class="pick" aria-haspopup="dialog">${esc(book ? book.title : r.t)}${UI.icon('down')}</button></h1><p class="sum"></p></div>
        <div class="tools">${series ? '' : `<label class="find">${UI.icon('search')}<input id="toc-q" type="search" placeholder="${video ? '搜标题' : '搜章节名'}" autocomplete="off"></label><button type="button" class="b" data-many>前面的都看过了</button>`}</div></header>
      ${video ? `<div class="note"><p>${esc(video.note)}</p><button type="button" class="b" data-cur></button></div>` : ''}<div class="lists"></div></section>`;
    const sc = $('.toc', el), q = $('#toc-q', el);
    const draw = () => {
      const s = book ? { n: Store.done(id) ? book.pages : Store.pagesRead(id), of: book.pages, unit: '页' } : Store.routeStat(r), cur = Store.resume(), cnt = counts(), k = (q?.value || '').trim().toLowerCase();
      App.paint($('.sum', el), video ? `共${s.of}集，${UI.span(video.lessons.reduce((a, x) => a + x.d, 0))}。看过<span class="num">${s.n}</span>集。` : `共${s.of}页${r.books && !vol ? '，' + r.books.length + '本' : ''}。看过<span class="num">${s.n}</span>页。`);
      const j = $('[data-cur]', el); if (j) { j.hidden = Store.L[cur]?.in !== id; if (!j.hidden) App.paint(j, `跳到第${Store.L[cur].n}集${UI.icon('down')}`); }
      App.paint($('.lists', el), video ? lessons(video, k, cur, cnt) : series ? volumes(r) : chapters(id, k, cnt));
    };
    draw();
    q?.addEventListener('input', draw);
    $('.pick', el).onclick = pick;
    el.querySelector('[data-many]')?.addEventListener('click', () => many(id, video ? Math.max(1, Store.L[Store.resume()]?.in === id ? Store.L[Store.resume()].n - 1 : video.lessons.findLastIndex(x => Store.done(x.id)) + 1) : Math.max(1, Store.posOf(id) - 1)));
    $('.lists', el).addEventListener('click', e => {
      const t = e.target.closest('[data-tick]'); if (!t) return;
      const x = Store.L[t.dataset.tick], v = !Store.done(x.id); Store.setDone(x.id, v);
      const before = v ? Store.upTo(id, x.n).length : 0;
      UI.toast(`第${x.n}集标成${v ? '看过' : '没看'}了`, before ? { t: `前面还有${before}集没标`, do: () => many(id, x.n) } : null);
    });
    const see = x => { const row = x && $('#ls-' + x, el); if (row) sc.scrollTop = Math.max(0, row.offsetTop - sc.clientHeight * .4); return !!row; };
    el.querySelector('[data-cur]')?.addEventListener('click', () => { if (q.value) { q.value = ''; draw(); } see(Store.resume()); });
    if (!see(opt?.focus)) sc.scrollTop = keep[id] || 0;
    const off = Store.on(draw);
    return { leave() { keep[id] = sc.scrollTop; off(); } };
  }
  return { show, many };
})();
