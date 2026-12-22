// 在这台电脑上开一个只给自己看的页面：贴钥匙、定密码，锁好后存成key.json。钥匙和密码只在浏览器里用，不发给别处，也不写进文件。
import http from 'node:http'; import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const R = join(dirname(fileURLToPath(import.meta.url)), '..'), KEY = process.env.KEY_OUT || join(R, 'key.json'), PORT = +process.env.PORT || 8791;
const page = `<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>设置密码</title><link rel="stylesheet" href="css/style.css"><style>body{overflow:auto;display:block;padding:40px 20px 80px}main{max-width:620px;margin:auto;display:grid;gap:26px}h1{font-size:30px}h2{font-size:19px;margin-bottom:6px}form{display:grid;gap:10px}label{font-weight:700}input{min-height:48px;font-size:17px}#say{min-height:1.6em;font-weight:700;color:var(--red)}ol{list-style:decimal;padding-left:22px;display:grid;gap:6px}</style>
<main><h1>设置网站密码</h1>
<section><h2>一、去GitHub建一把钥匙</h2><ol><li>打开<a target="_blank" rel="noopener" href="https://github.com/settings/personal-access-tokens/new?name=study&expires_in=none&contents=write">GitHub的建钥匙页面</a>。名字study、不过期、读写权限，都已经填好。</li><li>找到「Repository access」，选「Only select repositories」，在下拉里只勾<b>study-data</b>。</li><li>点最下面的「Generate token」，再点一次确认，把出来的一长串复制下来。</li></ol></section>
<section><h2>二、贴钥匙，定密码</h2><form><label for="k">钥匙</label><input id="k" type="password" autocomplete="off" placeholder="github_pat_开头的那一串" required><label for="a">密码，至少8位，不能全是数字</label><input id="a" type="password" autocomplete="new-password" minlength="8" required><label for="c">再输一遍密码</label><input id="c" type="password" autocomplete="new-password" minlength="8" required><button class="go">锁好并保存</button><p id="say" role="status"></p></form></section></main>
<script>${process.env.HUB_API ? `window.HUB_API=${JSON.stringify(process.env.HUB_API)}` : ''}</script><script src="js/ui.js"></script><script src="js/local.js"></script><script src="js/github.js"></script><script>
document.querySelector('form').onsubmit=async e=>{e.preventDefault();const v=i=>document.getElementById(i).value,say=t=>{document.getElementById('say').textContent=t},b=document.querySelector('.go');
if(v('a')!==v('c'))return say('两遍密码不一样。');if(v('a').length<8||/^\\d+$/.test(v('a'))||new Set(v('a')).size<5)return say('太好猜了。至少8位，不能全是数字，也别总重复同一个字。');b.disabled=true;say('正在用这把钥匙试着读写……');
try{const t=v('k').trim(),bad=await Hub.paste(t);if(bad){say(bad);b.disabled=false;return}
say('能读能写，正在上锁……');const box=await Hub.lock(v('a'),{t,r:Hub.repo});const r=await fetch('/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(box)});if(!r.ok)throw 0;await Hub.logout();
document.querySelector('main').innerHTML='<h1>好了</h1><p>钥匙已经用你的密码锁好。回到Claude那边说一声「设好了」，就可以关掉这个页面。</p>'}catch(x){say('没存成，再点一次试试。');b.disabled=false}}
</script></html>`;
http.createServer(async (q, r) => {
  const mine = [`localhost:${PORT}`, `127.0.0.1:${PORT}`]; if (!mine.includes(q.headers.host)) { r.writeHead(403); return r.end(); }
  if (q.method === 'POST' && q.url === '/save') {
    if (!mine.some(h => q.headers.origin === 'http://' + h)) { r.writeHead(403); return r.end(); } let b = ''; for await (const c of q) if ((b += c).length > 5000) return q.destroy();
    let k; try { k = JSON.parse(b); } catch { /* 下面一起判断 */ } if (!k || Object.keys(k).sort().join() !== 'data,it,iv,salt,v') { r.writeHead(400); return r.end(); }
    writeFileSync(KEY, JSON.stringify(k) + '\n'); r.writeHead(200); r.end(); console.log('key.json存好了'); return;
  }
  const f = q.url.split('?')[0].slice(1), ok = /^(js\/(ui|local|github)\.js|css\/style\.css|fonts\/sofia\.woff2)$/.test(f) && existsSync(join(R, f));
  if (q.url === '/' ) { r.writeHead(200, { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-store' }); return r.end(page); }
  if (!ok) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('css') ? 'text/css' : f.endsWith('js') ? 'text/javascript' : 'font/woff2', 'cache-control': 'no-store' }); r.end(readFileSync(join(R, f)));
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
