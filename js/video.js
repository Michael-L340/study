/* 视频页：播放器、字幕跳转、倍速、书签、批注 */
const Video = (() => {
  const RATES = [1, 1.25, 1.5, 2];

  function show(el, at, opt) {
    const x = Store.L[at.id], id = x.id, sr = Store.seriesOf(id), st = sr.stages[x.stage], bili = sr.host === 'bili'; // bili：用B站的播放器，它不报时间，时间是估的
    // 路线上紧接着的一项；最后一集之后就是下一本书
    const nid = Store.flat[Store.flatAt[id] + 1], nx = { id: nid, t: !nid ? '' : Store.isVideo(nid) ? '下一集' : '下一本' }; // 路线上的最后一集后面没有了
    const T0 = opt.t ?? Store.posOf(id);
    let D = Store.lenOf(id), cues = null, now = -1, follow = true, state = 'pause', saved = -99, played = 0, was = false, gone = false, lit = opt.note || '';
    let look = !!opt.review;  // 从批注跳过来看一眼：不改学到的位置
    let soft = 0;             // 软提示几秒后自己收起
    let held = false;         // 刚手动点过看过没看过：别又被位置盖掉
    el.innerHTML = `<section class="vp${bili ? ' bili' : ''}" data-tab="cues">
      <header class="vt"><button type="button" class="ib" data-back aria-label="返回">${UI.icon('left')}</button><p><b><span class="num">${x.n}</span>${esc(x.t)}</b><small>第${x.stage + 1}段，${esc(st.t)}</small></p><button type="button" class="seen"></button><button type="button" class="hn" data-do="next"${nid ? '' : ' hidden'}>${nx.t}${UI.icon('right')}</button></header>
      <div class="rvh"></div>
      <div class="screen"><div class="player"></div></div>
      <p class="ask" hidden></p>
      ${bili ? '<p class="ask soft" hidden></p>' : ''}
      <div class="away" hidden><p></p><p class="btns"><button type="button" class="b" data-do="hop">跳过去</button><button type="button" class="b" data-do="stick">留在这里</button></p></div>
      <div class="ctl">
        <div class="track" role="slider" tabindex="0" aria-label="播放位置" aria-valuemin="0"><i class="rail"></i><i class="fill"></i><span class="ticks"></span><i class="knob"></i><span class="peek" hidden></span></div>
        <div class="line"><p class="time"><b class="num now"></b><span class="num all"></span></p>
          <div class="btns"><button type="button" class="ib" data-do="play" aria-label="播放或暂停"></button>${bili ? '<button type="button" class="ib five" data-do="align">对准字幕</button>' : '<button type="button" class="ib five" data-do="back5" aria-label="退5秒">退5秒</button><button type="button" class="ib five" data-do="fwd5" aria-label="进5秒">进5秒</button>'}</div>
          <div class="seg rates" role="group" aria-label="倍速">${RATES.map(r => `<button type="button" data-rate="${r}">${r}${r === 1 ? '倍' : ''}</button>`).join('')}</div>
          <div class="btns mine"><button type="button" class="b" data-do="mark">${UI.icon('mark')}书签</button><button type="button" class="b red" data-do="note">${UI.icon('pen')}批注</button></div></div>
        <p class="links"><span>${bili ? 'B站' : 'YouTube'}原标题：${esc(x.o)}</span>
          ${bili ? '' : `<a target="_blank" rel="noopener" data-yt>去YouTube看${UI.icon('out')}</a>`}${x.bv ? `<a target="_blank" rel="noopener" data-bili>去B站看${UI.icon('out')}</a>` : '<span>B站没有这一集</span>'}</p>
      </div>
      <div class="nextup" hidden></div>
      <div class="vb"><div class="vtabs"><button type="button" data-tab="cues" aria-pressed="true">字幕</button><button type="button" data-tab="notes" aria-pressed="false">批注<span class="num cnt"></span></button></div>
        <div class="cuebox"><div class="cues scroll" tabindex="-1"><p class="none">正在载入字幕</p></div><button type="button" class="follow" hidden>回到正在讲的</button></div>
        <aside class="nb scroll"><h2>这一集的批注</h2><div class="compose"></div><div class="nl"></div></aside></div>
      <div class="strip"><p class="mini"><b class="num now2"></b><span class="num"></span></p><p class="say"></p></div>
      <footer class="acts"><button type="button" data-do="play">${UI.icon('play')}<span>播放</span></button>${bili ? `<button type="button" data-do="align">${UI.icon('tune')}<span>对准</span></button>` : `<button type="button" data-do="back5">${UI.icon('undo')}<span>退5秒</span></button>`}<button type="button" class="mine" data-do="mark">${UI.icon('mark')}<span>书签</span></button><button type="button" class="mine" data-do="note">${UI.icon('pen')}<span>批注</span></button><button type="button" class="rt" data-do="rate" aria-label="换倍速"><b class="num"></b><span>倍速</span></button>${nid ? `<button type="button" data-do="next">${UI.icon('right')}<span>${nx.t}</span></button>` : ''}</footer>
    </section>`;
    const vp = $('.vp', el), track = $('.track', el), list = $('.cues', el), host = $('.compose', el), ask = $('.ask', el);

    const say = (html, on) => { ask.hidden = !html; ask.innerHTML = html || ''; if (on) $('button', ask).onclick = on; };
    /* 另一台设备看到了更新的地方：先问一句，没选之前不记这台的位置，和书页一样 */
    let away = null, news = Store.watch(id);
    const elsewhere = () => {
      if (gone || look) return; const c = news(); if (!c) return;
      away = Math.abs(c.pos - P.time()) > 10 && !Store.done(id) ? c.pos : null;
      $('.away p', el).innerHTML = `另一台设备看到了<b class="num">${UI.clock(c.pos)}</b>`; $('.away', el).hidden = away === null;
    };
    const count = t => { elsewhere(); if (!look && away === null) Store.setPos(id, t, D); };
    const settleAway = hop => { const to = away; away = null; $('.away', el).hidden = true; if (hop) jump(to, P.playing()); saved = P.time(); count(saved); };
    const P = Player.open($('.player', el), x, { start: T0, exact: opt.t !== undefined, rate: Store.prefs.rate, on: {
      ready(d) { D = d; paintTime(P.time()); ticks(); },
      tick(t) {
        paintTime(t);
        if (!P.playing()) return;
        played++;
        if (!look && !held && played > 10 && Math.abs(t - saved) >= 5) { saved = t; count(t); }
        if (!bili && t >= D - 3 && !Store.done(id)) Store.setDone(id, true);
      },
      state(s) {
        state = s; if (s === 'play') say('');
        $$('[data-do=play]', el).forEach(b => { b.innerHTML = UI.icon(s === 'pause' ? 'play' : 'pause') + (b.closest('.acts') ? `<span>${s === 'pause' ? '播放' : '暂停'}</span>` : ''); });
        vp.dataset.state = s;
        if (s === 'pause') keep();
      },
      ended() { count(0); saved = 0; played = 0; if (!Store.done(id)) { Store.setDone(id, true); if (bili) UI.toast('按时间算放完了，标成看过', { t: '撤销', do: () => { held = true; Store.setDone(id, false); } }); } nextUp(); },
      rate(r) { rates(r); },
      ask(k, go) { // B站那边察觉到的事：要点画面、可能暂停了
        const s = $('.ask.soft', el), T = { tap: ['点一下上面的画面开始放，字幕会跟着走', '已经在放了'], paused: ['画面里点了一下，字幕先停住', '没暂停，接着走'], maybe: ['画面里暂停了吗？', '暂停了，停住字幕'], resumed: ['画面接着放了吧，字幕跟着走', '没在放，停住'] }[k];
        clearTimeout(soft); s.hidden = !T; if (!T) return; s.innerHTML = `<span>${T[0]}</span><button type="button" class="b">${T[1]}</button>`; $('button', s).onclick = go; if (k === 'maybe' || k === 'resumed') soft = setTimeout(() => { s.hidden = true; }, 6000);
      },
      blocked() { if (state !== 'play') say('点一下上面的画面，开始播放'); },
      trouble(m, url, again) { say(`<span>${esc(m)}</span>${again ? '<button type="button" class="b">重试</button>' : ''}<a class="b" target="_blank" rel="noopener" href="${esc(url)}">去YouTube打开</a>`, again && (() => { say(''); again(); })); },
    } });
    const rates = r => { $$('[data-rate]', el).forEach(b => b.setAttribute('aria-pressed', +b.dataset.rate === r)); $('.rt b', el).textContent = r + '×'; };
    const keep = () => { if (!look && !held && played > 10 && P.seen() < D - 5) { saved = P.seen(); count(saved); } Store.Sync.soon(); };

    /* ---------- 时间和进度条 ---------- */
    let drag = null;
    function paintTime(t) {
      const f = D ? clamp((drag ?? t) / D, 0, 1) : 0, c = UI.clock(drag ?? t);
      const n = $('.now', el); if (n.textContent !== c) { n.textContent = $('.now2', el).textContent = c; track.setAttribute('aria-valuenow', Math.floor(t)); track.setAttribute('aria-valuetext', c); }
      $('.all', el).textContent = UI.clock(D); $('.mini span', el).textContent = '/' + UI.clock(D); track.setAttribute('aria-valuemax', Math.floor(D));
      track.style.setProperty('--f', f);
      if (cues && drag === null) cue(t);
    }
    const ticks = () => App.paint($('.ticks', el), Store.notesOn(id).map(n => `<i class="${n.kind}" style="left:${clamp(n.t / D * 100, 0, 100)}%"></i>`).join(''));
    UI.track(track, {
      peek: f => { const c = cues?.[idx(f * D)]; return `<b class="num">${UI.clock(f * D)}</b>${c ? esc(c[1]) : ''}`; },
      drag: f => { drag = f === null ? null : f * D; paintTime(drag ?? P.time()); },
      drop: f => { drag = null; jump(f * D, P.playing()); },
      step: d => jump(P.time() + (Math.abs(d) > 1 ? d * 6 : d * 5), P.playing()),
      end: v => jump(v ? D : 0, P.playing()),
    });
    const jump = (t, go) => { held = false; $('.nextup', el).hidden = true; follow = true; $('.follow', el).hidden = true; P.seek(t, go); };

    /* ---------- 字幕 ---------- */
    const idx = t => { let a = 0, b = cues.length - 1, r = -1; while (a <= b) { const m = (a + b) >> 1; if (cues[m][0] <= t + .15) { r = m; a = m + 1; } else b = m - 1; } return r; };
    const cueAt = t => { const i = cues ? idx(t) : -1; return i < 0 ? '' : cues[i][1]; };
    function cue(t) {
      const i = idx(t); if (i === now) return;
      list.children[now]?.classList.remove('on'); now = i;
      const r = list.children[i]; r?.classList.add('on');
      $('.say', el).textContent = i < 0 ? '' : cues[i][1];
      if (r && follow) center(r);
    }
    const center = (r, hard) => { const y = r.offsetTop - list.clientHeight * .36 + r.offsetHeight / 2, far = Math.abs(y - list.scrollTop) > list.clientHeight * 1.5; list.scrollTo({ top: Math.max(0, y), behavior: hard || far || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
    const flags = () => {
      if (!cues) return;
      $$('.cue.has', list).forEach(r => r.classList.remove('has'));
      for (const n of Store.notesOn(id)) list.children[Math.max(0, idx(n.t))]?.classList.add('has');
    };
    Player.cues(x).then(c => {
      if (gone) return; cues = c;
      if (!c) { list.innerHTML = '<p class="none">这一集没有字幕。书签和批注照样能用，只记时间。</p>'; vp.classList.add('nocue'); return; }
      list.innerHTML = c.map(([s, t], i) => `<button type="button" class="cue" data-i="${i}"><span class="num">${UI.clock(s)}</span><span>${esc(t)}</span></button>`).join('');
      now = -1; flags(); cue(P.time()); const r = list.children[now]; if (r) center(r, true);
    }, () => { if (!gone) list.innerHTML = '<p class="none">字幕还没存进这台设备，联网后再打开就有。</p>'; });
    list.addEventListener('click', e => {
      const b = e.target.closest('.cue'); if (!b) return; const t = cues[+b.dataset.i][0] + .02;
      if (vp.classList.contains('aligning')) { align(false); follow = true; $('.follow', el).hidden = true; P.align(t); } else jump(t, true);
    });
    /** 对准：点现在正在讲的那句，只拨表，不重放 */
    const align = v => { v = v && !!cues; vp.classList.toggle('aligning', v); if (v) { if (vp.dataset.tab !== 'cues') tab('cues'); say('<span>点一下现在正在讲的那句字幕</span><button type="button" class="b">取消</button>', () => align(false)); } else say(''); };
    const loose = () => { if (follow && cues) { follow = false; $('.follow', el).hidden = false; } };
    list.addEventListener('wheel', loose, { passive: true }); list.addEventListener('touchmove', loose, { passive: true });
    $('.follow', el).onclick = () => { follow = true; $('.follow', el).hidden = true; const r = list.children[now]; if (r) center(r); };

    /* ---------- 书签和批注 ---------- */
    const tab = t => { vp.dataset.tab = t; $$('.vtabs button', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t)); if (t === 'cues') { const r = list.children[now]; if (r && follow) center(r, true); } };
    const mark = () => {
      const t = Math.max(0, Math.round((P.time() - 5) * 10) / 10), n = Store.addNote({ on: id, kind: 'mark', t, text: '', quote: cueAt(t) });
      lit = n; UI.toast(`在${UI.clock(t)}加了书签`, { t: '撤销', do: () => Store.removeNote(n) });
    };
    /* 时间自己填：先按播放了多久估一个，照着画面上的时间改准 */
    const clockBox = t => `<p class="at"><input id="at-m" type="text" inputmode="numeric" maxlength="3" value="${Math.floor(t / 60)}" aria-label="分">分<input id="at-s" type="text" inputmode="numeric" maxlength="2" value="${String(Math.floor(t % 60)).padStart(2, '0')}" aria-label="秒">秒<small>照画面上的时间改准</small></p>`;
    const clockOf = () => clamp((+$('#at-m', host).value || 0) * 60 + (+$('#at-s', host).value || 0), 0, D);
    const clockOn = f => $$('.at input', host).forEach(i => { i.onfocus = () => i.select(); i.oninput = f; });
    function write() {
      if (document.fullscreenElement) return document.exitFullscreen().then(write, () => {}); // 全屏时写字的框在后面，看不见也点不进去
      if ($('form', host)) return $('textarea', host)?.focus();
      if (bili) return note2();
      const at = P.time(), t = Math.round(at * 10) / 10, q = cueAt(at), key = Store.newId(); was = P.playing(); if (was) P.pause();
      host.innerHTML = `<form class="cp"><p class="cq"><b class="num">${UI.clock(t)}</b>${esc(q)}</p><textarea rows="4" placeholder="写下你的想法" aria-label="批注内容"></textarea><p class="btns"><button class="b red">存下</button><button type="button" class="b" data-no>不写了</button></p></form>`;
      vp.classList.add('writing'); $('textarea', host).focus({ preventScroll: true });
      const box = $('textarea', host), end = () => { Store.setDraft(null); host.innerHTML = ''; vp.classList.remove('writing'); if (was) P.play(); };
      box.oninput = () => Store.setDraft({ id: key, x: { on: id, kind: 'note', t, text: box.value.trim(), quote: q } });
      $('[data-no]', host).onclick = end;
      $('form', host).onsubmit = e => { e.preventDefault(); const text = box.value.trim(); lit = Store.addNote({ on: id, kind: text ? 'note' : 'mark', t, text, quote: q }, key); end(); UI.toast(text ? '批注存好了' : '没写字，存成书签了'); };
      $('textarea', host).onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('form', host).requestSubmit(); if (e.key === 'Escape') { e.stopPropagation(); end(); } };
    }
    function note2() {
      const key = Store.newId(), g = P.time(), end = () => { Store.setDraft(null); host.innerHTML = ''; vp.classList.remove('writing'); };
      host.innerHTML = `<form class="cp">${clockBox(g)}<p class="cq say1"></p><textarea rows="4" placeholder="写下你的想法" aria-label="批注内容"></textarea><p class="btns"><button class="b red">存下</button><button type="button" class="b" data-no>不写了</button></p></form>`; vp.classList.add('writing');
      const box = $('textarea', host), x1 = () => { const t = clockOf(), text = box.value.trim(); return { on: id, kind: text ? 'note' : 'mark', t, text, quote: cueAt(t) }; }, show = () => { $('.say1', host).textContent = cueAt(clockOf()); if (box.value.trim()) Store.setDraft({ id: key, x: x1() }); };
      clockOn(show); show(); box.oninput = show; box.focus({ preventScroll: true }); $('[data-no]', host).onclick = end;
      $('form', host).onsubmit = e => { e.preventDefault(); const v = x1(); lit = Store.addNote(v, key); end(); UI.toast(v.text ? '批注存好了' : '没写字，存成书签了'); };
      box.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('form', host).requestSubmit(); if (e.key === 'Escape') { e.stopPropagation(); end(); } };
    }
    Notes.clicks($('.nl', el), n => { lit = n; draw(); jump(Store.note(n).t, true); });

    /* ---------- 看过、下一集 ---------- */
    function nextUp() {
      const n = Store.nextTodo(id), box = $('.nextup', el); if (!n) { box.hidden = false; box.innerHTML = '<p>全部看完了。</p>'; return; }
      const nm = Store.name(n);
      box.hidden = false;
      box.innerHTML = `<p>这一集看完了。${Store.isVideo(n) ? `下一集：<b>${Store.L[n].in === x.in ? '' : esc(Store.seriesOf(n).s)}第${Store.L[n].n}集，${esc(nm.t)}</b>` : `视频都看完了，接着看：<b>《${esc(nm.t)}》</b>`}</p><button type="button" class="b red" data-go="${Store.isVideo(n) ? n : n + '-p' + Store.posOf(n)}">接着看</button>`;
    }
    const draw = () => {
      const v = Store.done(id), ns = Store.notesOn(id);
      App.paint($('.seen', el), `${UI.state(v, Store.frac(id))}<span>${v ? '看过' : '没看'}</span>`); $('.seen', el).setAttribute('aria-pressed', v);
      App.paint($('.cnt', el), String(ns.length || ''));
      App.paint($('.nl', el), ns.length ? `<ul class="nlist">${ns.map(n => Notes.row(n, false, true)).join('')}</ul>` : `<p class="none">还没有。看到想记的地方，点「批注」${bili ? '' : '或「书签」'}。</p>`);
      $$('.nl .lit', el).forEach(r => r.classList.remove('lit')); if (lit) $(`.nl [data-note="${lit}"]`, el)?.classList.add('lit');
      ticks(); flags(); links();
    };
    const links = () => { const t = Math.floor(P.time()); const y = $('[data-yt]', el), b = $('[data-bili]', el); if (y) y.href = `https://www.youtube.com/watch?v=${x.yt}&t=${t}s`; if (b) b.href = `https://www.bilibili.com/video/${x.bv}?p=${x.p}&t=${t}`; };
    $('.links', el).addEventListener('pointerdown', links);

    const act = { align: () => align(!vp.classList.contains('aligning')), play: () => (P.playing() ? P.pause() : P.play()), back5: () => jump(P.time() - 5, P.playing()), fwd5: () => jump(P.time() + 5, P.playing()), mark, note: write, hop: () => settleAway(true), stick: () => settleAway(false), rate: () => setRate(RATES[(RATES.indexOf(+$('[data-rate][aria-pressed=true]', el)?.dataset.rate || 1) + 1) % RATES.length]), next: () => nid && App.go(Store.isVideo(nid) ? nid : `${nid}-p${Store.posOf(nid)}`, { play: P.playing() }) };
    const setRate = r => { if (!bili) Store.setPref('rate', r); P.rate(r); rates(r); if (bili) UI.toast(`字幕按${r}倍走。画面里的倍速也要调成${r}倍`); };
    vp.addEventListener('click', e => {
      const b = e.target.closest('[data-do],[data-rate],[data-tab],[data-back],.seen'); if (!b || b === vp) return;
      if (b.dataset.do) act[b.dataset.do]();
      else if (b.dataset.rate) setRate(+b.dataset.rate);
      else if (b.dataset.back !== undefined && !b.closest('[data-note]')) App.back();
      else if (b.dataset.tab && b.closest('.vtabs')) tab(b.dataset.tab);
      else if (b.classList.contains('seen')) { const v = !Store.done(id); Store.setDone(id, v); held = v; played = 0; saved = P.time(); }
    });
    $$('[data-do=play]', el)[0].innerHTML = UI.icon('play');
    rates(bili ? 1 : Store.prefs.rate);
    paintTime(T0); draw();
    if (opt.play) P.play();
    const off = Store.on(() => { elsewhere(); draw(); }), hide = () => { if (document.hidden) keep(); };
    document.addEventListener('visibilitychange', hide);
    return {
      same: n => n.v === 'video' && n.id === id,
      focus(n, o) { const back = look && !o.review; look = !!o.review; if (o.note) { lit = o.note; draw(); } if (o.t !== undefined) jump(o.t, true); else if (back) jump(Store.posOf(id), true); },
      stay() { look = false; news = Store.watch(id); settleAway(false); },
      resize() { const r = list.children[now]; if (r && follow) center(r, true); },
      key(e) { const f = { ' ': act.play, ArrowLeft: act.back5, ArrowRight: act.fwd5, b: mark, B: mark, n: write, N: write, f: P.full, F: P.full, m: P.mute, M: P.mute }[e.key]; // F全屏、M静音本来归YouTube管，键盘要回来以后得自己接
        if (bili && e.key.startsWith('Arrow')) return; /* 每跳一次都要重新打开画面，不能连着按 */ if (f && !(e.key === ' ' && e.target.closest?.('button'))) { e.preventDefault(); f(); } },
      leave() { if ($('textarea', host)?.value.trim()) { was = false; $('form', host).requestSubmit(); } Store.setDraft(null); keep(); gone = true; off(); document.removeEventListener('visibilitychange', hide); P.destroy(); },
    };
  }
  return { show };
})();
