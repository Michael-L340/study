/* 批注总览：全部批注和书签一次看完，点一条跳到原处，再回到刚才那条 */
const Notes = (() => {
  const S = { q: '', on: '', scroll: 0 };
  const pos = n => n.t !== undefined ? UI.clock(n.t) : `第${n.page}页`;
  const posHtml = n => n.t !== undefined ? UI.clock(n.t) : `<span>第</span>${n.page}<span>页</span>`;

  const noText = n => n.span ? '只划了线' : n.rect ? '只画了框，没写字' : '没写字';
  /** 一条。here：已经在这一集或这本书里，不用再写出处；here为'page'时就在这一页，框在眼前，不用再放小图 */
  function row(n, mini, here) {
    const nm = Store.name(n.on), mark = n.kind === 'mark';
    return `<li class="nr${mark ? ' mk' : ''}" data-note="${n.id}"><button type="button" class="nm" data-open><span class="np num">${posHtml(n)}</span><span class="nt">
      ${Merge.conflicts(n).length ? '<span class="two" data-both>另一台设备也改过，点开选一份</span>' : ''}${n.text ? `<b class="tx">${esc(n.text)}</b>` : mark ? `<b class="tx">${UI.icon('mark')}书签</b>` : `<b class="tx no">${noText(n)}</b>`}${n.quote ? `<q>${esc(Pick.brief(n, 24))}</q>` : ''}${n.rect && !n.quote && here !== 'page' ? `<span class="crop" data-crop="${esc(JSON.stringify([n.on, n.page, n.rect]))}"></span>` : ''}
      ${here ? '' : `<small>${mini || S.sort === 'time' ? esc(Store.isVideo(n.on) ? nm.s + '：' + nm.t : '《' + nm.t + '》') + '，' : ''}${UI.when(n.created)}</small>`}</span></button>
      ${mini ? '' : `<span class="nx"><button type="button" class="ib" data-edit aria-label="改这条">${UI.icon('pen')}</button><button type="button" class="ib" data-del aria-label="删这条">${UI.icon('trash')}</button></span>`}</li>`;
  }

  /* 框住的那块图：滚到哪条才画哪条 */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); cut(e.target); } }), { rootMargin: '300px' });
  /** 先把大小占好，图还没画也不会让后面的内容跳动 */
  const size = s => {
    const [id, , r] = JSON.parse(s.dataset.crop), w = r[2] * Pages.W, h = r[3] * Store.B[id].h;
    const max = Math.max(110, Math.min(s.parentElement.clientWidth || 140, 420)), k = Math.min(max / w, (s.closest('.cp') ? 110 : 210) / h, 1);
    s.style.width = w * k + 'px'; s.style.height = h * k + 'px'; s.dataset.k = k;
  };
  const cut = s => Pages.crop(s, JSON.parse(s.dataset.crop), +s.dataset.k);
  const crops = el => $$('.crop:empty', el).forEach(s => { size(s); io.observe(s); });

  const list = () => {
    const kind = Store.prefs.kind, q = S.q.trim().toLowerCase();
    let xs = kind === 'bin' ? Store.trash() : Store.live();
    if (kind === 'note' || kind === 'mark') xs = xs.filter(n => n.kind === kind);
    if (S.on) xs = xs.filter(n => n.on === S.on);
    if (q) xs = xs.filter(n => (n.text + n.quote + Store.name(n.on).t + Store.name(n.on).s).toLowerCase().includes(q));
    return kind === 'bin' ? xs : xs.sort(Store.prefs.sort === 'time' ? (a, b) => a.created < b.created ? 1 : -1 : Store.byPlace);
  };
  const body = xs => {
    if (!xs.length) return `<p class="none">${S.q ? '没有找到。换个词试试。' : Store.prefs.kind === 'bin' ? '回收站是空的。' : '这里还没有内容。看视频或看书时点「批注」或「书签」就会出现。'}</p>`;
    let g = '', out = '';
    S.sort = Store.prefs.sort;
    if (Store.prefs.kind === 'bin') return `<ul class="nlist bin">${xs.map(n => `<li class="nr" data-note="${n.id}"><div class="nm"><span class="np num">${posHtml(n)}</span><span class="nt"><b class="tx">${esc(n.text || (n.kind === 'mark' ? '书签' : noText(n)))}</b><small>${esc(Store.name(n.on).t)}，${UI.when(n.del.at)}删的</small></span></div><button type="button" class="b" data-back>找回来</button></li>`).join('')}</ul>`;
    for (const n of xs) {
      const k = S.sort === 'time' ? UI.when(n.created).replace(/\d+:\d+$/, '') : n.on;
      if (k !== g) { const nm = Store.name(n.on); out += `${g ? '</ul>' : ''}<h2>${S.sort === 'time' ? k : (Store.isVideo(n.on) ? `<span>${esc(nm.s)}</span>` : '') + esc(nm.t)}</h2><ul class="nlist">`; g = k; }
      out += row(n);
    }
    return out + '</ul>';
  };
  /** 电脑左栏：哪些集、哪些书有批注 */
  const sources = () => {
    const c = new Map(); for (const n of Store.live().sort(Store.byPlace)) c.set(n.on, (c.get(n.on) || 0) + 1);
    return `<h2>只看其中一份</h2><ol><li><button type="button" data-src="" class="${S.on ? '' : 'cur'}"><span class="tt">全部</span></button></li>${[...c].map(([id, n]) => `<li><button type="button" data-src="${id}" class="${S.on === id ? 'cur' : ''}"><span class="tt">${Store.isVideo(id) ? `<span class="num">${Store.L[id].n}</span>` : ''}${esc(Store.name(id).t)}</span><span class="num">${n}</span></button></li>`).join('')}</ol>`;
  };

  /** 全部批注写成一段普通文字，方便复制到别处 */
  const plain = () => {
    let g = '', out = '交易学习批注\n';
    for (const n of Store.live().sort(Store.byPlace)) {
      const nm = Store.name(n.on);
      if (n.on !== g) { out += `\n【${nm.s === '书' ? nm.t : nm.s + ' ' + nm.t}】\n`; g = n.on; }
      out += `${pos(n)} ${n.kind === 'mark' ? '（书签）' : ''}${n.text || ''}${n.quote ? `「${n.quote}」` : ''}\n`;
    }
    return out;
  };

  /** 改一条 */
  function edit(id) {
    const n = Store.note(id);
    UI.sheet('改这条', `<form class="cp">${n.quote ? `<p class="cq">${esc(Pick.brief(n))}</p>` : ''}<textarea id="ed" rows="5" autofocus aria-label="批注内容">${esc(n.text)}</textarea><p class="btns"><button class="b red">存下</button><button type="button" class="b" data-x>不改了</button>${n.span && $('.roll.flow') ? '<button type="button" class="b" data-respan>改选的范围</button>' : ''}</p></form>`, el => {
      const re = $('[data-respan]', el); if (re) re.onclick = () => { const t = $('#ed', el).value.trim(); UI.close(); if (t !== n.text) Store.editNote(id, { text: t }); dispatchEvent(new CustomEvent('study-respan', { detail: id })); };
      $('#ed', el).oninput = e => Store.setDraft({ id, edit: true, x: { on: n.on, text: e.target.value.trim() } });
      $('form', el).onsubmit = e => { e.preventDefault(); const t = $('#ed', el).value.trim(); UI.close(); if (!t && !n.rect && !n.span && !n.quote && n.kind !== 'mark') return del(id); if (t !== n.text) Store.editNote(id, { text: t, ...(t && n.kind === 'mark' ? { kind: 'note' } : {}) }); };
    }, () => Store.setDraft(null));
  }
  /** 两台设备改了同一条：两份都列出来，选一份 */
  function both(id) {
    const n = Store.note(id), xs = [Merge.versions(n)[0], ...Merge.conflicts(n)];
    UI.sheet('留哪一份', `<p class="hint">没选的那份会留在旧版本里，不会丢。</p><ul class="nlist">${xs.map(v => `<li class="nr"><div class="nm two-v"><b class="tx">${esc(v.text || '（没写字）')}</b><small>${esc(v.device || '')}，${UI.when(v.edited)}改的</small></div><button type="button" class="b" data-keep="${esc(v.rev)}">留这份</button></li>`).join('')}</ul>`, el => {
      el.addEventListener('click', e => { const k = e.target.closest('[data-keep]'); if (k) { UI.close(); Store.chooseNote(id, k.dataset.keep); UI.toast('好，留了这份'); } });
    });
  }
  const del = id => { Store.removeNote(id); UI.toast('删了，在回收站里', { t: '撤销', do: () => Store.restoreNote(id) }); };
  /** 列表上的点击，视频页、看书页、总览共用。open(id)由各页自己定 */
  const clicks = (el, open) => el.addEventListener('click', e => {
    const id = e.target.closest('[data-note]')?.dataset.note; if (!id) return;
    if (e.target.closest('[data-both]')) both(id); else if (e.target.closest('[data-edit]')) edit(id); else if (e.target.closest('[data-del]')) del(id);
    else if (e.target.closest('[data-back]')) { Store.restoreNote(id); UI.toast('找回来了'); }
    else if (e.target.closest('[data-open]')) open(id);
  });

  let cur;
  function show(el, _, opt) {
    const kinds = [['all', '全部'], ['note', '批注'], ['mark', '书签'], ['bin', '回收站']];
    if (opt.back === undefined) { S.on = ''; S.q = ''; }
    el.innerHTML = `<section class="notes scroll">${App.topbar()}<header class="th"><div class="tw"><h1>批注</h1><p class="sum"></p></div>
      <div class="tools"><label class="find">${UI.icon('search')}<input id="n-q" type="search" placeholder="搜批注里的字" autocomplete="off" value="${esc(S.q)}"></label><button type="button" class="b" data-copy>${UI.icon('copy')}复制全部</button></div>
      <div class="chips" role="group" aria-label="只看哪一类"></div></header><div class="lists"></div></section>`;
    const sc = $('.notes', el);
    const draw = () => {
      const xs = list(), all = Store.live(), n = { all: all.length, note: all.filter(x => x.kind === 'note').length, mark: all.filter(x => x.kind === 'mark').length, bin: Store.trash().length };
      App.paint($('.sum', el), `${S.on ? `只看${esc(Store.name(S.on).t)}，` : ''}共${xs.length}条${Store.prefs.kind === 'bin' ? '。点「找回来」就放回原处。' : `${Store.prefs.kind === 'all' ? '批注和书签' : ''}。点一条就跳到原处。`}`);
      App.paint($('.chips', el), kinds.map(([k, t]) => `<button type="button" data-kind="${k}" aria-pressed="${Store.prefs.kind === k}">${t}<span class="num">${n[k]}</span></button>`).join('') + `<button type="button" class="sort" data-sort>${Store.prefs.sort === 'time' ? '最近的在前' : '按学习路线排'}${UI.icon('down')}</button>`);
      App.paint($('.lists', el), body(xs)); crops(el);
    };
    cur = { draw, el };
    clicks($('.lists', el), id => { S.scroll = sc.scrollTop; const ids = list().map(n => n.id); App.startReview(ids, ids.indexOf(id), 'notes'); });
    $('#n-q', el).addEventListener('input', e => { S.q = e.target.value; draw(); });
    $('.chips', el).addEventListener('click', e => {
      const k = e.target.closest('[data-kind]')?.dataset.kind;
      if (k) Store.setPref('kind', k); else if (e.target.closest('[data-sort]')) Store.setPref('sort', Store.prefs.sort === 'time' ? 'route' : 'time'); else return;
      draw();
    });
    $('[data-copy]', el).onclick = () => navigator.clipboard.writeText(plain()).then(() => UI.toast('复制好了，可以粘贴到别处'), () => UI.toast('浏览器不让复制'));
    draw();
    if (opt.back !== undefined) {
      sc.scrollTop = S.scroll;
      const r = opt.back && $(`[data-note="${opt.back}"]`, el);
      if (r) { const a = r.getBoundingClientRect(), b = sc.getBoundingClientRect(); if (a.top < b.top + 60 || a.bottom > b.bottom - 20) r.scrollIntoView({ block: 'center' }); r.classList.add('lit'); }
    }
    const off = Store.on(draw);
    return { leave() { S.scroll = sc.scrollTop; cur = null; off(); } };
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-src]'); if (b && cur) { S.on = b.dataset.src; cur.draw(); $('.notes', cur.el).scrollTop = 0; App.chrome(); } });
  return { show, row, crops, sources, plain, edit, clicks, pos };
})();
