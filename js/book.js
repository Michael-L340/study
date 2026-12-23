/* 看书页：所有页连成一长条，一直往下滑。能放大缩小，能画框批注。
   两种看法：大字版把字抽出来重新排，字号随便调，图照原样留在字中间；原页就是书本来的样子。
   位置记成小数：13.42就是第13页往下42%，下次打开回到同一行。 */
const Book = (() => {
  const STAY = 10, GAP = 10, LINE = .28; // 停留几秒算看过；两页之间的缝；屏幕上哪一行算「正在看」
  const W = Pages.W;
  const SIZES = [15, 17, 19, 21, 23, 25, 28, 31, 35];
  /** 加粗和红字照原书留着 */
  const rich = t => esc(t).replace(/\x02(.)/g, (_, k) => `<b class="s${k}">`).replace(/\x03/g, '</b>');
  const bare = t => t.replace(/\x02.|\x03/g, '').replace(/[\x04-\x06]/g, ' ');
  const NU = /^(\x02.)?\s*([(（]?\d{1,2}[)）.、．](?!\d)|[①-⑳]|[(（]?[a-zA-Z][)）.](?=\s)|[一二三四五六七八九十]{1,3}、)/, same = t => t.replace(/[\s.．、·—\-:：]/g, '');

  function show(el, at, opt) {
    const id = at.id, b = Store.B[id], N = b.pages;
    let p = clamp(at.page, 1, N), z = 1, M = null, tops = [], wide = 0, off = null, gone = false, draw = null, lit = opt.note || '', hold = 0;
    let F = null, secs = [], fs = Store.prefs.fs; // F：大字版的内容，没有就是在看原页
    const leaves = new Map(), stay = {}, fixed = new Set();
    let look = !!opt.review;  // 从批注跳过来看一眼：不改学到的位置
    let lastSpot = 0, sizing = 0;
    el.innerHTML = `<section class="bp">
      <header class="vt"><button type="button" class="ib" data-back aria-label="返回">${UI.icon('left')}</button><p><b class="ch"></b><small class="wh"></small></p><button type="button" class="many" data-do="pop" hidden></button><button type="button" class="sw" data-do="look"></button><button type="button" class="ib" data-do="find" aria-label="目录、搜字、跳页">${UI.icon('search')}</button><button type="button" class="seen"></button></header>
      <div class="rvh"></div>
      <div class="desk"><div class="view scroll" tabindex="0" aria-label="书页"><p class="loading">正在打开……</p></div></div>
      <p class="stat"><span class="sc"></span><span class="num sn"></span></p>
      <div class="guide" hidden><p class="say"></p><p class="btns"><button type="button" class="b" data-do="whole">不画框，写整页</button><button type="button" class="b" data-do="stop">取消</button></p></div>
      <div class="ctl">
        <div class="track" role="slider" tabindex="0" aria-label="第几页" aria-valuemin="1" aria-valuemax="${N}"><i class="rail"></i><span class="read"></span><span class="ticks"></span><i class="knob"></i><span class="peek" hidden></span></div>
        <div class="line"><p class="time"><b class="num now"></b><span class="num all">${N}页</span></p>
          <div class="seg fit" role="group" aria-label="字的大小"><button type="button" data-do="look" class="lk2">大字版</button><button type="button" data-do="small">缩小</button><button type="button" data-do="large">放大</button></div>
          <div class="btns mine"><button type="button" class="b" data-do="mark">${UI.icon('mark')}<span></span></button><button type="button" class="b red" data-do="note">${UI.icon('pen')}<span class="nt2">画框批注</span></button></div></div>
      </div>
      <aside class="nb scroll"><header><h2>批注</h2><button type="button" class="ib" data-do="pop" aria-label="收起">${UI.icon('close')}</button></header><div class="compose"></div><div class="nl"></div></aside>
      <footer class="acts"><button type="button" data-do="find">${UI.icon('list')}<span>目录</span></button><button type="button" data-do="small"><b class="aa a1">字</b><span>小一点</span></button><button type="button" data-do="large"><b class="aa a2">字</b><span>大一点</span></button><button type="button" class="mine" data-do="mark">${UI.icon('mark')}<span></span></button><button type="button" class="mine" data-do="note">${UI.icon('pen')}<span>批注</span></button></footer>
    </section>`;
    const bp = $('.bp', el), view = $('.view', el), track = $('.track', el), host = $('.compose', el);
    let roll, nextBox;
    const slim = () => App.mode === 'phone' || App.mode === 'mid' || App.mode === 'land';
    const zoomKey = () => slim() ? 'zoom' : 'zoomD';
    /** 手机上把四周白边都裁掉；电脑上只裁上下，页和页接得紧 */
    const crop = i => slim() ? M.crop[i - 1] : [0, M.crop[i - 1][1], 1, M.crop[i - 1][3]];
    const isRead = i => { const x = Store.item(id)?.pages?.[i]; return x ? !!x[0] : Store.done(id); };

    /* ---------- 排版：先算好每页从哪开始，只画看得见的几页 ---------- */
    const H = i => (tops[i + 1] ?? 0) - tops[i] - GAP;
    const layout = () => {
      const cw = view.clientWidth; if (cw <= 0 || !M) return false;
      if (F) { // 大字版的高度由浏览器排好，量一遍就行
        roll.style.cssText = `--fs:${fs}px`; bp.classList.remove('big');
        tops = [0, ...secs.map(s => s.offsetTop)]; tops[N + 1] = roll.offsetHeight + GAP; return true;
      }
      const w = wide = (slim() ? cw : Math.min(cw - 40, 820)) * z; let y = slim() ? 0 : 16; tops = [0];
      for (let i = 1; i <= N; i++) { const c = crop(i); tops[i] = y; y += M.h[i - 1] * c[3] * w / (W * c[2]) + GAP; }
      tops[N + 1] = y;
      roll.style.height = y + 'px'; roll.style.width = Math.max(w, cw) + 'px';
      for (const [i, l] of leaves) place(i, l);
      bp.classList.toggle('big', w > cw + 2);
      return true;
    };
    const place = (i, l) => {
      const c = crop(i), k = wide / (W * c[2]), h = M.h[i - 1], tf = `scale(${k}) translate(${-c[0] * W}px,${-c[1] * h}px)`;
      l.style.cssText = `top:${tops[i]}px;left:${Math.max(0, (view.clientWidth - wide) / 2)}px;width:${wide}px;height:${H(i)}px`;
      const [pg, mk] = l.children; pg.style.cssText = `width:${W}px;height:${h}px;transform:${tf}`; mk.style.cssText = `width:${W}px;height:${h}px;transform:${tf};--k:${k}`;
    };
    /** 第几页在这个高度上 */
    const pageOn = y => { let a = 1, c = N; while (a < c) { const m = (a + c + 1) >> 1; if (tops[m] <= y) a = m; else c = m - 1; } return a; };
    const line = () => view.clientHeight * LINE;
    /** 大字版里的高度，换算成原页上的位置。两种看法、手机和电脑，都停在同一行 */
    const kids = i => secs[i - 1].querySelectorAll('[data-b]');
    const toPage = Y => {
      const i = pageOn(Y), y = Y - tops[i], c = crop(i); let k = null; for (const e of kids(i)) if (e.offsetTop <= y) k = e; else break;
      if (!k) return i; const r = F[i - 1][k.dataset.b][2]; return i + clamp((r[1] + clamp((y - k.offsetTop) / Math.max(1, k.offsetHeight), 0, 1) * r[3] - c[1]) / c[3], 0, .999);
    };
    const toFlow = s => {
      const i = clamp(Math.floor(s), 1, N), c = crop(i), y = c[1] + (s - i) * c[3], es = [...kids(i)]; if (s - i < .002 || !es.length) return tops[i];
      let k = es[0], d = 9; for (const e of es) { const r = F[i - 1][e.dataset.b][2], g = y < r[1] ? r[1] - y : y > r[1] + r[3] ? y - r[1] - r[3] : 0; if (g < d - 1e-6) { d = g; k = e; } }
      const r = F[i - 1][k.dataset.b][2]; return tops[i] + k.offsetTop + clamp((y - r[1]) / r[3], 0, 1) * k.offsetHeight;
    };
    const spot = (y = line()) => { const Y = view.scrollTop + y; if (F) return toPage(Y); const i = pageOn(Y); return i + clamp((Y - tops[i]) / Math.max(1, H(i)), 0, .999); };
    const toSpot = (s, y = line()) => { if (F) { view.scrollTop = toFlow(s) - y; return; } const i = clamp(Math.floor(s), 1, N); view.scrollTop = tops[i] + (s - i) * H(i) - y; };
    const atEnd = () => view.scrollTop + view.clientHeight >= view.scrollHeight - 6;
    /** 手机里没存的，等停下来还在眼前才去取，飞快滑过的不取 */
    const load = async (i, l) => {
      if (!await Pages.has(id, i)) { await new Promise(r => setTimeout(r, 180)); if (gone || leaves.get(i) !== l) return; }
      await Pages.url(id, i).then(u => { if (leaves.get(i) !== l) return; l.firstChild.innerHTML = `<img src="${u}" alt="第${i}页" draggable="false">`; l.classList.remove('wait', 'miss'); }, e => { if (leaves.get(i) === l) { l.classList.add('miss'); l.dataset.say = e.status === 0 ? '这一页还没存进这台设备，联网后再看' : '这一页没取到，点一下再试'; } });
    };
    const render = () => {
      if (!tops.length) return; const v = view.clientHeight, a = pageOn(view.scrollTop - v), c = pageOn(view.scrollTop + v * 2.2);
      if (F) { for (const i of near) if (i < a || i > c) { near.delete(i); $$('figure', secs[i - 1]).forEach(f => { f.innerHTML = ''; }); } for (let i = a; i <= c; i++) if (!near.has(i)) { near.add(i); figs(i); } return; }
      for (const [i, l] of leaves) if ((i < a || i > c) && i !== draw?.p) { l.remove(); leaves.delete(i); }
      for (let i = a; i <= c; i++) if (!leaves.has(i)) {
        const l = document.createElement('div'); l.className = 'leaf wait'; l.dataset.p = i;
        l.innerHTML = `<div class="pg"></div><svg class="marks" viewBox="0 0 ${W} ${M.h[i - 1]}"></svg><svg class="rib" viewBox="0 0 24 40" hidden><path d="M2 0h20v38L12 28 2 38z"/></svg>`;
        leaves.set(i, l); place(i, l); roll.append(l); frames(i, l); load(i, l);
      }
    };

    /* ---------- 大字版 ---------- */
    const near = new Set();
    const block = ([k, t, r, d], j) => k === 'i' ? `<figure data-b="${j}"${r[2] > .38 ? ' class="full"' : ` style="width:min(${Math.round(r[2] * 260)}%,${Math.round(r[2] * 1050)}px)"`}></figure>`
      : k === 'h' ? `<h3 data-b="${j}" class="h${d}">${rich(t)}</h3>` : k === 'j' ? `<i class="jn" data-b="${j}"></i>` : k === 't' ? table(t, d, j) : k === 'o' ? tocRow(t, j)
      : `<p data-b="${j}"${k === 'l' ? ` class="li" style="--d:${d}"` : k === 'c' ? ' class="cap"' : NU.test(t) ? ' class="nu"' : ''}>${rich(t)}</p>`;
    const jump = new Map(b.toc.map(x => [same(x[0]), x[1]]));
    /** 表格：字跟着一起变大。格子多的可以左右滑 */
    const table = (t, d, j) => `<div class="tb${d > 3 ? ' wide' : ''}" data-b="${j}"><table>${t.split('\x04').map(l => `<tr>${l.split('\x05').map(c => `<td>${rich(c).replace(/\x06/g, '<br>')}</td>`).join('')}</tr>`).join('')}</table></div>`;
    const tocRow = (t, j) => { const [a, n] = t.split('\x05'), g = jump.get(same(bare(a))); return `<p data-b="${j}" class="toc"${g ? ` data-hop="${g}"` : ''}><span>${rich(a)}</span><b class="num">${esc(n || '')}</b></p>`; };
    const sheetOf = () => F.map((bs, i) => `<section class="fp" data-p="${i + 1}">${bs.map(block).join('')}</section>`).join('');
    /** 这一页的图：从原页上照位置截出来 */
    const cutout = (u, r) => `<img src="${u}" alt="" draggable="false" style="width:${100 / r[2]}%;left:${-r[0] / r[2] * 100}%;top:${-r[1] / r[3] * 100}%">`;
    const figs = async i => {
      const fs = $$('figure', secs[i - 1]); if (!fs.length) return;
      if (!await Pages.has(id, i)) { await new Promise(r => setTimeout(r, 180)); if (gone || !near.has(i)) return; }
      await Pages.url(id, i).then(u => { if (near.has(i)) fs.forEach(f => { f.classList.remove('miss'); f.innerHTML = cutout(u, F[i - 1][f.dataset.b][2]); }); }, () => fs.forEach(f => { f.classList.add('miss'); f.textContent = '图没取到，点一下再试'; }));
    };
    /** 批注在原页上的框，落在大字版的哪几块上 */
    const under = (i, r) => (F?.[i - 1] || []).flatMap(([, , b], j) => { const w = Math.min(r[0] + r[2], b[0] + b[2]) - Math.max(r[0], b[0]), h = Math.min(r[1] + r[3], b[1] + b[3]) - Math.max(r[1], b[1]); return w > 0 && h > 0 && w * h > .4 * Math.min(r[2] * r[3], b[2] * b[3]) ? [j] : []; });
    const at2 = (i, j) => $(`[data-b="${j}"]`, secs[i - 1]);
    const real = (i, j) => { while (F[i - 1][j]?.[0] === 'j' || j < 0) { do { if (--j < 0) { if (--i < 1) return null; j = F[i - 1].length; } } while (j === F[i - 1].length || !'plj'.includes(F[i - 1][j][0])); } return at2(i, j); };
    const inks = () => {
      $$('.hit,.aim', roll).forEach(e => { e.classList.remove('hit', 'aim', 'lit'); delete e.dataset.frame; }); $$('.flag', roll).forEach(e => e.classList.remove('flag'));
      for (const n of Store.notesOn(id)) { if (n.kind === 'mark') secs[n.page - 1]?.classList.add('flag'); if (n.rect) for (const j of under(n.page, n.rect)) { const e = real(n.page, j); if (!e) continue; e.classList.add('hit'); e.classList.toggle('lit', n.id === lit); e.dataset.frame = n.id; } }
      if (draw?.r) for (const j of under(draw.p, draw.r)) real(draw.p, j)?.classList.add('aim');
    };
    /** 点图放大：左右上下拖着看，两根手指再放大 */
    const enlarge = async (i, j) => {
      const r = F[i - 1][j][2], as = r[2] * W / (r[3] * M.h[i - 1]), z = document.createElement('div'); let w, g = null, tp = 0;
      z.className = 'zoomer'; z.innerHTML = `<div class="zv"><div class="zi"></div></div><p class="btns"><button type="button" class="b" data-z="page">看这一页的原样</button><button type="button" class="b red" data-z="x">关闭</button></p>`; bp.append(z);
      const v = $('.zv', z), p2 = $('.zi', z), fit = () => Math.min(v.clientWidth, v.clientHeight * as), size = (nw, x = v.clientWidth / 2, y = v.clientHeight / 2) => { const fx = (v.scrollLeft + x) / p2.offsetWidth, fy = (v.scrollTop + y) / p2.offsetHeight; w = clamp(nw, fit() * .9, fit() * 6); p2.style.cssText = `width:${w}px;height:${w / as}px`; v.scrollLeft = fx * w - x; v.scrollTop = fy * w / as - y; };
      p2.style.cssText = `width:${v.clientWidth}px;height:${v.clientWidth / as}px`; const first = clamp(Math.max(v.clientHeight * .78 * as, fit() * 1.6), fit(), v.clientWidth * 2.2); size(first); v.scrollLeft = 0;
      p2.innerHTML = cutout(await Pages.url(id, i), r);
      const d = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), m = t => { const q = v.getBoundingClientRect(); return [(t[0].clientX + t[1].clientX) / 2 - q.left, (t[0].clientY + t[1].clientY) / 2 - q.top]; };
      v.addEventListener('touchstart', e => { if (e.touches.length === 2) g = { d: d(e.touches), w }; }, { passive: true });
      v.addEventListener('touchmove', e => { if (g && e.touches.length === 2) { e.preventDefault(); size(g.w * d(e.touches) / g.d, ...m(e.touches)); } }, { passive: false });
      v.addEventListener('touchend', e => { if (e.touches.length < 2) g = null; });
      v.addEventListener('click', e => { const q = v.getBoundingClientRect(); if (Date.now() - tp < 320) { size(w > fit() * 1.1 ? fit() : fit() * 2.4, e.clientX - q.left, e.clientY - q.top); tp = 0; } else tp = Date.now(); });
      z.addEventListener('click', e => { const k = e.target.closest('[data-z]')?.dataset.z; if (!k) return; e.stopPropagation(); z.remove(); if (k === 'page') { Store.setPref(bigKey(), false); enter(i + clamp((r[1] - crop(i)[1]) / crop(i)[3], 0, .99)); } });
    };
    const bigKey = () => slim() ? 'big' : 'bigD';
    /** 大字版和原页来回切，停在同一行 */
    /** 动手改大小之前，先记准眼前是哪一行 */
    const here = () => { if (tops.length && Date.now() >= sizing) { const s = spot(); lastSpot = Math.floor(s) === p || Date.now() >= hold ? s : p; } return lastSpot || p; };
    const turn = v => { const s = here(); Store.setPref(bigKey(), v); enter(s); };
    /** 调字号：眼前这几页马上变，停手以后再把整本排一遍，书再厚也不卡 */
    let slow = 0;
    const setSize = v => {
      v = clamp(Math.round(v), SIZES[0], SIZES.at(-1)); if (v === fs || !F) return; here(); const y0 = view.getBoundingClientRect().top + line(); let e = null;
      for (const i of near) for (const x of kids(i)) { const q = x.getBoundingClientRect(); if (q.height && q.top <= y0 && (!e || q.top > e.t)) e = { x, t: q.top, f: (y0 - q.top) / q.height }; }
      fs = v; sizing = Date.now() + 600; hold = sizing; for (const i of near) secs[i - 1].style.fontSize = fs + 'px';
      if (e) { const q = e.x.getBoundingClientRect(); view.scrollTop += q.top + Math.min(e.f, 1) * q.height - y0; }
      Store.setPref('fs', fs); clearTimeout(slow); slow = setTimeout(() => { if (gone || !F) return; for (const x of secs) if (x.style.fontSize) x.style.fontSize = ''; relay(); }, 320);
    };
    const resize = d => { const v = d > 0 ? SIZES.find(v => v > fs) : SIZES.findLast(v => v < fs); if (v) setSize(v); else UI.toast(d > 0 ? '已经是最大了' : '已经是最小了'); };
    const sizes = () => {
      const has = !!b.fv; for (const l of [$('.lk2', el), $('.sw', el)]) { l.textContent = F ? '看原页' : '大字版'; l.hidden = !has; } $('.nt2', el).textContent = F ? '批注' : '画框批注';
    };

    /* ---------- 滑动 ---------- */
    let raf = 0, settle, barAt = 0;
    const bars = v => { if (!slim()) v = true; bp.classList.toggle('bare', !v); barAt = view.scrollTop; };
    const count = () => { if (look || !tops.length) return; const s = atEnd() ? N + .999 : spot(); Store.setPos(id, Math.floor(s) === p ? Math.round(s * 1000) / 1000 : p); };
    const moved = () => {
      raf = 0; if (gone || !tops.length) return; render(); if (Date.now() < Math.max(sizing, hold)) barAt = view.scrollTop; else if (slim() && !bp.classList.contains('bare') && Math.abs(view.scrollTop - barAt) > 60) bars(false);
      if (Date.now() < sizing) return;
      const n = Date.now() < hold ? p : atEnd() ? N : pageOn(view.scrollTop + line());
      if (n !== p) { p = n; paint(); }
      const s = spot(); lastSpot = Math.floor(s) === p ? s : p;
      clearTimeout(settle); settle = setTimeout(() => { if (gone) return; count(); App.move(`${id}-p${p}`); Pages.ahead(id, p); }, 450);
    };
    view.addEventListener('scroll', () => { raf ||= requestAnimationFrame(moved); }, { passive: true });
    for (const t of ['wheel', 'touchstart', 'pointerdown']) view.addEventListener(t, () => { hold = 0; }, { passive: true });
    /** 跳到第n页的开头 */
    const goPage = n => { n = clamp(n, 1, N); p = n; hold = Date.now() + 400; view.scrollTop = Math.max(0, tops[n] - (!slim() ? 12 : bp.classList.contains('bare') ? 0 : $('.vt', el).offsetHeight + 8)); render(); paint(); moved(); };
    /** 放大到nz倍，手指底下的那一点不动 */
    const zoom = (nz, x = view.clientWidth / 2, y = line()) => {
      nz = slim() ? clamp(nz, 1, 4) : clamp(nz, .5, 2.2); const s = spot(y), fx = (view.scrollLeft + x) / roll.offsetWidth; hold = Date.now() + 300;
      z = nz; layout(); toSpot(s, y); view.scrollLeft = fx * roll.offsetWidth - x; render(); Store.setPref(zoomKey(), z);
    };
    const inView = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * view.clientWidth, (e.clientY - r.top) / r.height * view.clientHeight]; };

    /* ---------- 批注和书签 ---------- */
    const on = i => Store.notesOn(id).filter(n => n.page === i);
    const box = (r, i, s) => UI.box(r[0] * W, r[1] * M.h[i - 1], r[2] * W, r[3] * M.h[i - 1], s);
    const seedOf = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 997; return h; };
    const frames = (i, l) => {
      const h = M.h[i - 1], xs = on(i);
      App.paint(l.children[1], xs.filter(n => n.rect).sort((a, b) => b.rect[2] * b.rect[3] - a.rect[2] * a.rect[3]).map(n => `<g data-frame="${n.id}" class="${n.id === lit ? 'lit' : ''}"><rect x="${n.rect[0] * W}" y="${n.rect[1] * h}" width="${n.rect[2] * W}" height="${n.rect[3] * h}"/><path d="${box(n.rect, i, seedOf(n.id))}"/></g>`).join('') + (draw?.r && draw.p === i ? `<path class="now" d="${box(draw.r, i, 3)}"/>` : ''));
      l.children[2].toggleAttribute('hidden', !xs.some(n => n.kind === 'mark'));
    };
    const paint = () => {
      if (!M || !roll) return; if (F) inks();
      const c = Store.chapterAt(id, p), ns = Store.notesOn(id), mine = ns.filter(n => n.page === p), flag = mine.some(n => n.kind === 'mark');
      App.paint($('.ch', el), esc(c?.[0] || b.title));
      App.paint($('.wh', el), `第<span class="num">${p}</span>页，${esc((b.series || '') + b.title)}`);
      App.paint($('.sc', el), esc(c?.[0] || b.title)); App.paint($('.sn', el), `${p}/${N}`); App.paint($('.now', el), String(p)); track.style.setProperty('--f', N > 1 ? (p - 1) / (N - 1) : 0); track.setAttribute('aria-valuenow', p); track.setAttribute('aria-valuetext', `第${p}页`);
      seen();
      for (const [i, l] of leaves) frames(i, l);
      $$('[data-do=mark]', el).forEach(x => { x.setAttribute('aria-pressed', flag); $('span', x).textContent = flag ? '有书签' : '书签'; });
      const m = $('.many', el); m.hidden = !mine.length; App.paint(m, `${UI.icon('pen')}${mine.length}条`); m.setAttribute('aria-label', `这一页有${mine.length}条批注和书签，点开看`);
      const list = (xs, w) => `<ul class="nlist">${xs.map(n => Notes.row(n, false, w)).join('')}</ul>`, rest = ns.filter(n => n.page !== p);
      App.paint($('.nl', el), (mine.length ? `<h3>第${p}页</h3>${list(mine, 'page')}` : `<p class="none">这一页还没有批注。${F ? '点「批注」，再点一段字或一张图就能写。' : '点「画框批注」，在页上拖一个框就能写。'}</p>`) + (rest.length ? `<h3>这本书的其他地方</h3>${list(rest, true)}` : ''));
      $$('.nl .lit', el).forEach(r => r.classList.remove('lit')); if (lit) $(`.nl [data-note="${lit}"]`, el)?.classList.add('lit');
      Notes.crops($('.nl', el));
      App.paint($('.ticks', el), ns.map(n => `<i class="${n.kind}" style="left:${N > 1 ? (n.page - 1) / (N - 1) * 100 : 0}%"></i>`).join(''));
      App.paint($('.read', el), runs());
      ending();
    };
    /** 看过的页在进度条上涂黑，一段一段的 */
    const runs = () => {
      let out = '', a = 0;
      for (let i = 1; i <= N + 1; i++) { const r = i <= N && isRead(i); if (r && !a) a = i; if (!r && a) { out += `<i style="left:${(a - 1) / N * 100}%;width:${(i - a) / N * 100}%"></i>`; a = 0; } }
      return out;
    };
    const seen = () => { const r = isRead(p); App.paint($('.seen', el), `${UI.state(r, (stay[p] || 0) / STAY)}<span>${r ? '看过' : '没看'}</span>`); $('.seen', el).setAttribute('aria-pressed', r); };
    const mark = () => {
      const n = on(p).find(x => x.kind === 'mark');
      if (n) { Store.removeNote(n.id); UI.toast('书签拿掉了', { t: '撤销', do: () => Store.restoreNote(n.id) }); }
      else { const i = Store.addNote({ on: id, kind: 'mark', page: p, text: '', quote: '' }); UI.toast(`第${p}页加了书签`, { t: '撤销', do: () => Store.removeNote(i) }); }
    };

    /* ---------- 画框 ---------- */
    const start = () => { if (!M) return; if (bp.classList.contains('writing')) return $('textarea', host).focus(); draw = { r: null, pick: !!F }; bp.classList.add('drawing'); bp.classList.toggle('picking', !!F); bp.classList.remove('pop'); $('.guide .say', el).textContent = F ? '点一段字或一张图，在那里写批注' : '在页上拖一个框，框住想写的地方'; $('.guide', el).hidden = false; };
    const stop = () => { draw = null; bp.classList.remove('drawing', 'picking'); $('.guide', el).hidden = true; paint(); };
    const where = e => { const [fx, fy] = UI.at(e, leaves.get(draw.p) || view), c = crop(draw.p); return [c[0] + fx * c[2], c[1] + fy * c[3]]; };
    const pull = e => {
      draw.e = e; const a = draw.from, c = where(e);
      draw.r = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.abs(a[0] - c[0]), Math.abs(a[1] - c[1])].map(v => Math.round(v * 1e4) / 1e4);
      const l = leaves.get(draw.p); if (l) frames(draw.p, l);
    };
    /** 拖到上下边缘时自动滚，长的框也能画完 */
    const edge = () => {
      if (!draw?.from) return; const r = view.getBoundingClientRect(), y = draw.e.clientY, d = y > r.bottom - 34 ? 7 : y < r.top + 34 ? -7 : 0;
      // 滚到这一页的边就停，不跑到别的页去
      const left = d > 0 ? tops[draw.p] + H(draw.p) + 40 - view.scrollTop - view.clientHeight : view.scrollTop - tops[draw.p] + 40;
      if (d && draw.r && left > 0) { view.scrollTop += d; pull(draw.e); } requestAnimationFrame(edge);
    };
    view.addEventListener('pointerdown', e => {
      const l = e.target.closest?.('.leaf'); if (!draw || bp.classList.contains('writing') || e.button || !l) return; e.preventDefault();
      try { view.setPointerCapture(e.pointerId); } catch { /* 抓不住也能画 */ }
      draw.p = +l.dataset.p; draw.from = where(e); draw.e = e; requestAnimationFrame(edge);
    });
    view.addEventListener('pointermove', e => { if (draw?.from) pull(e); });
    const lift = () => { if (!draw?.from) return; const r = draw.r; draw.from = null; if (!r || r[2] < .03 || r[3] < .012) { draw.r = null; paint(); return; } write(r, draw.p); };
    view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', () => { if (draw?.from) { draw.from = null; draw.r = null; paint(); } });

    function write(r, i = p, quote = '') {
      bp.classList.remove('drawing', 'picking'); $('.guide', el).hidden = true; draw = { r, p: i }; bp.classList.add('writing'); paint(); const key = Store.newId();
      host.innerHTML = `<form class="cp">${quote ? `<p class="cq">${esc(quote)}</p>` : r ? `<span class="crop" data-crop="${esc(JSON.stringify([id, i, r]))}"></span>` : `<p class="cq">第${i}页，整页</p>`}<textarea rows="4" placeholder="写下你的想法" aria-label="批注内容"></textarea><p class="btns"><button class="b red">存下</button><button type="button" class="b" data-no>不写了</button></p></form>`;
      Notes.crops(host); const box = $('textarea', host), x = () => ({ on: id, kind: 'note', page: i, ...(r ? { rect: r } : {}), text: box.value.trim(), quote }); box.focus({ preventScroll: true });
      box.oninput = () => Store.setDraft({ id: key, x: x() });
      $('[data-no]', host).onclick = endWrite;
      $('form', host).onsubmit = e => {
        e.preventDefault(); const text = box.value.trim();
        if (!text && !r) { endWrite(); return; }
        lit = Store.addNote(x(), key); endWrite(); UI.toast(text ? '批注存好了' : '框存好了，以后可以再补字');
      };
      box.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('form', host).requestSubmit(); if (e.key === 'Escape') { e.stopPropagation(); endWrite(); } };
    }
    const endWrite = () => { Store.setDraft(null); host.innerHTML = ''; draw = null; bp.classList.remove('writing'); paint(); };
    /** 离开前，写到一半的先存下 */
    const saveWrite = () => { if (!bp.classList.contains('writing')) return; if ($('textarea', host).value.trim()) $('form', host).requestSubmit(); else endWrite(); };
    // 藏着的时候量不出小图该多宽，打开时重新量
    const pop = v => { bp.classList.toggle('pop', v); $('#toast').innerHTML = ''; $$('.nl .crop', el).forEach(s => { s.innerHTML = ''; }); Notes.crops($('.nl', el)); };
    Notes.clicks($('.nl', el), n => { lit = n; bp.classList.remove('pop'); reveal(Store.note(n)); paint(); });
    /** 把这条批注滚到看得见的地方 */
    const reveal = n => {
      if (!n || !tops.length) return; if (!n.rect) return goPage(n.page);
      if (F) { const e = real(n.page, under(n.page, n.rect)[0] ?? 0); p = n.page; hold = Date.now() + 400; view.scrollTop = (e ? tops[+e.closest('.fp').dataset.p] + e.offsetTop : tops[p]) - Math.min(90, view.clientHeight * .15); render(); paint(); moved(); return; }
      const c = crop(n.page), [x, y, w] = n.rect; p = n.page; hold = Date.now() + 400;
      view.scrollTop = tops[p] + (y - c[1]) / c[3] * H(p) - Math.min(90, view.clientHeight * .15); view.scrollLeft = (x + w / 2 - c[0]) / c[2] * wide - view.clientWidth / 2;
      render(); paint(); moved();
    };

    /* ---------- 手势：双击和双指放大，点框看批注 ---------- */
    let s = null, tap = null, pinch = null, ft, quiet = 0; // 单击框要等一下，免得抢了双击放大
    view.addEventListener('click', e => {
      if (draw?.pick && !draw.r) { const x = e.target.closest('[data-b]'); if (x) { const i = +x.closest('.fp').dataset.p, [k, t, r] = F[i - 1][x.dataset.b]; write(r, i, k === 'i' ? '' : bare(t).slice(0, 80)); } return; }
      if (draw || Date.now() - quiet < 400) return;
      if (bp.classList.contains('pop') && slim()) { pop(false); return; } const go = e.target.closest('[data-hop]'); if (go) return goPage(+go.dataset.hop);
      if (F) { const f = e.target.closest('figure'); if (f && !f.dataset.frame) { const i = +f.closest('.fp').dataset.p; return f.classList.contains('miss') ? figs(i) : enlarge(i, f.dataset.b); } if (!getSelection().isCollapsed) return; }
      const l = e.target.closest('.leaf.miss'); if (l) { l.classList.remove('miss'); return load(+l.dataset.p, l); }
      const g = e.target.closest('[data-frame]'); if (!g) { if (!slim()) return; if (F) return bars(bp.classList.contains('bare')); clearTimeout(ft); ft = setTimeout(() => bars(bp.classList.contains('bare')), 330); return; } const n = g.dataset.frame; clearTimeout(ft);
      ft = setTimeout(() => { lit = n; const i = Store.note(n)?.page; if (i && i !== p) { p = i; hold = Date.now() + 1e9; } paint(); if (App.mode !== 'wide') pop(true); $('.nl .lit', el)?.scrollIntoView({ block: 'nearest' }); }, 330);
    });
    view.addEventListener('pointerdown', e => { if (F || e.pointerType === 'mouse' || draw || !e.isPrimary) return; s = { x: e.clientX, y: e.clientY, t: Date.now() }; });
    view.addEventListener('pointercancel', () => { s = null; });
    view.addEventListener('pointerup', e => {
      if (!s || !e.isPrimary || pinch) return; const q = s; s = null;
      if (Math.hypot(e.clientX - q.x, e.clientY - q.y) > 10 || Date.now() - q.t > 260) return;
      if (tap && Date.now() - tap.t < 320 && Math.hypot(tap.x - e.clientX, tap.y - e.clientY) < 30) { tap = null; clearTimeout(ft); quiet = Date.now(); zoom(z > 1.02 ? 1 : 2, ...inView(e)); } else tap = { t: Date.now(), x: e.clientX, y: e.clientY };
    });
    view.addEventListener('dblclick', e => { if (!F && !draw && matchMedia('(hover:hover)').matches) { clearTimeout(ft); quiet = Date.now(); zoom(z > 1.02 ? 1 : 1.5, ...inView(e)); } });
    const gap = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), mid = t => inView({ clientX: (t[0].clientX + t[1].clientX) / 2, clientY: (t[0].clientY + t[1].clientY) / 2 });
    view.addEventListener('touchstart', e => { if (e.touches.length === 2 && !draw) pinch = { d: gap(e.touches), z, fs }; }, { passive: true });
    view.addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) { e.preventDefault(); if (F) { setSize(pinch.fs * gap(e.touches) / pinch.d); return; } zoom(pinch.z * gap(e.touches) / pinch.d, ...mid(e.touches)); } }, { passive: false });
    view.addEventListener('touchend', e => { if (pinch && e.touches.length < 2) { pinch = null; if (F) return; if (slim() && z < 1.08) zoom(1); } });

    /* ---------- 进度条、目录、搜字 ---------- */
    const pageAt = f => clamp(Math.round(f * (N - 1)) + 1, 1, N);
    UI.track(track, {
      peek: f => { const n = pageAt(f); return `<b class="num">${n}</b>${esc(Store.chapterAt(id, n)?.[0] || '')}`; },
      drag: f => track.style.setProperty('--f', f === null ? (p - 1) / Math.max(1, N - 1) : f),
      drop: f => M && goPage(pageAt(f)),
      step: d => M && goPage(p + d), end: v => M && goPage(v ? N : 1),
    });
    function find() {
      if (!M) return;
      UI.sheet(b.title, `<div class="bf"><label class="find">${UI.icon('search')}<input id="bk-q" type="search" placeholder="搜书里的字，比如「止损」" autocomplete="off"></label>
        <form class="range"><label for="bk-p">到第</label><input id="bk-p" type="number" inputmode="numeric" min="1" max="${N}" value="${p}"><span>页，共${N}页</span><button class="b">跳过去</button></form></div><div class="res"></div>`, box => {
        const q = $('#bk-q', box), res = $('.res', box), c = Store.chapterAt(id, p); let t, turn = 0;
        const list = async () => {
          const w = q.value.trim(), me = ++turn;
          if (!w) { res.innerHTML = `<ol class="tl">${b.toc.map(x => `<li><button type="button" class="lv${Math.min(3, x[2] || 1)}${x === c ? ' cur' : ''}" data-p="${x[1]}"><span class="tt">${esc(x[0])}</span><span class="num">${x[1]}</span></button></li>`).join('')}</ol>`; const y = $('.cur', res); if (y) box.scrollTop = Math.max(0, y.offsetTop - 180); return; }
          let all; res.innerHTML = '<p class="none">正在找……</p>';
          try { all = await Pages.text(id); } catch { if (me === turn) res.innerHTML = '<p class="none">这本书的文字还没存进这台设备，联网后再搜。</p>'; return; }
          if (me !== turn) return;
          const low = w.toLowerCase(), hit = []; let n = 0;
          for (const [i, s] of all) { const j = s.toLowerCase().indexOf(low); if (j < 0) continue; n++; if (hit.length < 80) hit.push([i, s.slice(Math.max(0, j - 16), j), s.substr(j, w.length), s.slice(j + w.length, j + w.length + 34)]); }
          res.innerHTML = n ? `<p class="hint">有${n}页提到${n > 80 ? '，先列80页' : ''}。</p><ol class="tl">${hit.map(h => `<li><button type="button" data-p="${h[0]}"><span class="tt">${esc(h[1])}<mark>${esc(h[2])}</mark>${esc(h[3])}</span><span class="num">${h[0]}</span></button></li>`).join('')}</ol>` : '<p class="none">没有找到。换个词试试。</p>';
        };
        q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(list, 200); });
        res.addEventListener('click', e => { const x = e.target.closest('[data-p]'); if (x) { UI.close(); goPage(+x.dataset.p); } });
        $('form', box).onsubmit = e => { e.preventDefault(); const n = +$('#bk-p', box).value; UI.close(); if (n) goPage(n); };
        list();
      });
    }

    /* ---------- 看完：这一条在最后一页下面，滑到底就看见 ---------- */
    function ending() {
      const n = Store.nextTodo(id), over = Store.done(id), miss = over ? 0 : N - Store.pagesRead(id) - (p === N && !isRead(N) ? 1 : 0);
      App.paint(nextBox, `<p>${over ? '这本看完了。<button type="button" class="undone" data-do="unover">改成没看完</button>' : '翻到最后了。'}${miss > 0 ? `<span>还有${miss}页没看。</span>` : ''}</p>${n && n !== id ? `<button type="button" class="b red" data-do="over">${over ? '' : '看完了，'}接着看${Store.isVideo(n) ? Store.name(n).s : '《' + esc(Store.name(n).t) + '》'}</button>` : over ? '<p>全部看完了。</p>' : '<button type="button" class="b red" data-do="over">看完了</button>'}`);
    }
    const over = () => { const fresh = !Store.done(id); if (fresh) Store.setDone(id, true); const n = Store.nextTodo(id); App.go(!n ? 'home' : Store.isVideo(n) ? n : `${n}-p${Store.posOf(n)}`); if (fresh) UI.toast('这本标成看完了', { t: '撤销', do: () => Store.setDone(id, false) }); };

    const act = { find, mark, note: start, whole: () => write(null), stop, pop: () => pop(), over, unover: () => Store.setDone(id, false), small: () => F ? resize(-1) : (zoom(z / 1.15), sizes()), large: () => F ? resize(1) : (zoom(z * 1.15), sizes()), look: () => turn(!F), tobig: () => F || turn(true) };
    bp.addEventListener('click', e => {
      const x = e.target.closest('[data-do],[data-back],.seen'); if (!x) return;
      if (x.dataset.do) act[x.dataset.do]();
      else if (x.classList.contains('seen')) { fixed.add(p); stay[p] = 0; Store.setPages(id, p, p, !isRead(p)); }
      else if (!x.closest('[data-note]')) App.back();
    });

    // 一页累计停留10秒算看过；自己点过看过没看过的页，这次打开就不再自动改
    const timer = setInterval(() => {
      if (!M || !tops.length || document.hidden || draw || !$('#sheet').hidden) return;
      // 横的页一屏能看见好几页，整页都露出来的一起算
      const a = view.scrollTop, b = a + view.clientHeight, xs = new Set([p]); for (const i of leaves.keys()) if (tops[i] >= a - 4 && tops[i] + H(i) <= b + 4) xs.add(i);
      if (F) for (let i = p + 1; i <= N && tops[i + 1] - tops[i] < 30; i++) xs.add(i);
      for (const i of xs) { if (fixed.has(i) || isRead(i)) continue; stay[i] = (stay[i] || 0) + 1; if (stay[i] >= STAY) Store.setPages(id, i, i, 1); }
      seen();
    }, 1000);

    /* ---------- 打开 ---------- */
    const enter = async (back = 0) => {
      const f = Store.prefs[bigKey()] && b.fv ? await Pages.flow(id).catch(() => (UI.toast('大字版没取到，先看原页'), null)) : null;
      if (gone) return; F = f; leaves.clear(); near.clear(); tops = []; if (back) p = clamp(Math.floor(back), 1, N);
      view.innerHTML = `<div class="roll${F ? ' flow' : ''}"${b.lang === 'en' ? ' lang="en"' : ''}${F ? ` style="--fs:${fs}px"` : ''}>${F ? sheetOf() : ''}</div><div class="nextup"></div>`; roll = $('.roll', view); nextBox = $('.nextup', view); secs = F ? [...roll.children] : [];
      F?.forEach((bs, i) => bs.forEach((x, j) => { if (x[0] === 'i') at2(i + 1, j).style.aspectRatio = x[2][2] * W / (x[2][3] * M.h[i]); }));
      z = Store.prefs[zoomKey()] || 1; ending(); layout(); sizes();
      const s = back || Store.spotOf(id); hold = Date.now() + 400; if (back) { toSpot(s); render(); paint(); moved(); return; }
      if (opt.note && Store.note(opt.note)) { reveal(Store.note(opt.note)); return; }
      if (Math.floor(s) === p && s - p > .02) { toSpot(s); render(); paint(); moved(); } else goPage(p);
      count();
    };
    const fail = e => { if (!gone) { view.innerHTML = `<p class="loading">${e.status === 0 ? '这本书还没存进这台设备，联网后再打开。' : '这本书没取到。'}<br><br><button type="button" class="b">再试一次</button></p>`; $('button', view).onclick = open; } };
    const open = () => Pages.meta(id).then(m => { M = m; return enter(); }).catch(fail);
    App.paint($('.ch', el), esc(b.title)); open();
    off = Store.on(paint);
    /** 横竖切换、窗口变大变小后，还停在刚才那一行 */
    const relay = () => { if (!M || !tops.length) return; const s = lastSpot || p, x = roll.offsetWidth ? (view.scrollLeft + view.clientWidth / 2) / roll.offsetWidth : .5; sizing = Date.now() + 250; hold = sizing + 250; if (layout()) { toSpot(s); view.scrollLeft = x * roll.offsetWidth - view.clientWidth / 2; render(); } };
    return {
      page: () => p,
      same: n => n.v === 'book' && n.id === id,
      focus(n, o) { look = !!o.review; if (!M) { p = n.page; return; } if (o.note) { lit = o.note; reveal(Store.note(o.note)); } else goPage(n.page); },
      stay() { look = false; count(); },
      mode() { if (M && !!F !== !!(Store.prefs[bigKey()] && b.fv)) return enter(lastSpot || p); z = Store.prefs[zoomKey()] || 1; relay(); }, resize: relay,
      key(e) {
        const by = v => { hold = 0; view.scrollBy({ top: v, behavior: 'auto' }); }, page = view.clientHeight * .85;
        if (e.key === 'ArrowRight') goPage(p + 1); else if (e.key === 'ArrowLeft') goPage(p - 1);
        else if (e.key === 'ArrowDown') by(70); else if (e.key === 'ArrowUp') by(-70);
        else if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) by(page); else if (e.key === 'PageUp' || e.key === ' ') by(-page);
        else if (e.key === 'Home') goPage(1); else if (e.key === 'End') goPage(N);
        else if (e.key === 'b' || e.key === 'B') mark(); else if (e.key === 'n' || e.key === 'N') start(); else if (e.key === 'Escape' && $('.zoomer', bp)) $('.zoomer', bp).remove(); else if (e.key === 'Escape' && draw) stop(); else return;
        e.preventDefault();
      },
      leave() { if (tops.length) count(); saveWrite(); gone = true; clearInterval(timer); clearTimeout(ft); clearTimeout(settle); Pages.stop(); off?.(); Store.Sync.soon(); },
    };
  }
  return { show };
})();
