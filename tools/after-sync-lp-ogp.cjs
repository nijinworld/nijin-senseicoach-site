// LP（/lp/ の HTML）に SNS 用の画像（og:image）が無いので足す・og:url を /lp/ にそろえる（2026-12-09）。
// WordPress から拾い直すと LP は元のまま（og:image なし）に戻るため、sync-from-wordpress.cjs が after-sync-*.cjs として自動で走らせる。
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'site', 'lp');
const IMG = 'https://senseicoach.nijin.co.jp/lp/images/fl-hero.jpg';
let n = 0;
if (fs.existsSync(DIR)) for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.html'))) {
  const q = path.join(DIR, f);
  let s = fs.readFileSync(q, 'utf8');
  const o = s;
  s = s.replace('og:url" content="https://senseicoach.nijin.co.jp/lp/index.html"', 'og:url" content="https://senseicoach.nijin.co.jp/lp/"');
  if (!/property=["']og:image["']/.test(s)) {
    const tags = `<meta property="og:image" content="${IMG}">\n<meta property="og:image:width" content="1400">\n<meta property="og:image:height" content="814">\n`
      + (/name=["']twitter:card["']/.test(s) ? '' : '<meta name="twitter:card" content="summary_large_image">\n');
    s = s.replace(/<\/head>/i, tags + '</head>');
  }
  if (s !== o) { fs.writeFileSync(q, s); n++; }
}
console.log(`LP の og:image を足したページ：${n}`);
