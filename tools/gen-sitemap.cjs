// site/sitemap.xml を作り直す（ページを足したり消したりしたあとに走らせる）。
//   node tools/gen-sitemap.cjs
// 入れるのは、canonical が自分自身で、noindex でないページだけ。更新日は article:modified_time（無ければ published_time）。
// 2026-12-09 SEO の見直し：
//  ・住所は % の形（https://…/%E5%A5%88…/）で書く（サイトマップの決まり。日本語のままだと読めない検索エンジンがある）
//  ・一覧の 2 ページ目から先（…/page/2/）は入れない（WordPress の Yoast のサイトマップと同じ）
//  ・index.html でない .html のページ（例：/lp/service.html）も、canonical が自分自身なら入れる
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site');
const HOST = 'https://senseicoach.nijin.co.jp';
function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
const dec = s => { try { return decodeURI(s); } catch { return s; } };
const enc = u => encodeURI(dec(u)).replace(/%25([0-9A-F]{2})/gi, '%$1');
const rows = [];
for (const f of walk(ROOT).filter(f => f.endsWith('.html') && !/[\/]wp-(content|includes)[\/]/.test(f))) {
  const rel = path.relative(ROOT, f).split(path.sep).join('/');
  if (/(^|\/)page\/\d+\/index\.html$/.test(rel)) continue;
  const h = fs.readFileSync(f, 'utf8');
  if (/<meta name=['"]robots['"][^>]*noindex/i.test(h)) continue;
  const canon = (h.match(/<link rel=["']canonical["'] href=["']([^"']+)["']/) || [])[1];
  const selfUrl = HOST + '/' + (rel === 'index.html' ? '' : rel.endsWith('/index.html') ? rel.slice(0, -'index.html'.length) : rel);
  if (!canon || dec(canon) !== dec(selfUrl)) continue;
  const mod = (h.match(/property="article:modified_time" content="([^"]+)"/) || h.match(/property="article:published_time" content="([^"]+)"/) || [])[1];
  rows.push({ loc: enc(canon), lastmod: mod ? mod.slice(0, 10) : null });
}
rows.sort((a, b) => a.loc.localeCompare(b.loc));
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  rows.map(r => `  <url><loc>${r.loc.replace(/&/g, '&amp;')}</loc>${r.lastmod ? `<lastmod>${r.lastmod}</lastmod>` : ''}</url>`).join('\n') + '\n</urlset>\n';
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml);
fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${HOST}/sitemap.xml\n`);
console.log('sitemap', rows.length, 'pages');
// RSS（/feed/）も一緒に作り直す（2026-12-09）
require('./gen-feed.cjs');
