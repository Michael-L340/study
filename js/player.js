/* 播放器：YouTube官方内嵌播放器 */
const Player = (() => {
  /** 字幕：[[秒,"句子"],…]，没有就返回null，取不到就报错 */
  const cues = async x => {
    if (!x.sub) return null;
    const k = `sub/${x.id}@${x.sub}`; let c = await Local.get('kv', k);
    if (!c) { c = await Hub.json(`subs/${x.id}.json`); Local.put('kv', k, c); }
    return c;
  };

  /* YouTube写法按实测来：点字幕用seekTo加playVideo；报错后seekTo会失灵，要换loadVideoById；只有真的在播时才认时间。 */
  let api;
  /** 没连上就把半截的东西清干净，下次能从头再来 */
  const loadApi = () => api ||= new Promise((ok, no) => {
    const s = document.createElement('script'); let tm, over = false;
    const bad = () => { if (over) return; over = true; clearTimeout(tm); s.remove(); if (!window.YT?.Player) window.YT = undefined; api = null; no(); };
    window.onYouTubeIframeAPIReady = () => { if (!over) { over = true; clearTimeout(tm); ok(window.YT); } };
    s.src = 'https://www.youtube.com/iframe_api'; s.onerror = bad; tm = setTimeout(bad, 15000); document.head.append(s);
  });
  /* 跳转、接着放的时候，YouTube会把标题、暂停键、更多视频盖在画面上4秒，官方没有给开关（2026-12-29查过它的代码：一缓冲就显示）。
     办法：把它的框放大很多倍，再缩回原来的大小来显示，上下留出的黑边裁掉。画面还是那么大，它的字和按钮要么在黑边里，要么小得看不见。
     鼠标动到画面上、手指点一下画面，就换回原样，它自己的按钮照常能用；下次跳转再收起来。 */
  const CR = !!navigator.userAgentData, [K, PAD] = CR ? [16, 10] : [4, 8]; // 放大几倍（只能用2、4、8、16，别的倍数画面中间会多一条横线）、上下各留几个画面高。苹果的浏览器放太大费内存，少放一点
  function quiet(host, x, { p, state, gone }) {
    const lid = document.createElement('i'), hover = matchMedia('(hover:hover)').matches;
    let on = false, todo = null, from = null, kind = '', ar = 16 / 9; // todo：正在换尺寸，要做的事先排着
    lid.className = 'lid'; host.append(lid);
    const frame = () => $('iframe', host), im = new Image();
    // 画面真正的宽高比，看它的第一帧就知道：有的短视频是竖的。没有这张图时它会给一张120宽的灰图
    im.onload = () => { if (im.naturalWidth > 120) ar = im.naturalWidth / im.naturalHeight; if (on && !todo) size(); }; im.src = `https://i.ytimg.com/vi/${x.yt}/frame0.jpg`;
    const size = () => {
      const f = frame(); if (!f) return; host.classList.toggle('quiet', on); if (!on) { f.style.cssText = ''; return; }
      const { width: W, height: H } = host.getBoundingClientRect(), v = Math.min(W, H * ar); // v：画面本来有多宽
      const w = 2 * Math.round(v * K / 2), h = 4 * Math.round(H * K * (1 + 2 * PAD) / 4), s = v / w; // 取整也是为了不出横线
      f.style.cssText = `inset:auto;left:${(W - v) / 2}px;top:${(H - h * s) / 2}px;width:${w}px;height:${h}px;max-width:none;transform-origin:0 0;transform:scale(${s})`;
    };
    /** 换尺寸。换的那一下会黑一帧，能垫住就先用旧画面垫着，等它排好 */
    const swap = (v, then) => {
      on = v; from = null; const q = todo = [then]; let ran = false;
      const run = () => { if (ran) return; ran = true; if (todo === q) todo = null; if (gone()) return; size(); q.forEach(f => f?.()); };
      if (!CR || !document.startViewTransition || document.hidden) return run();
      const t = document.startViewTransition(run); // 旧画面盖多久写在样式表的hold里；实测它60毫秒内排好
      t.ready.catch(() => {}); t.finished.catch(() => {}); setTimeout(run, 400);
    };
    const run = f => { if (todo) todo.push(f); else f(); };
    const show = then => { if (on) swap(false, then); else if (then) run(then); };
    lid.onpointerdown = e => { kind = e.pointerType; };
    lid.onpointermove = e => { if (e.pointerType !== 'mouse') return; from ||= [e.screenX, e.screenY]; if (Math.hypot(e.screenX - from[0], e.screenY - from[1]) > 6) show(); }; // 鼠标没动、只是底下换了东西，不算
    // 鼠标没动就点：和点YouTube的画面一样，暂停或继续。手指点：把它的按钮叫出来，原地跳一下它就会出来
    lid.onclick = () => { if (kind === 'mouse') return state() === 1 ? p().pauseVideo() : p().playVideo(); show(() => { if (state() === 1) p().seekTo(p().getCurrentTime(), true); else p().playVideo(); }); };
    /* 点过画面以后键盘归它管，左右键一跳10秒还弹按钮。把键盘要回来，等这一下点完再要。用Tab键走进去的不管 */
    let tab = 0; const keys = e => { if (e.key === 'Tab') tab = Date.now(); };
    const back = () => { if (Date.now() - tab > 500) setTimeout(() => { const f = frame(); if (!gone() && f && document.activeElement === f && document.fullscreenElement !== f) { f.blur(); window.focus(); } }, 350); };
    if (hover) { addEventListener('blur', back); addEventListener('keydown', keys, true); }
    const ro = new ResizeObserver(() => { if (on && !todo) size(); }); ro.observe(host);
    return { run, show, hide(f) { if (on || todo || document.fullscreenElement === frame()) run(f); else swap(true, f); }, off() { ro.disconnect(); removeEventListener('blur', back); removeEventListener('keydown', keys, true); } };
  }

  function youtube(host, x, { start, rate, on }) {
    host.innerHTML = '<div class="yt"></div><p class="load">正在连YouTube</p>';
    const tip = $('.load', host), pane = quiet(host, x, { p: () => p, state: () => st, gone: () => gone || !p });
    let p, dead = false, gone = false, began = false, last = start, real = start, D = x.d, poll, st = -1, speed = rate, stuck = 0, wait = 0, wantAt = 0, ready = false, aim = null, slow; // aim：还没连上时点的那一句，连上后从那里开始
    const url = t => `https://www.youtube.com/watch?v=${x.yt}&t=${Math.floor(t)}s`;
    // 提示放在播放器下面，不盖住播放器
    const fail = (m, again = true) => on.trouble?.(m, url(last), again ? () => { if (!dead && st === 1) dead = true; stuck = wait = 0; go(last); } : null);
    const go = t => {
      last = t; tip.hidden = true; wantAt = Date.now();
      if (!ready) { aim = t; return; }
      if (dead) { dead = false; pane.show(() => p.loadVideoById({ videoId: x.yt, startSeconds: t })); } else calm(() => { p.seekTo(t, true); p.playVideo(); });
    };
    /** 放起来过以后，跳转和接着放都先把画面收干净。第一次放不收：手机上要点它自己的画面才放得起来 */
    const calm = f => { if (began) pane.hide(f); else pane.run(f); };
    const lost = () => { if (gone) return; pane.show(); began = false; clearTimeout(slow); clearInterval(poll); try { p?.destroy(); } catch { /* 还没载完 */ } p = null; tip.hidden = true; on.state('pause'); on.trouble?.('连不上YouTube，看看翻墙开了没有', url(last), make); };
    const make = () => { tip.hidden = false; if (!$('.yt', host)) host.insertAdjacentHTML('afterbegin', '<div class="yt"></div>'); loadApi().then(YT => {
      if (gone) return;
      slow = setTimeout(lost, 15000);
      p = new YT.Player($('.yt', host), {
        videoId: x.yt, playerVars: { playsinline: 1, rel: 0, fs: /iPhone/.test(navigator.userAgent) ? 0 : 1, origin: location.origin, start: Math.floor(start) },
        events: {
          onReady() { ready = true; clearTimeout(slow); tip.hidden = true; D = p.getDuration() || D; p.setPlaybackRate(speed); on.ready(D); const t = aim; aim = null; if (wantAt) wantAt = Date.now(); if (t !== null) { last = t; p[wantAt ? 'loadVideoById' : 'cueVideoById']({ videoId: x.yt, startSeconds: t }); } else if (wantAt) p.playVideo(); },
          onStateChange(e) {
            st = e.data; if (st === 1) { began = true; D = p.getDuration() || D; wantAt = 0; tip.hidden = true; if (p.getPlaybackRate() !== speed) p.setPlaybackRate(speed); }
            on.state(st === 1 ? 'play' : st === 3 ? 'wait' : 'pause');
            if (st < 1 || st === 5) pane.show(); // 放完、还没放：它有自己的画面要给人看
            if (st === 0) on.ended();
          },
          onError(e) { dead = true; pane.show(); on.state('pause'); const no = [101, 150].includes(e.data); fail(no ? '这一集不让在别的网站里播' : `视频断了，错误${e.data}`, !no); },
          onAutoplayBlocked() { on.blocked?.(); },
          onPlaybackRateChange(e) { on.rate(e.data); },
        },
      });
      poll = setInterval(() => {
        if (!ready) return;
        if (st === 1) { const t = p.getCurrentTime(); if (Date.now() - wantAt < 1500 && Math.abs(t - last) > 2.5) return; /* 刚跳完它报的还是旧位置，拿来用的话连点几下会少跳 */ stuck = t === last ? stuck + 1 : 0; last = real = t; on.tick(t); if (stuck === 15) pane.show(); if (stuck === 25) fail('画面不动了'); wait = 0; }
        else if (st === 3) { if (++wait === 40) { pane.show(); fail('一直在缓冲'); } }
        else if (wantAt && Date.now() - wantAt > 3000 && st !== 3) { wantAt = 0; pane.show(); on.blocked?.(); }
      }, 200);
    }, lost); };
    make();
    return {
      kind: 'youtube', time: () => last, /** 真正播到过的地方；报错、缓冲时不算 */ seen: () => real, dur: () => D, playing: () => st === 1 || st === 3,
      play() { if (dead) go(last); else { wantAt = Date.now(); if (p?.playVideo) calm(() => p.playVideo()); } }, pause() { wantAt = 0; pane.run(() => p?.pauseVideo?.()); },
      seek(t, play) { t = clamp(t, 0, D || t); last = t; if (!ready) aim = t; if (play || dead) go(t); else if (p?.seekTo) calm(() => p.seekTo(t, true)); on.tick(t); },
      rate(r) { speed = r; p?.setPlaybackRate?.(r); on.rate(r); },
      full() { if (document.fullscreenElement) document.exitFullscreen(); else host.requestFullscreen?.().catch(() => {}); }, mute() { if (p?.isMuted?.()) p.unMute(); else p?.mute?.(); },
      destroy() { gone = true; pane.off(); host.classList.remove('quiet'); clearInterval(poll); clearTimeout(slow); try { p?.destroy(); } catch { /* 还没载完 */ } host.innerHTML = ''; },
    };
  }

  /* B站的内嵌播放器。它不往外报播到第几秒，也不听外面的暂停和跳转，能做的只有：从第几秒开始重新打开。
     所以时间是自己算的：从画面放起来那一刻开始计时。能察觉的动作都算进去：点进画面、全屏、切到后台。
     卡顿察觉不到，会慢慢对不上，用align对准。每次重新打开，画面都回到1倍速，这边也跟着回到1倍。 */
  function bili(host, x, { start, exact, on }) { // exact：从批注跳来的，就从那一秒放；接着上次看的，往前退5秒
    const finger = matchMedia('(hover:none)').matches, LAG = finger ? 1.5 : 1; // 点了以后到真的放起来，大约差这么久
    let last = !exact && start > 8 ? start - 5 : start, t0 = 0, speed = 1, f = null, gone = false, full = 0, saved = null; // t0：计时起点，0是没在走
    const time = () => t0 ? clamp(last + Math.max(0, Date.now() - t0) / 1000 * speed, 0, x.d) : last;
    const hold = () => { last = time(); t0 = 0; }, run = (lag = 0) => { t0 = Date.now() + lag * 1000; saved = null; on.ask(''); on.state('play'); };
    const reset = () => { if (speed !== 1) { speed = 1; on.rate(1); } };
    const load = (play, quiet) => { // quiet：刚建好时页面还没准备好，先不通知
      hold(); reset(); saved = null;
      host.innerHTML = `<iframe src="https://player.bilibili.com/player.html?isOutside=true&bvid=${x.bv}&p=${x.p || 1}&t=${Math.floor(last)}&autoplay=${play ? 1 : 0}&danmaku=0" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation" title="B站播放器"></iframe>`; const me = f = host.firstChild;
      if (play) { on.state(finger ? 'pause' : 'wait'); if (finger) on.ask('tap', () => run()); else f.onload = () => { if (!gone && f === me && !t0) run(LAG); }; } else if (!quiet) on.state('pause');
    };
    /** 停住：B站的画面从外面停不了，只能先收起来，接着放时再从这里打开 */
    const cover = () => { hold(); on.tick(last); f = null; host.innerHTML = `<button type="button" class="bcover"><b class="num">${UI.clock(last)}</b><span>停在这里，点一下接着放</span></button>`; host.firstChild.onclick = () => load(true); on.ask(''); on.state('pause'); };
    /* 手指或鼠标点进了画面：没在放就当开始放；电脑上点画面就是暂停或继续，全屏除外；手机上点一下只是叫出按钮，所以问一句 */
    const tapped = () => setTimeout(() => {
      const me = f; if (gone || !f || document.activeElement !== f) return;
      setTimeout(() => { if (f === me && !document.fullscreenElement) { me.blur(); window.focus(); } }, 350); // 把焦点要回来，下次点画面才察觉得到；要等这一下点完，不然会打断它
      if (!t0) { // 停住以后又点：多半是接着放，但B站有时点了画面并不接着放，所以留一个退路
        const again = saved, at = last; run(again ? 0 : LAG);
        if (again) on.ask('resumed', () => { t0 = 0; last = at; saved = again; on.ask(''); on.tick(at); on.state('pause'); }); return;
      }
      if (finger) { on.ask('maybe', () => { hold(); saved = {}; on.ask(''); on.state('pause'); }); return; }
      const was = { t0, last }, at = time(); setTimeout(() => {
        if (gone || Date.now() - full < 900 || t0 !== was.t0) return; last = at; t0 = 0; saved = was; on.state('pause');
        on.ask('paused', () => { ({ t0, last } = was); saved = null; on.ask(''); on.state('play'); });
      }, 420);
    });
    const fs = () => { full = Date.now(); }, away = () => { if (finger && document.hidden && t0) { hold(); saved = {}; on.state('pause'); on.ask('tap', () => run()); } };
    addEventListener('blur', tapped); document.addEventListener('fullscreenchange', fs); document.addEventListener('visibilitychange', away);
    const poll = setInterval(() => { if (!t0 || Date.now() < t0) return; const t = time(); on.tick(t); if (t >= x.d) { hold(); on.state('pause'); on.ended(); } }, 250);
    load(false, true);
    return {
      kind: 'bili', time, seen: time, dur: () => x.d, playing: () => !!t0,
      play() { if (t0) return; if (finger && f) on.ask('tap', () => run()); else load(true); }, pause: cover,
      seek(t, play) { t = clamp(t, 0, x.d); t0 = 0; last = t; if (f || play) load(true); else cover(); on.tick(t); },
      /** 现在正在讲的是第t秒：只拨表，不动画面 */
      align(t) { last = t; run(); on.tick(t); },
      rate(r) { hold(); const go = !!f && !saved; speed = r; if (go) t0 = Date.now(); on.rate(r); }, full() {},
      destroy() { gone = true; clearInterval(poll); removeEventListener('blur', tapped); document.removeEventListener('fullscreenchange', fs); document.removeEventListener('visibilitychange', away); host.innerHTML = ''; },
    };
  }
  return { cues, open: (host, x, o) => (Store.seriesOf(x.id).host === 'bili' ? bili : youtube)(host, x, o) };
})();
