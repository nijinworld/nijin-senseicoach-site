// 会社の採用ページ（https://nijin.co.jp/recruit/…）へのリンクを、新しい採用サイト（https://recruit.nijin.co.jp/…）に直す（2026-12-08 採用の WordPress を消したため）。
// ほかのサブドメインの /recruit（例 tomodachi-japan.nijin.co.jp/recruit/）は別物なので変えない。何度動かしても同じ結果。
// 使い方: node fix-recruit-links.cjs <site フォルダ>
const fs = require('fs'), path = require('path');
function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
const fix = h => h
  .replace(/(https?:)?\/\/(?:www\.)?nijin\.co\.jp\/recruit(\/|(?=["'#?\s<)]))/g, 'https://recruit.nijin.co.jp/')
  .replace(/https?:\\\/\\\/(?:www\.)?nijin\.co\.jp\\\/recruit\\\//g, 'https:\\/\\/recruit.nijin.co.jp\\/')
  .replace(/https%3A%2F%2F(?:www\.)?nijin\.co\.jp%2Frecruit%2F/gi, 'https%3A%2F%2Frecruit.nijin.co.jp%2F');
module.exports = { fix };
if (require.main === module) {
  const ROOT = process.argv[2]; let n = 0;
  for (const f of walk(ROOT).filter(f => /\.(html|json|js)$/.test(f) && !/[\\/]wp-(content|includes)[\\/]/.test(f))) { const s = fs.readFileSync(f, 'utf8'), t = fix(s); if (t !== s) { fs.writeFileSync(f, t); n++; } }
  console.log('直したファイル', n);
}
