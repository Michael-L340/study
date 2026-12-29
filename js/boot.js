/* 启动：装好离线外壳 → 输过密码就直接进，没输过就先输密码 → 取目录 → 打开网站。
   网站本身是公开的空壳，书名、书和批注都在输对密码以后才从私有仓库取。 */
(async () => {
  const main = $('#main'), parts = ['pages', 'store', 'player', 'home', 'toc', 'video', 'pick', 'book', 'notes', 'settings', 'app'];
  const script = n => new Promise((ok, no) => { const s = document.createElement('script'); s.src = `js/${n}.js`; s.onload = ok; s.onerror = () => no(new Error(n)); setTimeout(() => no(new Error(n)), 20000); document.head.append(s); });

  /** 有新版就在打开的这一刻换上，用着的时候不换 */
  const shell = async () => {
    if (!('serviceWorker' in navigator) || window.NO_SW) return;
    try {
      const r = await Promise.race([navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }), new Promise(ok => setTimeout(ok, 4000))]);
      if (r?.waiting && navigator.serviceWorker.controller) { const done = new Promise(ok => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })); r.waiting.postMessage('go'); await Promise.race([done, new Promise(ok => setTimeout(ok, 1500))]); location.reload(); await new Promise(() => {}); }
    } catch { /* 装不上也能用，只是断网打不开 */ }
  };

  const DEAD = '密码没错，是里面的钥匙失效了。照下面三步建一把新的，书和记录都还在。';
  /** dead：密码没错，是里面的钥匙失效了，直接把换钥匙的步骤摊开 */
  const door = (say = '', dead = false) => new Promise(ok => {
    clearTimeout(window.bootTimer);
    main.innerHTML = `<section class="door scroll"><form class="in-pw"><h1>交易学习</h1><p class="hint">输一次密码，这台设备以后直接打开。</p>
        <input type="text" name="username" autocomplete="username" value="study" tabindex="-1" aria-hidden="true" class="ghost">
        <input id="dr-pw" type="password" autocomplete="current-password" placeholder="密码" aria-label="密码" required><button class="go">打开</button><p class="say" role="status">${esc(say)}</p></form>
      <details${dead ? ' open' : ''}><summary>密码忘了，或者钥匙失效了</summary><p>书和记录都还在你的GitHub里，重新建一把钥匙就能打开。</p>
        <ol class="steps"><li><a target="_blank" rel="noopener" href="https://github.com/settings/personal-access-tokens/new?name=study&expires_in=none&contents=write">去GitHub建钥匙</a>，名字、不过期、读写权限都已经填好。</li><li>「Repository access」选「Only select repositories」，只选<b>study-data</b>。</li><li>点最下面的生成，复制，回来贴在这里。</li></ol>
        <form class="in-key"><input id="dr-key" type="password" autocomplete="off" placeholder="贴新钥匙" aria-label="新钥匙" required><button class="b">用这把钥匙打开</button></form><p class="say" role="status"></p></details></section>`;
    const run = (f, busy, job) => { $(f, main).onsubmit = async e => { e.preventDefault(); const b = $('button', e.target), s = f === '.in-pw' ? $('.in-pw .say', main) : $('details>.say', main), was = b.textContent; b.disabled = true; b.textContent = busy; s.textContent = ''; try { await job(); return ok(); } catch (x) { s.textContent = x.message; } b.disabled = false; b.textContent = was; }; };
    run('.in-pw', '正在打开……', async () => { let v; try { v = await Hub.login($('#dr-pw', main).value); } catch (x) { throw new Error(x.status === 404 ? '网站上还没有放钥匙，展开下面这一栏，自己建一把。' : '连不上，看看网络再试。'); } if (!v) { $('#dr-pw', main).value = ''; throw new Error('密码不对，再试一次。'); }
      // 密码对了，再试试里面的钥匙还能不能用
      try { await Hub.list(); } catch (x) { if (x.status === 401 || x.status === 404) { await Hub.logout(); $('details', main).open = true; throw new Error(DEAD); } } });
    run('.in-key', '正在试……', async () => { const m = await Hub.paste($('#dr-key', main).value.trim()); if (m) throw new Error(m); pasted = true; });
  });

  let pasted = false;
  const wait = m => { main.innerHTML = `<p class="loading">${esc(m)}</p>`; };
  const catalog = async () => {
    for (;;) {
      wait('正在取目录……');
      try { const c = await Hub.json('catalog.json'); await Local.put('kv', 'catalog', c); return c; }
      catch (e) {
        if (e.status === 401 || e.status === 404) { await Hub.logout(); await door(DEAD, true); continue; }
        await new Promise(ok => { main.innerHTML = `<p class="loading">${e.status === 0 ? '连不上GitHub，看看网络。' : '目录没取到。'}<br><br><button type="button" class="b">再试一次</button></p>`; $('button', main).onclick = ok; });
      }
    }
  };

  await shell(); clearTimeout(window.bootTimer);
  if (!await Hub.resume()) await door();
  const had = await Local.get('kv', 'catalog'), was = JSON.stringify(had); // 打开以后网站会往目录里添东西，要先记下原来的样子才好比
  window.CATALOG = had || await catalog();
  wait('正在打开……');
  try { for (const n of parts) await script(n); } catch { main.innerHTML = '<p class="loading">网站没载完整，看看网络。<br><br><button type="button" class="b">再试一次</button></p>'; $('button', main).onclick = () => location.reload(); return; }
  App.start(); setTimeout(Pages.tidy, 5000);
  if (pasted) UI.toast('进来了。这把钥匙只管这台设备，别的设备也要贴一次');
  navigator.storage?.persist?.().catch(() => {});
  // 目录有更新就先存下，下次打开用新的
  if (had) Hub.json('catalog.json').then(async c => { if (JSON.stringify(c) !== was) { await Local.put('kv', 'catalog', c); UI.toast('资料有更新', { t: '刷新看看', do: () => location.reload() }); } }, () => {});
})();
