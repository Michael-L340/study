/* 唯一知道资料放在GitHub的文件，以后搬家只改这里。
   资料在main分支，学习记录在records分支，每次都写明分支，不省略。 */
const Hub = (() => {
  const API = window.HUB_API || 'https://api.github.com';
  let key = null; // {t: 钥匙, r: '账号/仓库'}
  const b64 = { to: u8 => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); }, from: s => Uint8Array.from(atob(s), c => c.charCodeAt(0)) };
  class Fail extends Error { constructor(status, m) { super(m || 'GitHub返回' + status); this.status = status; } }

  /* ---------- 密码锁 ----------
     网站上的key.json是用密码锁住的钥匙。输一次密码，解锁用的东西存在这台设备里（取不出来，只能用），
     以后换了新钥匙，只要密码没变，这台设备会自己解开。 */
  const derive = async (pw, salt, it) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const lock = async (pw, obj, old) => {
    const salt = old ? b64.from(old.salt) : crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), it = 600000, k = await derive(pw, salt, it);
    if (old) await open(k, old); // 换钥匙时先确认密码和以前一样
    return { v: 1, it, salt: b64.to(salt), iv: b64.to(iv), data: b64.to(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj))))) };
  };
  const open = async (k, box) => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.from(box.iv) }, k, b64.from(box.data))));
  const box = async () => { const r = await fetch('key.json', { cache: 'no-store' }); if (!r.ok) throw new Fail(r.status, '网站上还没有放钥匙'); return r.json(); };
  const login = async pw => {
    const b = await box(), k = await derive(pw, b64.from(b.salt), b.it);
    let got; try { got = await open(k, b); } catch { return false; }
    key = got; await Local.put('kv', 'key', { k, got }); return true;
  };
  const resume = async () => { const s = await Local.get('kv', 'key'); key = s?.got || null; return !!key; };
  /** 钥匙失效了：看看网站上是不是换了新的 */
  const renew = async () => { const s = await Local.get('kv', 'key'); if (!s?.k) return false; try { const got = await open(s.k, await box()); if (got.t === key?.t) return false; key = got; await Local.put('kv', 'key', { k: s.k, got }); return true; } catch { return false; } };
  /** 直接贴一把新钥匙，只管这台设备。返回空就是成了，否则返回哪里不对 */
  const paste = async t => {
    const was = key; if (!/^github_pat_\w+$/.test(t)) return '这不像GitHub的钥匙，应该以github_pat_开头。';
    try {
      const r = await fetch(API + '/user', { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' }); if (r.status === 401) return '这把钥匙GitHub不认，重新复制一次。'; if (!r.ok) return 'GitHub没回应，过会儿再试。';
      key = { t, r: (await r.json()).login + '/study-data' };
      await call('contents/catalog.json?ref=main', { raw: true }, false); const tree = await list();
      try { await write('check.json', JSON.stringify({ at: new Date().toISOString() }) + '\n', tree['check.json'], '试写'); } catch (e) { if (e.status !== 409 && e.status !== 422) { key = was; return e.status === 0 ? '连不上GitHub，看看网络再试。' : '能读不能写。建钥匙时「Contents」要选「Read and write」。'; } }
    } catch (e) { key = was; return e.status === 404 || e.status === 403 ? '钥匙没选对仓库，要选study-data，权限要有读写。' : '连不上GitHub，看看网络再试。'; }
    await Local.put('kv', 'key', { got: key }); return '';
  };
  const logout = async () => { key = null; await Local.del('kv', 'key'); };

  /* ---------- 读写 ---------- */
  const call = async (path, o = {}, again = true) => {
    if (!key) throw new Fail(401, '还没登录');
    const c = new AbortController(), t = setTimeout(() => c.abort(), o.wait || 30000);
    let r, buf; // 超时管到正文读完为止，读到一半断了也算没连上
    try { r = await fetch(`${API}/repos/${key.r}/${path}`, { method: o.method || 'GET', body: o.body, keepalive: !!o.keep, cache: 'no-store', signal: c.signal, headers: { Authorization: 'Bearer ' + key.t, Accept: o.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } }); buf = await r.arrayBuffer(); }
    catch { throw new Fail(0, '连不上GitHub'); } finally { clearTimeout(t); }
    if (r.status === 401 && again && await renew()) return call(path, o, false);
    if (!r.ok) { const e = new Fail(r.status); e.busy = r.status === 429 || (r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || !!r.headers.get('retry-after') || /rate limit/i.test(words(buf)))); throw e; }
    return buf;
  };
  const words = b => new TextDecoder().decode(b), enc = p => p.split('/').map(encodeURIComponent).join('/');
  /** 记录分支现在有哪些文件：{路径: sha} */
  const list = async () => { const d = JSON.parse(words(await call('git/trees/records?recursive=1'))); if (!Array.isArray(d.tree) || d.truncated) throw new Fail(500, '记录列表不完整'); return Object.fromEntries(d.tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha])); };
  /** 写一个记录文件。sha是读到的那一版；云端已经变了就会被拒绝（409或422） */
  const write = async (p, text, sha, message) => {
    const body = JSON.stringify({ message, branch: 'records', content: b64.to(new TextEncoder().encode(text)), ...(sha ? { sha } : {}) });
    return JSON.parse(words(await call('contents/' + enc(p), { method: 'PUT', body, keep: body.length < 6e4 }))).content.sha;
  };
  return {
    lock, login, paste, resume, logout, Fail,
    get ready() { return !!key; }, get repo() { return key?.r; }, set key(k) { key = k; },
    /** 资料 */
    file: p => call(`contents/${enc(p)}?ref=main`, { raw: true, wait: 60000 }),
    json: async p => JSON.parse(words(await call(`contents/${enc(p)}?ref=main`, { raw: true, wait: 60000 }))),
    /** 学习记录 */
    list, blob: async sha => words(await call('git/blobs/' + sha, { raw: true })), write,
  };
})();
