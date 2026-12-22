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
  function youtube(host, x, { start, rate, on }) {
    host.innerHTML = '<div class="yt"></div><p class="load">正在连YouTube</p>';
    const tip = $('.load', host);
    let p, dead = false, gone = false, last = start, real = start, D = x.d, poll, st = -1, speed = rate, stuck = 0, wait = 0, wantAt = 0, ready = false, aim = null, slow; // aim：还没连上时点的那一句，连上后从那里开始
    const url = t => `https://www.youtube.com/watch?v=${x.yt}&t=${Math.floor(t)}s`;
    // 提示放在播放器下面，不盖住播放器
    const fail = (m, again = true) => on.trouble?.(m, url(last), again ? () => { if (!dead && st === 1) dead = true; stuck = wait = 0; go(last); } : null);
    const go = t => {
      last = t; tip.hidden = true; wantAt = Date.now();
      if (!ready) { aim = t; return; }
      if (dead) { dead = false; p.loadVideoById({ videoId: x.yt, startSeconds: t }); } else { p.seekTo(t, true); p.playVideo(); }
    };
    const lost = () => { if (gone) return; clearTimeout(slow); clearInterval(poll); try { p?.destroy(); } catch { /* 还没载完 */ } p = null; tip.hidden = true; on.state('pause'); on.trouble?.('连不上YouTube，看看翻墙开了没有', url(last), make); };
    const make = () => { tip.hidden = false; if (!$('.yt', host)) host.insertAdjacentHTML('afterbegin', '<div class="yt"></div>'); loadApi().then(YT => {
      if (gone) return;
      slow = setTimeout(lost, 15000);
      p = new YT.Player($('.yt', host), {
        videoId: x.yt, playerVars: { playsinline: 1, rel: 0, fs: /iPhone/.test(navigator.userAgent) ? 0 : 1, origin: location.origin, start: Math.floor(start) },
        events: {
          onReady() { ready = true; clearTimeout(slow); tip.hidden = true; D = p.getDuration() || D; p.setPlaybackRate(speed); on.ready(D); const t = aim; aim = null; if (wantAt) wantAt = Date.now(); if (t !== null) { last = t; p[wantAt ? 'loadVideoById' : 'cueVideoById']({ videoId: x.yt, startSeconds: t }); } else if (wantAt) p.playVideo(); },
          onStateChange(e) {
            st = e.data; if (st === 1) { D = p.getDuration() || D; wantAt = 0; tip.hidden = true; if (p.getPlaybackRate() !== speed) p.setPlaybackRate(speed); }
            on.state(st === 1 ? 'play' : st === 3 ? 'wait' : 'pause');
            if (st === 0) on.ended();
          },
          onError(e) { dead = true; on.state('pause'); const no = [101, 150].includes(e.data); fail(no ? '这一集不让在别的网站里播' : `视频断了，错误${e.data}`, !no); },
          onAutoplayBlocked() { on.blocked?.(); },
          onPlaybackRateChange(e) { on.rate(e.data); },
        },
      });
      poll = setInterval(() => {
        if (!ready) return;
        if (st === 1) { const t = p.getCurrentTime(); stuck = t === last ? stuck + 1 : 0; last = real = t; on.tick(t); if (stuck === 25) fail('画面不动了'); wait = 0; }
        else if (st === 3) { if (++wait === 40) fail('一直在缓冲'); }
        else if (wantAt && Date.now() - wantAt > 3000 && st !== 3) { wantAt = 0; on.blocked?.(); }
      }, 200);
    }, lost); };
    make();
    return {
      kind: 'youtube', time: () => last, /** 真正播到过的地方；报错、缓冲时不算 */ seen: () => real, dur: () => D, playing: () => st === 1 || st === 3,
      play() { if (dead) go(last); else { wantAt = Date.now(); p?.playVideo?.(); } }, pause() { wantAt = 0; p?.pauseVideo?.(); },
      seek(t, play) { t = clamp(t, 0, D || t); last = t; if (!ready) aim = t; if (play || dead) go(t); else p?.seekTo?.(t, true); on.tick(t); },
      rate(r) { speed = r; p?.setPlaybackRate?.(r); on.rate(r); },
      full() { host.requestFullscreen?.().catch(() => {}); },
      destroy() { gone = true; clearInterval(poll); clearTimeout(slow); try { p?.destroy(); } catch { /* 还没载完 */ } host.innerHTML = ''; },
    };
  }
  return { cues, open: youtube };
})();
