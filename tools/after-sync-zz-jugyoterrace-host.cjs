// 授業てらすの住所の引っ越し（2026-12-08 jugyoterrace.nijin.co.jp → jugyoterrace.com）に合わせて、
// このサイトの中の授業てらすへのリンク・画像・文字を新しい住所 https://jugyoterrace.com（同じページ）に書きかえる。
// なぜ：古い住所は 1 年以上 301 で新しい住所へ転送しているが、転送をはさまないほうが速く、検索エンジンにも新しい住所だけを伝えられる。
//   WordPress から写しなおす（sync-from-wordpress.cjs）と古い住所が戻ってくるので、写したあとに自動で動く（tools/after-sync-*.cjs）。
// さわらないもの：このサイトの中の画像の写しの置き場（/images/ext/jugyoterrace.nijin.co.jp/…）。フォルダの名前なので変えない。
//   node tools/after-sync-zz-jugyoterrace-host.cjs        （何度動かしても同じ結果）
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const DIRS = ['site', 'nginx'].map(d => path.join(ROOT, d)).filter(d => fs.existsSync(d));
const EXT = /\.(html?|css|js|mjs|cjs|json|xml|txt|conf|svg|webmanifest)$/i;
const RULES = [
  // https://・http://・//（www. 付きも）
  [/(?:https?:)?\/\/(?:www\.)?jugyoterrace\.nijin\.co\.jp/gi, 'https://jugyoterrace.com'],
  // JSON の中（https:\/\/…）
  [/(?:https?:)?\\\/\\\/(?:www\.)?jugyoterrace\.nijin\.co\.jp/gi, 'https:\\/\\/jugyoterrace.com'],
  // URL の中に入った住所（https%3A%2F%2F…）
  [/https?%3A%2F%2F(?:www\.)?jugyoterrace\.nijin\.co\.jp/gi, 'https%3A%2F%2Fjugyoterrace.com'],
  // 文字だけの住所（リンクの文字・クリック計測の表など）。前が / のもの（画像の写しの置き場）は変えない。
  [/(?<![\/\w.%-])jugyoterrace\.nijin\.co\.jp/gi, 'jugyoterrace.com'],
];
function walk(d, o = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== '.git' && e.name !== 'node_modules') walk(p, o); } else if (EXT.test(e.name)) o.push(p); } return o; }
let files = 0, n = 0;
for (const f of DIRS.flatMap(d => walk(d))) {
  const s = fs.readFileSync(f, 'utf8');
  if (!/jugyoterrace\.nijin\.co\.jp/i.test(s)) continue;
  let t = s, c = 0;
  for (const [re, to] of RULES) t = t.replace(re, () => { c++; return to; });
  if (c) { fs.writeFileSync(f, t); files++; n += c; }
}
console.log(`授業てらすの古い住所 → jugyoterrace.com：${files} ファイル・${n} か所`);
