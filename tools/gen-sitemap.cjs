// site/sitemap.xml を作り直す（ページを足したり消したりしたあとに走らせる）。
//   node tools/gen-sitemap.cjs
// 入れるのは、canonical が自分自身で、noindex でないページだけ。更新日は article:modified_time（無ければ published_time）。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site');
const HOST = 'https://senseicoach.nijin.co.jp';
function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
const rows = [];
for (const f of walk(ROOT).filter(f => f.endsWith('index.html') && !/[\\/]wp-(content|includes)[\\/]/.test(f))) {
  const h = fs.readFileSync(f, 'utf8');
  if (/<meta name=['"]robots['"][^>]*noindex/i.test(h)) continue;
  const canon = (h.match(/<link rel=["']canonical["'] href=["']([^"']+)["']/) || [])[1];
  const self = HOST + '/' + path.relative(ROOT, path.dirname(f)).split(path.sep).join('/');
  const selfUrl = self.endsWith('/') ? self : self + '/';
  if (!canon || decodeURI(canon) !== decodeURI(selfUrl.replace(HOST + '//', HOST + '/'))) continue;
  const mod = (h.match(/property="article:modified_time" content="([^"]+)"/) || h.match(/property="article:published_time" content="([^"]+)"/) || [])[1];
  rows.push({ loc: canon, lastmod: mod ? mod.slice(0, 10) : null });
}
rows.sort((a, b) => a.loc.localeCompare(b.loc));
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  rows.map(r => `  <url><loc>${r.loc.replace(/&/g, '&amp;')}</loc>${r.lastmod ? `<lastmod>${r.lastmod}</lastmod>` : ''}</url>`).join('\n') + '\n</urlset>\n';
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml);
fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${HOST}/sitemap.xml\n`);
console.log('sitemap', rows.length, 'pages');
