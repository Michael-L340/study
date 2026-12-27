/* 选一段字：从哪个字到哪个字，可以跨段、跨页，中间夹着图也行。
   位置写成 [页, 这一页的第几块, 第几个字]，一段范围是两个位置连起来的6个数。
   这里只算位置、取文字、画线；按哪里、存什么由看书页定。 */
const Pick = (() => {
  const bare = t => t.replace(/\x02.|\x03/g, '').replace(/[\x04-\x06]/g, ' ');
  const isText = b => 'plhc'.includes(b[0]);
  const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

  /* ---------- 屏幕上的字 ---------- */
  const texts = e => { const w = document.createTreeWalker(e, 4), xs = []; let n, o = 0; while ((n = w.nextNode())) if (n.length) { xs.push([n, o]); o += n.length; } xs.len = o; return xs; };
  const one = (xs, o) => { let i = xs.length - 1; while (i > 0 && xs[i][1] > o) i--; const r = document.createRange(), k = o - xs[i][1]; r.setStart(xs[i][0], k); r.setEnd(xs[i][0], k + 1); return [...r.getClientRects()].at(-1); }; // 英文断词后的第一个字母有两块，后一块才是它自己
  /** 第o个字的外框。行末收起来的空格没有大小，拿旁边的字代替 */
  const rect = (xs, o) => { for (let d = 0; d < 4; d++) for (const k of d ? [o - d, o + d] : [o]) if (k >= 0 && k < xs.len) { const r = one(xs, k); if (r?.height) return r; } return one(xs, o) || new DOMRect(); };
  const high = e => parseFloat(getComputedStyle(e).lineHeight) || 0;
  /** 这一点落在第几个字上。mid：拖圆点时用，过了字的一半就算到下一个字 */
  const hit = (e, x, y, mid) => {
    const xs = texts(e), lh = high(e); let a = 0, b = xs.len; if (!b) return 0;
    const pad = r => Math.max(0, (lh - r.height) / 2); // 行和行之间的空，上下两行各分一半
    while (a < b) { const m = (a + b) >> 1, r = rect(xs, m); if (r.bottom + pad(r) <= y || (r.top - pad(r) <= y && (mid ? r.left + r.width / 2 : r.right) <= x)) a = m + 1; else b = m; }
    if (mid) return a; a = Math.min(a, xs.len - 1); const r = rect(xs, a); return a && r.top - pad(r) > y ? a - 1 : a;
  };
  /** 光标竖线：第o个字前面（tail为真时是第o-1个字后面） */
  const caret = (e, o, tail) => { const xs = texts(e); if (!xs.len) { const r = e.getBoundingClientRect(); return [tail ? r.right : r.left, r.top, r.height]; } const r = rect(xs, clamp(tail ? o - 1 : o, 0, xs.len - 1)); return [tail ? r.right : r.left, r.top, r.height]; };
  /** 第a到第b个字占的地方，一行一块，行和行之间不留缝 */
  const lines = (e, a, b) => {
    const out = [], lh = high(e);
    for (const [n, o] of texts(e)) {
      const u = Math.max(a, o) - o, v = Math.min(b, o + n.length) - o; if (v <= u) continue;
      const r = document.createRange(); r.setStart(n, u); r.setEnd(n, v);
      for (const q of r.getClientRects()) if (q.width > .5) { const pad = Math.max(0, (lh - q.height) / 2); out.push([q.left, q.top - pad, q.width, q.height + pad * 2]); }
    }
    return out;
  };
  /** 给第a到第b个字画线。只包一层，不改字，所以字数和换行都不变 */
  const dress = (e, a, b, id, end) => {
    let s = null;
    for (const [n, o] of texts(e)) {
      const u = Math.max(a, o) - o, v = Math.min(b, o + n.length) - o; if (v <= u) continue;
      const t = u ? n.splitText(u) : n; if (v - u < t.length) t.splitText(v - u);
      s = document.createElement('span'); s.className = 'ul'; s.dataset.frame = id; t.replaceWith(s); s.append(t);
    }
    if (s && end) { const t = s.firstChild, z = s.cloneNode(); z.classList.add('end'); if (t.length > 1) { z.append(t.splitText(t.length - 1)); s.after(z); } else s.classList.add('end'); } // 写了字的，结尾点一个红点
  };

  /* ---------- 书里的字 ---------- */
  /** 从开头走到结尾，经过的每一块：f(页, 第几块, 块, 从第几个字, 到第几个字) */
  const each = (F, s, f) => {
    for (let p = s[0]; p <= s[3]; p++) for (let j = p === s[0] ? s[1] : 0, bs = F[p - 1] || []; j < bs.length && (p < s[3] || j <= s[4]); j++)
      f(p, j, bs[j], p === s[0] && j === s[1] ? s[2] : 0, p === s[3] && j === s[4] ? s[5] : isText(bs[j]) ? bare(bs[j][1]).length : 0);
  };
  /** full：复制用，表格连里面的字一起给 */
  const words = (F, s, full) => {
    const out = []; each(F, s, (p, j, b, a, z) => { if (isText(b)) { if (z > a) out.push(bare(b[1]).slice(a, z)); } else if (b[0] === 'i') out.push('〔图〕'); else if (b[0] === 't') out.push(full ? b[1].split('\x04').map(l => l.split('\x05').map(bare).join('\t')).join('\n') : '〔表〕'); else if (b[0] === 'o') out.push(bare(b[1])); });
    return out.join('\n');
  };
  /** 按住一个字，先选中它所在的那半句 */
  const STOP = /[。！？；：，]|[.,;:!?](?=\s|$)/;
  const clause = (t, o) => { let a = o, b = o; while (a > 0 && !STOP.test(t.slice(a - 1, a + 1).replace(/^(.)(.?)$/s, (_, x, y) => /[.,;:!?]/.test(x) && y && !/\s/.test(y) ? '' : x))) a--; while (/\s/.test(t[a] || '') && a < o) a++; while (b < t.length - 1 && !STOP.test(/[.,;:!?]/.test(t[b]) && !/\s/.test(t[b + 1]) ? '' : t[b])) b++; return [a, b + 1]; };
  /** 两头刚好卡在段落边上时，挪到真有字的那一段 */
  const trim = (F, a, b) => {
    a = [...a]; b = [...b]; const len = q => bare(F[q[0] - 1][q[1]][1]).length, ok = q => F[q[0] - 1]?.[q[1]];
    const step = (q, d) => { let [p, j] = q; do { j += d; if (j < 0) { p--; j = (F[p - 1]?.length || 0) - 1; } else if (j >= F[p - 1].length) { p++; j = 0; } if (p < 1 || p > F.length) return null; } while (!ok([p, j]) || F[p - 1][j][0] === 'j'); return [p, j, 0]; };
    if (isText(ok(a)) && a[2] >= len(a)) { const n = step(a, 1); if (n && cmp(n, b) < 0) a = n; }
    if (isText(ok(b)) && b[2] === 0) { const n = step(b, -1); if (n && cmp(n, a) >= 0) { if (isText(ok(n))) n[2] = len(n); b = n; } }
    return [...a, ...b];
  };
  /** 在原页上占哪些地方：[页, 左, 上, 宽, 高]。原页是图片，只能估到第几行 */
  const bars = (F, s) => {
    const out = [];
    each(F, s, (p, j, b, a, z) => {
      if (b[0] === 'j') return; if (!isText(b)) { out.push([p, ...b[2]]); return; }
      const parts = [[p, b[2]]]; // 跨页接起来的段落，后半截在下一页的“接上”那一块
      for (let q = p, k = j + 1; q <= p + 1 && F[q - 1]; k++) { const x = F[q - 1][k]; if (!x) { q++; k = -1; continue; } if (x[0] === 'j') parts.push([q, x[2]]); else if ('pl'.includes(x[0])) break; }
      const n = bare(b[1]).length || 1, H = parts.reduce((h, x) => h + x[1][3], 0); let y = 0;
      for (const [q, r] of parts) { const u = Math.max(y, a / n * H), v = Math.min(y + r[3], z / n * H); if (v > u) out.push([q, r[0], r[1] + u - y, r[2], v - u]); y += r[3]; }
    });
    const m = []; for (const r of out) { const l = m.at(-1); if (l && l[0] === r[0] && Math.abs(l[1] - r[1]) < .12 && r[2] - l[2] - l[4] < .05 && r[2] >= l[2]) { const x = Math.min(l[1], r[1]); l[3] = Math.max(l[1] + l[3], r[1] + r[3]) - x; l[1] = x; l[4] = Math.max(l[4], r[2] + r[4] - l[2]); } else m.push([...r]); }
    return m.map(r => r.map((v, i) => i ? Math.round(v * 1e4) / 1e4 : v));
  };

  /** 书重新整理过，第几块第几个字会变：先看原来的位置对不对，不对就按原文找回来 */
  const memo = new WeakMap();
  const find = (F, n) => {
    let c = memo.get(F); if (!c) memo.set(F, c = new Map()); const k = n.rev + n.span; if (c.has(k)) return c.get(k);
    const s = n.span, q = n.quote || '', at = F[s[0] - 1]?.[s[1]] && F[s[3] - 1]?.[s[4]]; let r = null;
    if (at && words(F, s).slice(0, q.length || 1) === q) r = s;
    else {
      const ls = q.split('\n').filter(x => x && !/^〔.〕$/.test(x)), h = (ls[0] || '').slice(0, 18), t = ((n.cut ? n.tail.split('\n') : ls).filter(x => x && !/^〔.〕$/.test(x)).at(-1) || '').slice(-18), seek = (w, from, to, last) => { for (let p = Math.max(1, from); p <= Math.min(F.length, to); p++) for (let j = 0; j < F[p - 1].length; j++) { const b = F[p - 1][j]; if (!isText(b)) continue; const o = last ? bare(b[1]).lastIndexOf(w) : bare(b[1]).indexOf(w); if (o >= 0) return [p, j, o]; } return null; };
      const a = h.length > 3 && seek(h, s[0] - 1, s[0] + 1), b = a && t && seek(t, Math.max(a[0], s[3] - 1), s[3] + 1, true);
      if (a) r = b && cmp(b, a) >= 0 ? [...a, b[0], b[1], b[2] + t.length] : [...a, a[0], a[1], Math.min(a[2] + (ls[0] || '').length, bare(F[a[0] - 1][a[1]][1]).length)];
    }
    c.set(k, r); return r;
  };
  /** 列表和写批注时显示的原文：太长就留头尾 */
  const brief = (x, n = 30) => { // x：批注本身，或者一段原文
    const q = typeof x === 'string' ? x : x.quote; if (x.cut) return brief(q.slice(0, n)) + '……' + x.tail.replace(/\n+/g, ' ').slice(-n); const t = q.replace(/\n+/g, ' ').replace(/^[。，、；：！？\s]+/, ''); return t.length > n * 2 + 8 ? `${t.slice(0, n)}……${t.slice(-n)}` : t; };
  const count = q => typeof q !== 'string' ? q.size || count(q.quote) : q.replace(/〔.〕|\s/g, '').length;
  return { bare, isText, cmp, hit, caret, lines, dress, each, words, clause, trim, bars, find, brief, count };
})();
