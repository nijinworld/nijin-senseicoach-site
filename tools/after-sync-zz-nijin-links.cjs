// NIJIN のほかのサイトへの古いリンクを、いま開ける住所に書きかえる（2026-12-09 移行の点検で足した）。
// sync-from-wordpress.cjs が after-sync-*.cjs として自動で走らせる（WordPress から拾い直しても戻らないように）。手で走らせてもよい。
//  1) https://www.nijin.co.jp/privicypolicy … 会社のサイトを静的サイトにした 12/8 から 404。WordPress のころは /privacy-policy/ へ転送されていた
//  2) https://www.nijin.co.jp/特定商取引に関する法律に基づく表示 … 同じく 404。WordPress のころは https://academy.nijin.co.jp/tuition/ へ転送されていた
//  3) media.nijin.co.jp … にじいろの前の住所。2026-12-09 校長「もういらない。それ自体を消したい」。転送も残さないので、サイトの中から全部なくす。
//     - 画像など /wp-content/uploads/… → 同じパスの https://nijin.jp/…（nijin.jp の画像置き場に同じものがある。12/9 に 421 本とも 200 を確かめた）
//     - 記事・一覧 → にじいろ（このリポジトリが nijin.jp のとき）に同じページがあれば https://nijin.jp/同じパス、無ければ https://nijin.jp/
//     - 住所でなく文字として書かれたもの（CSS のコメントなど）→ nijin.jp
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site');
const TOKUSHO = encodeURI('特定商取引に関する法律に基づく表示');
const IS_NIJIIRO = fs.existsSync(path.join(ROOT, 'data', 'wp-api', 'posts.json'));
// 前の住所と、にじいろでの住所がちがうもの
const MOVED = { '/hirai-futoko-story/': '/hirai-hutoko/' };
function pageExists(p) {
  if (!IS_NIJIIRO) return false;
  let d; try { d = decodeURIComponent(p); } catch { d = p; }
  const f = path.join(ROOT, d);
  try { return (fs.existsSync(f) && fs.statSync(f).isFile()) || fs.existsSync(path.join(f, 'index.html')); } catch { return false; }
}
function mediaTo(m, rest) {
  rest = rest || '';
  const cut = rest.search(/[?#]/);
  let p = cut < 0 ? rest : rest.slice(0, cut); const tail = cut < 0 ? '' : rest.slice(cut);
  if (!p) p = '/';
  if (MOVED[p]) p = MOVED[p];
  if (p.startsWith('/wp-content/uploads/')) return 'https://nijin.jp' + p + tail;
  if (p === '/' || pageExists(p)) return 'https://nijin.jp' + p + tail;
  return 'https://nijin.jp/';
}
const rules = [
  [/https?:\/\/(?:www\.)?nijin\.co\.jp\/privicypolicy\/?(?=["'#?])/g, () => 'https://nijin.co.jp/privacy-policy/'],
  [new RegExp('https?://(?:www\\.)?nijin\\.co\\.jp/(?:' + TOKUSHO + '|' + TOKUSHO.toLowerCase() + '|特定商取引に関する法律に基づく表示)/?(?=["\'#?])', 'g'), () => 'https://academy.nijin.co.jp/tuition/'],
  [/(?:https?:)?\/\/media\.nijin\.co\.jp(\/[^"'\s<>)\\]*)?/g, mediaTo],
  [/media\.nijin\.co\.jp/g, () => 'nijin.jp'],
];
let files = 0, n = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const q = path.join(d, e.name);
    if (e.isDirectory()) { if (!/^wp-(content|includes)$/.test(e.name)) walk(q); continue; }
    if (!/\.(html|xml|json|txt)$/.test(e.name)) continue;
    const t = fs.readFileSync(q, 'utf8'); let o = t;
    for (const [re, fn] of rules) o = o.replace(re, (...a) => { n++; return fn(...a); });
    if (o !== t) { fs.writeFileSync(q, o); files++; }
  }
})(ROOT);
console.log(`NIJIN の古いリンクを書きかえた：${n} か所（${files} ファイル）`);
