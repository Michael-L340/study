/* 小工具：取元素、转义、时间写法、图标、红笔画法、提示条、弹层 */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const UI = (() => {
  const two = n => String(n).padStart(2, '0');
  /** 734 → 12:14，3904 → 1:05:04 */
  const clock = s => {
    s = Math.max(0, Math.floor(s || 0));
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
  };
  /** 1208 → 20分 */
  const span = s => {
    if (!s) return '时长不明';
    if (s < 60) return s + '秒';
    const m = Math.round(s / 60);
    return m < 60 ? m + '分' : Math.floor(m / 60) + '小时' + (m % 60 ? (m % 60) + '分' : '');
  };
  /** 5460 → 91分钟。单集的时长都这样写，合计才用上面的span */
  const mins = s => s ? Math.max(1, Math.round(s / 60)) + '分钟' : '时长不明';
  /** 今天 9:30、昨天、12月3日 */
  const when = iso => {
    const d = new Date(iso), n = new Date();
    const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(n) - day(d)) / 864e5);
    if (diff === 0) return '今天' + d.getHours() + ':' + two(d.getMinutes());
    if (diff === 1) return '昨天';
    if (diff === 2) return '前天';
    return (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + '年' : '') + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  };

  /** 标题只在冒号、逗号后面换行，免得把「（1）」单独甩到下一行 */
  const parts = t => String(t).split(/(?<=[：，])/).map(x => `<span class="pt">${esc(x)}</span>`).join('');

  const P = {
    home: 'M4 11.5 12 5l8 6.5V20h-5.5v-5.5h-5V20H4z',
    list: 'M9 6h11M9 12h11M9 18h11M4.6 6h.01M4.6 12h.01M4.6 18h.01',
    pen: 'M4 20l1-4.6L16.4 4a2.1 2.1 0 0 1 3 3L8 18.8 4 20zM13.8 6.6l3.2 3.2',
    mark: 'M7 4h10v16l-5-4.2L7 20z',
    play: 'M8 5.2v13.6L19 12z',
    pause: 'M8.5 5.5v13M15.5 5.5v13',
    left: 'M14.5 5.5 8 12l6.5 6.5', right: 'M9.5 5.5 16 12l-6.5 6.5', down: 'M5.5 9.5 12 16l6.5-6.5',
    close: 'M6 6l12 12M18 6 6 18', check: 'M5 12.8l4.4 4.4L19 7.4',
    search: 'M10.8 4.2a6.6 6.6 0 1 1 0 13.2 6.6 6.6 0 0 1 0-13.2zM15.8 15.8 20.5 20.5',
    tune: 'M4 7.5h8M17 7.5h3M4 16.5h3M12 16.5h8M14.5 5v5M9.5 14v5',
    frame: 'M4 8.5V4h4.5M15.5 4H20v4.5M20 15.5V20h-4.5M8.5 20H4v-4.5',
    text: 'M5 8V5.5h14V8M12 5.5V19M9 19h6',
    zoom: 'M10.8 4.2a6.6 6.6 0 1 1 0 13.2 6.6 6.6 0 0 1 0-13.2zM15.8 15.8 20.5 20.5M10.8 8v5.6M8 10.8h5.6',
    out: 'M14 4.5h5.5V10M19.5 4.5 11 13M10.5 6H4.5v13.5H18V13',
    trash: 'M5 7h14M10 7V4.5h4V7M7 7l.9 12.5h8.2L17 7',
    undo: 'M4.5 9.5H14a4.8 4.8 0 0 1 0 9.6H9M4.5 9.5l4-4M4.5 9.5l4 4',
    full: 'M9.5 4H4v5.5M14.5 4H20v5.5M20 14.5V20h-5.5M9.5 20H4v-5.5',
    pages: 'M6 4h9l3 3v13H6zM9 11h6M9 15h6',
    copy: 'M9 9h10v11H9zM5 15V4h10',
  };
  const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;

  /* 红笔：略微不规则的圈和框。同样的参数每次画出来一样，不会抖。 */
  const wob = (seed, i) => { const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return (x - Math.floor(x)) - .5; };
  const ring = (cx, cy, rx, ry, seed = 1) => {
    const n = 14, pts = [];
    for (let i = 0; i <= n + 1; i++) {
      const a = -2.2 + i / n * Math.PI * 2, k = 1 + wob(seed, i % n) * .09 + (i > n - 1 ? .05 : 0);
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    return smooth(pts);
  };
  const smooth = p => {
    let d = `M${p[0].map(r1)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      d += `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(r1)}`;
    }
    return d;
  };
  const r1 = v => Math.round(v * 10) / 10;
  /** 框：四条边略微外凸、收笔时稍微过头 */
  const box = (x, y, w, h, seed = 1) => {
    const j = k => wob(seed, k) * Math.min(5, w * .03 + 1.5), q = Math.min(4, w * .02 + 1);
    return `M${r1(x + j(1))} ${r1(y + j(2))}Q${r1(x + w / 2)} ${r1(y - q + j(3))} ${r1(x + w + j(4))} ${r1(y + j(5))}`
      + `Q${r1(x + w + q)} ${r1(y + h / 2)} ${r1(x + w + j(6))} ${r1(y + h + j(7))}`
      + `Q${r1(x + w / 2)} ${r1(y + h + q + j(8))} ${r1(x + j(9))} ${r1(y + h + j(10))}`
      + `Q${r1(x - q)} ${r1(y + h / 2)} ${r1(x + j(1) + 2)} ${r1(y - 4)}`;
  };

  /** 看过的状态：空圈、半圈、打勾 */
  const state = (v, frac = 0) => {
    if (v) return `<svg class="st done" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M7.6 12.4l3 3 5.8-6.2"/></svg>`;
    const c = 2 * Math.PI * 8.5;
    return `<svg class="st" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/>${frac > 0 ? `<circle class="arc" cx="12" cy="12" r="8.5" stroke-dasharray="${r1(c * clamp(frac, .04, .97))} ${r1(c)}" transform="rotate(-90 12 12)"/>` : ''}</svg>`;
  };

  /* 提示条：一次一条，可带「撤销」 */
  let timer;
  const toast = (msg, act) => {
    const el = $('#toast');
    el.innerHTML = `<div class="tip"><span>${esc(msg)}</span>${act ? `<button type="button">${esc(act.t)}</button>` : ''}</div>`;
    if (act) $('button', el).onclick = () => { el.innerHTML = ''; act.do(); };
    clearTimeout(timer);
    timer = setTimeout(() => { el.innerHTML = ''; }, act ? 6000 : 2600);
  };

  /* 弹层：手机从下往上，电脑居中 */
  let back;
  let bye = null;
  /** off：关掉时要做的事 */
  const sheet = (title, html, on, off) => {
    const el = $('#sheet');
    back = document.activeElement; $('#toast').innerHTML = '';
    el.hidden = false;
    el.innerHTML = `<div class="veil" data-x></div><section class="card" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button type="button" class="ib" data-x aria-label="关闭">${icon('close')}</button></header><div class="in">${html}</div></section>`;
    bye = off; el.onclick = e => { if (e.target.closest('[data-x]')) close(); };
    on?.($('.in', el));
    ($('.in [autofocus]', el) || $('header button', el)).focus({ preventScroll: true });
  };
  const close = () => { const el = $('#sheet'); if (el.hidden) return; el.hidden = true; const f = bye; bye = null; f?.(); el.innerHTML = ''; back?.isConnected && back.focus({ preventScroll: true }); };

  /** 指针在元素里的比例位置。只用比例，外面缩放了也不受影响。 */
  const at = (e, el) => { const r = el.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; };

  /** 进度条：视频按秒，书按页，用法一样。f是0到1的位置。
      peek(f)写气泡里的字，drag(f)拖着时，drop(f)松手时，step(±1或±10)按方向键时，end(0或1)按Home、End时 */
  const track = (el, { peek, drag, drop, step, end }) => {
    const tip = $('.peek', el);
    let on = false, f = 0;
    const show = e => { f = at(e, el)[0]; tip.innerHTML = peek(f); tip.hidden = false; const h = tip.offsetWidth / 2, w = el.clientWidth; tip.style.left = clamp(f * w, Math.min(h, w / 2), Math.max(w - h, w / 2)) + 'px'; };
    const hide = () => { tip.hidden = true; };
    el.addEventListener('pointerdown', e => { if (e.button) return; try { el.setPointerCapture(e.pointerId); } catch { /* 抓不住就只当点一下 */ } on = true; show(e); drag(f); });
    el.addEventListener('pointermove', e => { if (on || e.pointerType === 'mouse') show(e); if (on) drag(f); });
    el.addEventListener('pointerup', () => { if (!on) return; on = false; hide(); drop(f); });
    el.addEventListener('pointercancel', () => { on = false; hide(); drag(null); });
    el.addEventListener('pointerleave', () => { if (!on) hide(); });
    el.addEventListener('keydown', e => {
      const d = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key];
      if (d) step(d); else if (e.key === 'Home') end(0); else if (e.key === 'End') end(1); else return;
      e.preventDefault(); e.stopPropagation();
    });
  };

  return { clock, span, mins, when, parts, icon, ring, box, state, toast, sheet, close, at, track };
})();
