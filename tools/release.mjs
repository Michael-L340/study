// 发布前跑一遍：查有没有不该公开的东西，再生成版本号和离线文件清单。用法：node tools/release.mjs [--check]
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const R = join(dirname(fileURLToPath(import.meta.url)), '..'), rd = f => readFileSync(join(R, f)), bad = [];
const FILES = ['index.html', 'manifest.webmanifest', 'version.js', 'icon-180.png', 'icon-512.png', 'fonts/sofia.woff2', 'css/style.css', ...readdirSync(join(R, 'js')).sort().map(f => 'js/' + f)];
const all = execFileSync('git', ['-C', R, 'ls-files', '-coz', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter(Boolean);
// 只许有认得的文件，多出来的一律拦下
const OK = new Set([...FILES, 'sw.js', 'key.json', '.gitignore', '.nojekyll', 'README.md', 'tools/key.mjs', 'tools/release.mjs', 'tools/sw.template.js', 'test/fake-github.mjs']);
for (const f of all) if (!OK.has(f)) bad.push(`${f}：公开仓库里不该有这个文件，真要放就加进release.mjs的名单`);
const text = all.filter(f => /\.(js|mjs|html|css|json|webmanifest|md)$/.test(f) && f !== 'key.json').map(f => [f, rd(f).toString()]);
const cat = join(R, '../study-data/catalog.json');
if (existsSync(cat)) { // 书名、集名一个都不能出现
  const c = JSON.parse(readFileSync(cat)), names = [...c.route.map(r => r.t), ...Object.values(c.books).map(b => b.title), ...[...c.stages, ...(c.extra || []).flatMap(e => e.stages)].flatMap(s => s.items.flatMap(x => [x.t, x.o, x.yt, x.bv])), ...(c.extra || []).flatMap(e => [e.t, e.s])].filter(t => t && t.length >= 4);
  for (const [f, s] of text) for (const n of names) if (s.includes(n)) bad.push(`${f}：出现了资料的名字「${n}」`);
} else console.log('没找到study-data，跳过书名检查');
for (const [f, s] of text) if (/github_pat_\w{20}|gh[pousr]_\w{20}|[\w.]+@(gmail|qq|163|outlook)\.com/i.test(s)) bad.push(`${f}：像是钥匙或者邮箱`);
if (existsSync(join(R, 'key.json'))) { const k = JSON.parse(rd('key.json')); if (Object.keys(k).sort().join() !== 'data,it,iv,salt,v') bad.push('key.json：格式不对'); }
for (const f of FILES.filter(f => /\.js$/.test(f) && f !== 'version.js')) try { execFileSync(process.execPath, ['--check', join(R, f)], { stdio: 'pipe' }); } catch { bad.push(`${f}：有语法错误`); }
if (bad.length) { console.error('先别发布：\n' + [...new Set(bad)].join('\n')); process.exit(1); }
if (process.argv.includes('--check')) { console.log('检查通过'); process.exit(0); }
const h = createHash('sha256'); for (const f of [...FILES.filter(f => f !== 'version.js'), 'tools/sw.template.js']) h.update(rd(f));
const v = new Date().toLocaleDateString('sv').slice(2).replaceAll('-', '') + '-' + h.digest('hex').slice(0, 6);
writeFileSync(join(R, 'version.js'), `window.VERSION = '${v}';\n`);
writeFileSync(join(R, 'sw.js'), rd('tools/sw.template.js').toString().replace('__VERSION__', v).replace('__FILES__', JSON.stringify(FILES)));
console.log('检查通过，版本' + v);
