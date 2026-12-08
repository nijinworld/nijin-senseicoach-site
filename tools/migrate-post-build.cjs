// WordPress から作った静的サイト（site/）の後しまつ。build のあとに 1 回動かす（何度動かしても同じ結果）。
// 使い方: node post-build.cjs <ホスト名> <crawl の出力フォルダ> <リポジトリのフォルダ>
//  1) テーマ・プラグインの「admin-ajax.php」（WordPress のサーバーに問い合わせる住所）を空にする
//  2) プラグインの CSS の住所の「//」を「/」にする（ファイルは 1 つの「/」の場所にある）
//  3) ページの JS が WordPress の API（/wp-json/wp/v2/posts?…）から記事一覧を読んでいたところを、
//     いまの記事一覧の写し（site/data/wp-posts/N.json）を読む形にする。nginx の表（redirects.conf の末尾）で ?… → N.json
//  4) WordPress のころから切れていたリンク・画像（写したときに WordPress も 404 だったもの）を tools/wp-broken.txt に書く
//     （check-site はこれを「もとから切れている」として数えない）
const fs = require('fs'), path = require('path');
const [HOSTNAME, RAW, REPO] = process.argv.slice(2);
const HOST = 'https://' + HOSTNAME;
const SITE = path.join(REPO, 'site');
const meta = JSON.parse(fs.readFileSync(path.join(RAW, 'meta.json'), 'utf8'));
function walk(d, o = []) { if (!fs.existsSync(d)) return o; for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const report = { ajax: 0, slashes: 0, feeds: 0, feedPages: 0, broken: 0 };
const pages = walk(SITE).filter(f => f.endsWith('.html') && !/[\\/]wp-(content|includes)[\\/]/.test(f));
const feeds = new Map(); // args → { n, files }

for (const f of pages) {
  let h = fs.readFileSync(f, 'utf8'), o = h;
  // 1) admin-ajax.php
  for (const v of [HOST + '/wp-admin/admin-ajax.php', HOST.replace(/\//g, '\\/') + '\\/wp-admin\\/admin-ajax.php', '/wp-admin/admin-ajax.php']) {
    const n = h.split(v).length - 1; if (n) { report.ajax += n; h = h.split(v).join(''); }
  }
  // 2) wp-content の住所の「//」
  h = h.replace(/(["'(]\/wp-(?:content|includes)\/[^"'\s?)]*?)\/{2,}/g, (m, a) => { report.slashes++; return a + '/'; });
  // 2b) 記事の下のコメント欄（静的サイトはコメントを受けられない。2026-12-08 校長「コメント欄を消す」）。公開済みのコメントがあるページは残す。
  if (h.includes('wp-comments-post.php') && !/class=["'][^"']*\b(comment-list|commentlist|c-commentList)\b/.test(h)) {
    const a = h.indexOf('<section id="comments"');
    const r = a >= 0 ? h.indexOf('<!-- #respond -->', a) : -1;
    const e = r >= 0 ? h.indexOf('</section>', r) : -1;
    if (e >= 0) { h = h.slice(0, a) + h.slice(e + '</section>'.length); report.comments = (report.comments || 0) + 1; }
    h = h.replace(/<link rel='stylesheet' id='swell-parts\/comments-css'[^>]*>\s*/, '');
    h = h.replace(/<script[^>]+id=['"]comment-reply-js['"][^>]*><\/script>\s*/, '');
  }
  // 3) 記事一覧の API
  const re = new RegExp('(?:' + esc(HOST) + ')?/wp-json/wp/v2/posts\\?([^\'"`\\s]*)([\'"`])', 'g');
  let hit = false;
  h = h.replace(re, (m, args, q) => {
    hit = true;
    if (/categories=$/.test(args)) { // 「…&categories=」＋番号 を JS でつないでいる形（中学校てらすのトップ）
      for (const c of new Set([...h.matchAll(/data-feed=["'](\d+)["']/g)].map(x => x[1]))) addFeed(args + c);
    } else addFeed(args);
    return '/data/wp-posts?' + args + q;
  });
  if (hit) report.feedPages++;
  if (h !== o) fs.writeFileSync(f, h);
}
function addFeed(args) { if (!feeds.has(args)) feeds.set(args, { n: feeds.size + 1 }); }

(async () => {
  // 3) 記事一覧の写しを作る（WordPress が動いているあいだだけ。切りかえ後は data/wp-posts の JSON を手で直す）
  const dir = path.join(SITE, 'data', 'wp-posts');
  if (feeds.size) fs.mkdirSync(dir, { recursive: true });
  const mapLines = ['', '# 3) 記事一覧（ページの JS が読む /data/wp-posts?…）→ site/data/wp-posts/N.json（WordPress の API の写し。tools4/post-build.cjs で作りました）', 'map $args $wp_posts_feed {', '    default "";'];
  for (const [args, v] of feeds) {
    const r = await fetch(HOST + '/wp-json/wp/v2/posts?' + args, { headers: { 'user-agent': 'Mozilla/5.0 (NIJIN-site-migrate)' } });
    if (!r.ok) throw new Error('feed ' + r.status + ' ' + args);
    let t = await r.text();
    // 同じサイトの住所は「/」から始まる形（確認用の住所でも動くように）。API の _links は使わないので外す。
    const j = JSON.parse(t).map(p => { delete p._links; if (p._embedded) for (const k of Object.keys(p._embedded)) if (k !== 'wp:featuredmedia' && k !== 'wp:term') delete p._embedded[k]; return p; });
    t = JSON.stringify(j).split(HOST.replace(/\//g, '\\/') + '\\/').join('\\/').split(HOST + '/').join('/');
    fs.writeFileSync(path.join(dir, v.n + '.json'), t);
    mapLines.push(`    "${args.replace(/"/g, '\\"')}" "${v.n}";`);
    report.feeds++;
  }
  mapLines.push('}');
  const rc = path.join(REPO, 'nginx', 'redirects.conf');
  let conf = fs.readFileSync(rc, 'utf8').replace(/\n# 3\) 記事一覧[\s\S]*$/, '\n');
  if (feeds.size) conf = conf.replace(/\n*$/, '\n') + mapLines.join('\n') + '\n';
  fs.writeFileSync(rc, conf);
  // nginx：/data/wp-posts を JSON で返す（default.conf に 1 回だけ足す）
  const dc = path.join(REPO, 'nginx', 'default.conf');
  let d = fs.readFileSync(dc, 'utf8');
  // トップ（/）を WordPress が別のページへ転送していたとき（先生キャリアコーチ：/ → /lp/）は同じ転送を作る
  if (meta.redirects['/'] && !d.includes('location = / {')) {
    d = d.replace('    location / {', `    # トップは WordPress のころと同じく ${meta.redirects['/']} へ（302）\n    location = / { return 302 ${meta.redirects['/']}; }\n\n    location / {`);
  }
  if (feeds.size && !d.includes('/data/wp-posts')) {
    d = d.replace('    location / {', '    # 記事一覧の写し（ページの JS が読む）。?の後ろ → site/data/wp-posts/N.json（表は redirects.conf の末尾）\n    location = /data/wp-posts {\n        default_type application/json;\n        if ($wp_posts_feed = "") { return 404; }\n        try_files /data/wp-posts/$wp_posts_feed.json =404;\n    }\n\n    location / {');
  }
  fs.writeFileSync(dc, d);
  // canonical が無い手作りのページ（WordPress の外に置いた LP など）は、そのページ自身の住所を canonical にする
  for (const f of pages) {
    let h = fs.readFileSync(f, 'utf8');
    const rel = '/' + path.relative(SITE, f).split(path.sep).join('/');
    if (rel === '/404.html' || /<link rel=["']canonical["']/.test(h) || /<meta name=['"]robots['"][^>]*noindex/i.test(h) || !/<\/head>/i.test(h)) continue;
    const url = HOST + rel.replace(/(^|\/)index\.html$/, '$1');
    h = h.replace(/<\/head>/i, `<link rel="canonical" href="${url}" />\n</head>`);
    fs.writeFileSync(f, h); report.canonical = (report.canonical || 0) + 1;
  }
  // 4) WordPress のころから切れていたもの
  const broken = [...new Set(meta.failed.filter(x => /^(404|403|410) /.test(x)).map(x => x.replace(/^\d+ /, '')))].sort();
  fs.writeFileSync(path.join(REPO, 'tools', 'wp-broken.txt'), '# WordPress のころから切れていたリンク・画像（' + new Date().toISOString().slice(0, 10) + ' に写したとき、WordPress でも 404 などだったもの）。\n# check-site はこれを「だめ」に数えません。直したら、この表から消してください。\n' + broken.join('\n') + '\n');
  report.broken = broken.length;
  console.log(JSON.stringify(report));
})().catch(e => { console.error('STOP', e); process.exit(1); });
