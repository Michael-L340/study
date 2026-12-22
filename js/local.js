/* 存在这台设备上的东西：目录、字幕、书页图、解开的钥匙。学习记录不在这里，在 store.js */
const Local = (() => {
  let db;
  const open = () => db ||= new Promise((ok, no) => {
    const r = indexedDB.open('jyxx', 1);
    r.onupgradeneeded = () => { for (const s of ['kv', 'pages']) r.result.createObjectStore(s); };
    r.onsuccess = () => { r.result.onclose = r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); };
    r.onerror = () => { db = null; no(r.error); };
  });
  /** 手机把应用放到后台后，数据库连接可能断开：断了就重开一次 */
  const run = async (store, mode, f) => {
    for (let i = 0; ; i++) {
      try {
        const t = (await open()).transaction(store, mode), q = f(t.objectStore(store));
        return await new Promise((ok, no) => { t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error || new Error('存不进去')); });
      } catch (e) { db = null; if (i) throw e; }
    }
  };
  return {
    get: (s, k) => run(s, 'readonly', o => o.get(k)).catch(() => undefined),
    /** 存不下就算了，返回false，不影响继续看 */
    put: (s, k, v) => run(s, 'readwrite', o => o.put(v, k)).then(() => true, () => false),
    del: (s, k) => run(s, 'readwrite', o => o.delete(k)).catch(() => {}),
    keys: s => run(s, 'readonly', o => o.getAllKeys()).catch(() => []),
    clear: s => run(s, 'readwrite', o => o.clear()).catch(() => {}),
  };
})();
