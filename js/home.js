/* 首页：接着学的地方、一条路线、最近的批注 */
const Home = (() => {
  // 路线排成一段上涨：实体低、实体高、影线低、影线高。以后加的资料接着往上排
  const BASE = [[9, 27, 4, 32], [21, 42, 15, 48], [36, 49, 30, 55], [29, 43, 22, 48], [39, 57, 34, 61], [51, 73, 45, 79], [65, 77, 58, 82], [56, 69, 49, 75], [64, 80, 58, 86], [75, 86, 69, 92], [79, 91, 73, 97], [84, 97, 78, 103], [90, 108, 84, 114]];

  /** 路线图：一根是一本，涂黑的部分是学过的，红圈是现在的位置 */
  const bars = n => Array.from({ length: n }, (_, i) => { const k = Math.floor(i / BASE.length), b = BASE[i % BASE.length]; return b.map(v => v + k * 78); });
  function chart(w, h, cur) {
    const K = bars(Store.C.route.length), top0 = Math.max(...K.map(k => k[3]));
    const n = K.length, pad = w < 560 ? 14 : 26, cw = (w - pad * 2) / n, bw = Math.min(cw * .6, 42);
    const fs = w < 560 ? 12 : 14, foot = fs * 4.6 + 22, y = v => h - foot - v / top0 * (h - foot - 44);
    let grid = '', out = '', pen = '';
    for (let i = 0; i < 5; i++) { const g = Math.round(y((4 + i * 24) * top0 / 114)) + .5; grid += `<path class="grid" d="M0 ${g}H${w}"/>`; }
    K.forEach(([lo, hi, a, b], i) => {
      const r = Store.C.route[i], s = Store.routeStat(r), x = pad + cw * (i + .5), top = y(hi), bot = y(lo), bh = bot - top, l = x - bw / 2;
      const fh = s.f ? Math.max(3, bh * s.f) : 0, name = r.s.match(/[A-Za-z]+|./g);
      let ty = y(a) + fs + (i === cur ? 16 : 4);
      const label = name.map(c => { const t = `<text x="${x}" y="${ty}" font-size="${c.length > 1 ? fs - 1 : fs}">${c}</text>`; ty += fs + 2; return t; }).join('');
      out += `<g class="k${i === cur ? ' cur' : ''}" data-toc="${r.id}" tabindex="0" role="link" aria-label="${esc(r.t)}，学了${Math.round(s.f * 100)}%">
        <rect class="hit" x="${x - cw / 2}" y="0" width="${cw}" height="${h}"/><path class="wick" d="M${x} ${y(b)}V${top}M${x} ${bot}V${y(a)}"/>
        <rect class="body" x="${l}" y="${top}" width="${bw}" height="${bh}"/>${fh ? `<rect class="fill" x="${l}" y="${bot - fh}" width="${bw}" height="${fh}"/>` : ''}${label}</g>`;
      if (i === cur) {
        const cy = (y(a) + y(b)) / 2, rx = bw * .95 + 5, ry = (y(a) - y(b)) / 2 + 12;
        // 图是往右上走的，左上角总是空的，字放那边不会压到别的K线
        pen = `<path class="pen" pathLength="1" d="${UI.ring(x, cy, rx, ry, 3)}"/><text class="here" x="${Math.max(2, x - rx * .7 - (fs + 2) * 2)}" y="${i ? cy - ry - 9 : Math.min(cy - ry, y(K[1][3])) - 9}" font-size="${fs + 2}">你在这里</text>`;
      }
    });
    return `<svg class="route-chart" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${grid}${out}${pen}</svg>`;
  }

  const left = id => {
    if (!Store.isVideo(id)) { const b = Store.B[id], p = Store.posOf(id); return { big: `${p}<i>/${b.pages}页</i>`, say: Store.chapterAt(id, p)?.[0] || '' }; }
    const D = Store.lenOf(id), p = Store.posOf(id);
    return p > 3 ? { big: UI.clock(p), say: `上次看到这里，还剩${UI.span(Math.max(60, D - p))}` } : { big: UI.span(D), say: '还没开始看' };
  };

  function hero() {
    const id = Store.resume();
    if (!id) return '<div class="hero-text"><h1>全部看完了</h1><button type="button" class="go" data-nav="toc">看目录</button></div>';
    const nm = Store.name(id), l = left(id);
    return `<div class="hero-text"><p class="from">${esc(nm.s)}</p><h1>${UI.parts(nm.t)}</h1><p class="pos"><b class="num">${l.big}</b><span>${esc(l.say)}</span></p>
      <button type="button" class="go" data-go="${Store.isVideo(id) ? id : id + '-p' + Store.posOf(id)}" data-play>${UI.icon('play')}继续学习</button></div>`;
  }
  const routeList = cur => Store.C.route.map((r, i) => {
    const s = Store.routeStat(r), over = s.over;
    return `<li><button type="button" class="row${i === cur ? ' cur' : ''}" data-toc="${r.id}"><span class="num">${i + 1}</span><b>${esc(r.t)}</b>
      <span class="amt">${over ? '看完了' : s.n ? `<span class="num">${s.n}</span>/${s.of}${s.unit}` : s.of + s.unit}</span><span class="meter"><i style="width:${s.f * 100}%"></i></span></button></li>`;
  }).join('');

  function show(el) {
    el.innerHTML = `<section class="home scroll">${App.topbar()}<div class="hero"><div class="ht"></div><div class="hc"></div></div>
      <div class="cols"><section><h2>学习路线</h2><p class="hint">一本看完，再看下一本。</p><ol class="route"></ol></section>
      <section class="recent"><h2>最近的批注和书签</h2><div class="rl"></div></section></div>
</section>`;
    let w = 0;
    const draw = () => {
      const cur = Store.routeAt[Store.resume()];
      App.paint($('.ht', el), hero());
      App.paint($('.route', el), routeList(cur));
      const rec = Store.live().sort((a, b) => a.created < b.created ? 1 : -1).slice(0, 4);
      App.paint($('.rl', el), rec.length ? `<ul class="nlist">${rec.map(n => Notes.row(n, true)).join('')}</ul><button type="button" class="b" data-go="notes">看全部${Store.live().length}条</button>` : '<p class="none">还没有批注。看视频或看书时点「批注」，就会出现在这里。</p>');
      Notes.crops($('.rl', el));
      size(true);
    };
    const size = force => {
      const box = $('.hc', el), nw = box.clientWidth;
      if (!nw || (!force && nw === w)) return;
      w = nw;
      App.paint(box, chart(nw, box.clientHeight, Store.routeAt[Store.resume()]));
    };
    $('.rl', el).addEventListener('click', e => {
      const r = e.target.closest('[data-note]'); if (!r) return;
      const ids = Store.live().sort((a, b) => a.created < b.created ? 1 : -1).map(n => n.id);
      App.startReview(ids, ids.indexOf(r.dataset.note), 'home');
    });
    draw();
    const off = Store.on(draw);
    return { resize: () => size(false), leave: off };
  }
  return { show };
})();
