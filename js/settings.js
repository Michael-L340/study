/* 设置：同步、这台设备、备份 */
const Settings = (() => {
  const say = { ok: '手机和电脑看到的是同一份。', busy: '正在和云端对一遍。', off: '没网时照样能写批注，联网后自动传上去。', wait: '过一分钟会自动再试，写的东西都还在这台设备里。', key: '钥匙打不开了，点下面重新输密码，或者贴一把新钥匙。写的东西都在，不会丢。', broken: '云端有个记录文件坏了，我没有动它，别的都同步好了。GitHub上能找回它的旧版本。', old: '另一台设备用的是新版。关掉网站重新打开，就会换成新版。', full: '写的东西一刷新就没了，先下载一份备份。' };
  const sync = () => { const s = Store.Sync; return `<span class="sync ${s.state}">${App.syncText()}</span>`; };
  const top = () => `<h3>同步</h3><p>${sync()}</p><p class="hint">${say[Store.Sync.state]}</p><p class="btns">${Store.Sync.state === 'key' ? '<button type="button" class="b red" data-again>重新输密码，或贴新钥匙</button>' : '<button type="button" class="b" data-now>现在同步一次</button>'}</p>`;
  const html = () => `<section class="s-top">${top()}</section>
    <section><h3>备份</h3><p class="hint">进度、批注和书签都在里面。</p><p class="btns"><button type="button" class="b" data-save>下载一份备份</button></p></section>
    <section><h3>这台设备</h3><p class="hint">看过的书页存在这里，断网也能看。退出登录会把它们和密码一起清掉，云端的不动。</p><p class="btns"><button type="button" class="b" data-out>退出登录</button></p></section>
    <p class="hint ver">版本${esc(window.VERSION || '')}</p>`;
  const save = async () => {
    const f = new File([JSON.stringify(Store.dump(), null, 1)], `交易学习备份-${new Date().toLocaleDateString('sv')}.json`, { type: 'application/json' });
    if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* 自己取消的 */ } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); UI.toast('备份在下载文件夹里');
  };
  function show() {
    UI.sheet('设置', html(), el => {
      el.classList.add('sets');
      el.addEventListener('click', async e => {
        if (e.target.closest('[data-now]')) Store.Sync.now();
        if (e.target.closest('[data-save]')) save();
        // 只换钥匙，写的东西一条不动
        if (e.target.closest('[data-again]')) { Store.flush(); if (Store.Sync.state === 'full') return UI.toast('这台设备存不下了，先下载一份备份'); await Hub.logout(); location.reload(); return; }
        const o = e.target.closest('[data-out]'); if (!o) return;
        if (!o.dataset.sure) { o.dataset.sure = 1; o.classList.add('red'); o.textContent = Store.Sync.pending ? '还有改动没传上去，先下载一份备份。再点一次就清掉' : '再点一次退出'; return; }
        Store.wipe(); await Promise.all([Hub.logout(), Local.clear('kv'), Local.clear('pages')]); location.hash = ''; location.reload();
      });
      const off = Store.on(() => { if (!el.isConnected) return off(); App.paint($('.s-top', el), top()); });
    });
  }
  return { show };
})();
