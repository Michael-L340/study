// 测试用的假GitHub：读写规则照真的来（旧sha会被拒绝、没有的分支404、错钥匙401），资料从磁盘读，记录只在内存里
import http from 'node:http'; import { createHash } from 'node:crypto'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { join, normalize } from 'node:path';
const sha = s => createHash('sha1').update(`blob ${s.length}\0`).update(s).digest('hex'), MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', woff2: 'font/woff2' };
export function fake({ site, data, token = 'github_pat_test', key = null }) {
  const S = { token, key, down: false, files: {}, blobs: {}, log: [], slow: 0, race: null };
  const put = (p, s) => { const b = Buffer.from(s), h = sha(b); S.files[p] = h; S.blobs[h] = b; return h; };
  put('progress.json', '{"items":{\n\n},"version":1}\n'); S.put = put; S.read = p => JSON.parse(S.blobs[S.files[p]]);
  const srv = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x'), send = (c, b, t = 'application/json') => { r.writeHead(c, { 'content-type': t, 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'cache-control': 'no-store' }); r.end(b); };
    if (q.method === 'OPTIONS') return send(204, '');
    if (!u.pathname.startsWith('/api/')) {
      const f = normalize(decodeURIComponent(u.pathname)).replace(/^\/+/, '') || 'index.html'; if (f === 'key.json') return S.key ? send(200, JSON.stringify(S.key)) : send(404, '');
      const p = join(site, f); return existsSync(p) && statSync(p).isFile() ? send(200, readFileSync(p), MIME[p.split('.').pop()] || 'application/octet-stream') : send(404, '');
    }
    if (S.down) return q.socket.destroy(); if (S.slow) await new Promise(ok => setTimeout(ok, S.slow));
    S.log.push(q.method + ' ' + u.pathname.slice(4));
    if (q.headers.authorization !== 'Bearer ' + S.token) return send(401, '{}');
    if (u.pathname === '/api/user') return send(200, '{"login":"me"}');
    const m = /^\/api\/repos\/me\/study-data\/(.+)$/.exec(decodeURIComponent(u.pathname)); if (!m) return send(404, '{}'); const x = m[1]; let g;
    if (x === 'git/trees/records') return send(200, JSON.stringify({ truncated: false, tree: Object.entries(S.files).map(([path, sha]) => ({ path, sha, type: 'blob' })) }));
    if ((g = /^git\/blobs\/(\w+)$/.exec(x))) return S.blobs[g[1]] ? send(200, S.blobs[g[1]]) : send(404, '{}');
    if (!(g = /^contents\/(.+)$/.exec(x))) return send(404, '{}');
    if (q.method === 'PUT') {
      let b = ''; for await (const c of q) b += c; b = JSON.parse(b); if (b.branch !== 'records') return send(500, '{"message":"写错分支了"}');
      if (S.race) { const f = S.race; S.race = null; f(); }
      if ((S.files[g[1]] || undefined) !== b.sha) return send(b.sha ? 409 : 422, '{}');
      return send(200, JSON.stringify({ content: { sha: put(g[1], Buffer.from(b.content, 'base64')) } }));
    }
    if (u.searchParams.get('ref') !== 'main') return send(500, '{"message":"没写明分支"}');
    const p = join(data, normalize(g[1])); return existsSync(p) ? send(200, readFileSync(p), 'application/octet-stream') : send(404, '{}');
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(Object.assign(S, { port: srv.address().port, close: () => srv.close() }))));
}
