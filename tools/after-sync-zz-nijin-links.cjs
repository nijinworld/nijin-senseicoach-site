// NIJIN のほかのサイトへの古いリンクを、いま開ける住所に書きかえる（2026-12-09 移行の点検で足した）。
// sync-from-wordpress.cjs が after-sync-*.cjs として自動で走らせる（WordPress から拾い直しても戻らないように）。手で走らせてもよい。
//  1) https://www.nijin.co.jp/privicypolicy … 会社のサイトを静的サイトにした 12/8 から 404。WordPress のころは /privacy-policy/ へ転送されていた
//  2) https://www.nijin.co.jp/特定商取引に関する法律に基づく表示 … 同じく 404。WordPress のころは https://academy.nijin.co.jp/tuition/ へ転送されていた
//  3) https://media.nijin.co.jp/… … にじいろの前の住所。いまは証明書が合わず開けない（WordPress のころから）。同じパスの https://nijin.jp/… へ
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site');
const TOKUSHO = encodeURI('特定商取引に関する法律に基づく表示');
const rules = [
  [/https?:\/\/(?:www\.)?nijin\.co\.jp\/privicypolicy\/?(?=["'#?])/g, 'https://nijin.co.jp/privacy-policy/'],
  [new RegExp('https?://(?:www\\.)?nijin\\.co\\.jp/(?:' + TOKUSHO.replace(/%/g, '%') + '|' + TOKUSHO.toLowerCase() + '|特定商取引に関する法律に基づく表示)/?(?=["\'#?])', 'g'), 'https://academy.nijin.co.jp/tuition/'],
  [/(href=["'])https?:\/\/media\.nijin\.co\.jp(?=[\/"'])/g, '$1https://nijin.jp'],
];
let files = 0, n = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const q = path.join(d, e.name);
    if (e.isDirectory()) { if (!/^wp-(content|includes)$/.test(e.name)) walk(q); continue; }
    if (!e.name.endsWith('.html')) continue;
    const t = fs.readFileSync(q, 'utf8'); let o = t;
    for (const [re, to] of rules) o = o.replace(re, (...a) => { n++; return typeof to === 'string' ? to.replace('$1', a[1]) : to; });
    if (o !== t) { fs.writeFileSync(q, o); files++; }
  }
})(ROOT);
console.log(`NIJIN の古いリンクを書きかえた：${n} か所（${files} ファイル）`);
