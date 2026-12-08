// 写した WordPress の HTML を、同じドメインの静的サイト（site/）に作り変える（1回だけ使う移しかえの道具）。
// 使い方: node build.cjs <ホスト名> <crawl の出力フォルダ> <リポジトリのフォルダ>
// 住所（ドメイン）は変わらないので、canonical・OGP・構造化データはそのまま。同じサイトの中のリンク・画像だけ「/」から始まる形にする（確認用の住所でも動くように）。
const fs = require('fs'), path = require('path');
const [HOSTNAME, RAW, REPO] = process.argv.slice(2);
const HOST = 'https://' + HOSTNAME;
const SITE = path.join(REPO, 'site');
const meta = JSON.parse(fs.readFileSync(path.join(RAW, 'meta.json'), 'utf8'));
const report = { pages: 0, patched: {}, leftovers: {} };
const count = (k, n = 1) => { report.patched[k] = (report.patched[k] || 0) + n; };
function walk(d, o = []) { if (!fs.existsSync(d)) return o; for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
function reRep(s, re, to, key) { const n = (s.match(re) || []).length; if (!n) return s; count(key, n); return s.replace(re, to); }
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const H = esc(HOSTNAME);

function transform(h) {
  // 1) WordPress だけのもの（API・フィード・短縮URL・編集用）を外す
  h = reRep(h, /<link rel=["']https:\/\/api\.w\.org\/["'][^>]*>\s*/g, '', 'rm-api-link');
  h = reRep(h, /<link rel=["']alternate["'][^>]*type=["'](application\/(json|rss\+xml|json\+oembed)|text\/xml\+oembed)["'][^>]*>\s*/g, '', 'rm-alt-feed');
  h = reRep(h, /<link rel=["'](EditURI|shortlink|pingback|wlwmanifest)["'][^>]*>\s*/g, '', 'rm-wp-link');
  h = reRep(h, /<meta name=["']generator["'][^>]*>\s*/g, '', 'rm-generator');
  h = reRep(h, /<link[^>]+id=['"]contact-form-7-css['"][^>]*>\s*/g, '', 'rm-cf7-css');
  h = reRep(h, /<script[^>]+id=['"](contact-form-7|swv)[^'"]*['"][^>]*>[\s\S]*?<\/script>\s*/g, '', 'rm-cf7-js');
  h = reRep(h, /<script[^>]+id=['"]wp-emoji-settings['"][^>]*>[\s\S]*?<\/script>\s*/g, '', 'rm-emoji');
  // 2) テーマ（SWELL）の設定：API・ajax を使わない
  h = reRep(h, /"restUrl":"[^"]*"/g, '"restUrl":""', 'swell-rest');
  h = reRep(h, /"ajaxUrl":"[^"]*"/g, '"ajaxUrl":""', 'swell-ajax');
  h = reRep(h, /"usePvCount":"1"/g, '"usePvCount":""', 'swell-pv');
  h = reRep(h, /"ajaxNonce":"[^"]*"/g, '"ajaxNonce":""', 'swell-nonce');
  // 3) サイト内検索：Google のサイト内検索へ
  h = h.replace(/<form\b[^>]*>[\s\S]*?<\/form>/g, f => {
    if (!/name=["']s["']/.test(f)) return f;
    count('search-form');
    f = f.replace(/action=["'][^"']*["']/, 'action="https://www.google.com/search"');
    f = f.replace(/name=["']s["']/, 'name="q"');
    return f.replace(/(<form\b[^>]*>)/, `$1<input type="hidden" name="as_sitesearch" value="${HOSTNAME}">`);
  });
  // 4) 同じサイトの中のリンク・画像は「/」から始まる形に。canonical・hreflang・OGP・構造化データは絶対の住所のまま
  h = h.replace(/<(a|img|script|source|iframe|video|audio|form|link)\b[^>]*>/g, tag => {
    if (/^<link\b/.test(tag) && /rel=["'](canonical|alternate)["']/.test(tag)) return tag;
    return tag.replace(/\b(href|src|srcset|data-src|data-srcset|poster|action)=(["'])([^"']*)\2/g, (m, attr, q, val) => {
      if (!new RegExp('https?://' + H + '/').test(val)) return m;
      count('relative');
      return attr + '=' + q + val.replace(new RegExp('https?://' + H + '/', 'g'), '/') + q;
    });
  });
  h = reRep(h, new RegExp('url\\(([\'"]?)https?://' + H + '/', 'g'), 'url($1/', 'relative-css');
  // 5) 会社の採用ページ（nijin.co.jp/recruit/…）は recruit.nijin.co.jp へ（2026-12-08 採用の WordPress を消した）
  h = require(require('path').join(__dirname, 'fix-recruit-links.cjs')).fix(h);
  return h;
}

// ページ
for (const f of walk(path.join(RAW, 'html')).filter(f => f.endsWith('.html'))) {
  let rel = path.relative(path.join(RAW, 'html'), f).split(path.sep).join('/');
  if (rel === 'index/index.html') rel = 'index.html';
  const out = path.join(SITE, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const h = transform(fs.readFileSync(f, 'utf8'));
  fs.writeFileSync(out, h);
  report.pages++;
  for (const [k, re] of Object.entries({ 'wp-json': /wp-json/g, 'admin-ajax': /admin-ajax/g, 'wp-login': /wp-login/g })) {
    const n = (h.match(re) || []).length; if (n) { report.leftovers[k] = report.leftovers[k] || { n: 0, files: [] }; report.leftovers[k].n += n; if (report.leftovers[k].files.length < 5) report.leftovers[k].files.push(rel); }
  }
}
// 見つからないページ（WordPress の 404 のページをそのまま使う）
const nf = path.join(RAW, '404.html');
if (fs.existsSync(nf)) fs.writeFileSync(path.join(SITE, '404.html'), transform(fs.readFileSync(nf, 'utf8')).replace(/<link rel=["']canonical["'][^>]*>s*/g, '').replace(/<head>/, '<head><meta name="robots" content="noindex">'));
// 画像・CSS・JS（CSS の中の住所も「/」から始まる形に）
let copied = 0;
for (const f of walk(path.join(RAW, 'assets'))) {
  const rel = path.relative(path.join(RAW, 'assets'), f);
  const out = path.join(SITE, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (/\.(css|js)$/i.test(f)) { let t = fs.readFileSync(f, 'utf8'); t = t.split(HOST + '/').join('/'); fs.writeFileSync(out, t); }
  else fs.copyFileSync(f, out);
  copied++;
}
report.assets = copied;
// SWELL は、スマホ・タブレットには記事一覧の抜粋（p-postList__excerpt）を出さない（サーバーが端末で HTML を変えていた）。
// 静的サイトは 1 つの HTML なので、同じ見た目を CSS で作る（何度動かしても 1 回だけ足す）。
const childCss = path.join(SITE, 'wp-content', 'themes', 'swell_child', 'style.css');
const SP_RULE = '\n/* NIJIN 静的サイト：スマホ・タブレットでは記事一覧の抜粋を出さない（WordPress のころと同じ） */\n@media (max-width: 959px) and (hover: none) { .p-postList__excerpt { display: none !important; } }\n';
if (fs.existsSync(childCss)) { const c = fs.readFileSync(childCss, 'utf8'); if (!c.includes('NIJIN 静的サイト：スマホ')) fs.writeFileSync(childCss, c + SP_RULE); }

// 転送の一覧（nginx）：WordPress が返していた転送・?p=番号・?page_id=番号
const lines = [];
lines.push(`# 古い住所からの転送（WordPress からの移しかえ・2026-12-08 に tools/ で作りました）。`);
lines.push('# 1) 古い住所 → 新しい住所（301）。「"/古い/" "/新しい/";」の形で足していけます。');
lines.push('map $uri $redirect_to {');
lines.push('    default "";');
const seenFrom = new Set();
const addExact = (a, b) => {
  for (const v of [a, a.replace(/\/$/, ''), encodeURI(a), encodeURI(a.replace(/\/$/, ''))]) {
    if (!v || v === '/' || seenFrom.has(v)) continue;
    if (fs.existsSync(path.join(SITE, decodeURI(v), 'index.html')) || fs.existsSync(path.join(SITE, decodeURI(v)))) continue; // 実在するページは転送しない
    seenFrom.add(v); lines.push(`    "${v.replace(/"/g, '\\"')}" "${b.replace(/"/g, '\\"')}";`);
  }
};
for (const [a, b] of Object.entries(meta.redirects)) { if (a === b) continue; addExact(a, /^https?:/.test(b) ? b : encodeURI(b)); }
lines.push('}');
lines.push('# 2) WordPress の短縮URL（?p=番号・?page_id=番号）→ その記事・ページ');
for (const v of ['p', 'page_id']) {
  lines.push(`map $arg_${v} $redirect_${v} {`);
  lines.push('    default "";');
  for (const [id, p] of Object.entries(meta.ids)) lines.push(`    "${id}" "${encodeURI(p)}";`);
  lines.push('}');
}
fs.mkdirSync(path.join(REPO, 'nginx'), { recursive: true });
fs.writeFileSync(path.join(REPO, 'nginx', 'redirects.conf'), lines.join('\n') + '\n');
report.redirects = seenFrom.size; report.ids = Object.keys(meta.ids).length;
console.log(JSON.stringify(report, null, 1));
