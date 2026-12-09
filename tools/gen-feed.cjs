// RSS（/feed/）を作る。WordPress のころの https://<サイト>/feed/ と同じ「新しい記事 10 本」（2026-12-09 移行の点検で足した）。
//   node tools/gen-feed.cjs   （tools/gen-sitemap.cjs の最後でも動く。記事を足したとき・WordPress から拾ったときに作り直される）
// 静的サイトに移した 12/8〜9 は /feed/ がトップへの転送になっていて、Slack の RSS・Bing・Apple などが記事を受け取れなかった。
// 入れるのは、og:type が article で、canonical が自分自身で、noindex でないページ。並びは公開日の新しい順。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site');
const HOST = (fs.readFileSync(path.join(__dirname, 'check-site.cjs'), 'utf8').match(/const HOST = '(https:\/\/[^']+)'/) || [])[1];
if (!HOST) { console.error('gen-feed: ホスト名がわかりません'); process.exit(1); }
function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
const dec = s => { try { return decodeURI(s); } catch { return s; } };
const enc = u => encodeURI(dec(u)).replace(/%25([0-9A-F]{2})/gi, '%$1');
const meta = (h, k) => { const m = h.match(new RegExp(`<meta (?:property|name)=["']${k}["'] content=["']([^"']*)["']`, 'i')) || h.match(new RegExp(`<meta content=["']([^"']*)["'] (?:property|name)=["']${k}["']`, 'i')); return m ? m[1] : null; };
const unent = s => String(s || '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cdata = s => '<![CDATA[' + String(s).replace(/]]>/g, ']]]]><![CDATA[>') + ']]>';
const items = [];
for (const f of walk(ROOT).filter(f => f.endsWith('index.html') && !/[\/]wp-(content|includes)[\/]/.test(f))) {
  const rel = path.relative(ROOT, f).split(path.sep).join('/');
  if (/(^|\/)page\/\d+\/index\.html$/.test(rel)) continue;
  const h = fs.readFileSync(f, 'utf8');
  if (meta(h, 'og:type') !== 'article') continue;
  if (/<meta name=['"]robots['"][^>]*noindex/i.test(h)) continue;
  const canon = (h.match(/<link rel=["']canonical["'] href=["']([^"']+)["']/) || [])[1];
  const selfUrl = HOST + '/' + rel.slice(0, -'index.html'.length);
  if (!canon || dec(canon) !== dec(selfUrl)) continue;
  const pub = meta(h, 'article:published_time'); if (!pub || isNaN(Date.parse(pub))) continue;
  if (Date.parse(pub) > Date.now() + 3600 * 1000) continue; // 予約（未来の日付）は入れない
  const title = unent(meta(h, 'og:title') || ((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '')).trim();
  let author = meta(h, 'author'), sections = [];
  for (const m of h.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { const o = JSON.parse(m[1]); for (const n of (o['@graph'] || [o])) { const t = [].concat(n['@type']); if (t.some(x => /Article|BlogPosting/.test(x))) { if (n.articleSection) sections = [].concat(n.articleSection); } if (!author && t.includes('Person') && n.name) author = n.name; } } catch { }
  }
  items.push({ link: enc(canon), title, pub, author: unent(author || ''), desc: unent(meta(h, 'description') || meta(h, 'og:description') || ''), sections });
}
items.sort((a, b) => Date.parse(b.pub) - Date.parse(a.pub));
const top = items.slice(0, 10);
let home = ''; try { home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); } catch { }
const siteName = unent(meta(home, 'og:site_name') || HOST.replace('https://', ''));
const siteDesc = unent(meta(home, 'description') || '');
const rfc = d => new Date(d).toUTCString().replace('GMT', '+0000');
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
	<title>${esc(siteName)}</title>
	<atom:link href="${HOST}/feed/" rel="self" type="application/rss+xml" />
	<link>${HOST}/</link>
	<description>${esc(siteDesc)}</description>
	<lastBuildDate>${rfc(top.length ? top[0].pub : Date.now())}</lastBuildDate>
	<language>ja</language>
${top.map(it => `	<item>
		<title>${esc(it.title)}</title>
		<link>${esc(it.link)}</link>
${it.author ? `		<dc:creator>${cdata(it.author)}</dc:creator>\n` : ''}		<pubDate>${rfc(it.pub)}</pubDate>
${it.sections.map(s => `		<category>${cdata(s)}</category>\n`).join('')}		<guid isPermaLink="true">${esc(it.link)}</guid>
		<description>${cdata(it.desc)}</description>
	</item>`).join('\n')}
</channel>
</rss>
`;
fs.mkdirSync(path.join(ROOT, 'feed'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'feed', 'index.xml'), xml);
console.log('feed', top.length, 'items（記事', items.length, '本のうち新しい順）');
