// ほかの NIJIN のサイト（nijin.co.jp・highschool・project・tomodachi-japan・allhappy・ranius・kigyojuku の WordPress）の画像を
// 直に使っているところを、このサイトの中の写し（site/images/ext/<ホスト>/wp-content/…）に向けかえる。
// なぜ：2026-12-08 から各サイトを WordPress から静的サイトへ移していて、もとの WordPress の画像の住所が消えていくため。
// 写しの画像は 1 回だけ入れた（そのころの各サイト・Web Archive から）。写しが無い画像は、さわらずに一覧に出す。何度動かしても同じ結果。
//   node tools/after-sync-localize-ext-images.cjs   （sync-from-wordpress.cjs のあとに自動で動きます）
const fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', 'site');
const SELF = (fs.readFileSync(path.join(__dirname, 'check-site.cjs'), 'utf8').match(/const HOST = 'https:\/\/([^']+)'/) || [])[1];
const HOSTS = ['nijin.co.jp', 'highschool.nijin.co.jp', 'project.nijin.co.jp', 'tomodachi-japan.nijin.co.jp', 'allhappy.nijin.co.jp', 'ranius.nijin.co.jp', 'kigyojuku.nijin.co.jp'].filter(h => h !== SELF);
// 写しが無く、もとのサイトでも消えた画像の置きかえ（ある場合だけ書く）
const SUBST = {
  // 2024/logo.png は WordPress のころから無い（構造化データの logo だけ）→ NIJIN のロゴ
  'nijin.co.jp/wp-content/uploads/2024/logo.png': 'nijin.co.jp/wp-content/uploads/2026/06/NIJINロゴ_RAINBOW背景透過-e1782038660302.png',
};
function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
const dec = s => { try { return decodeURIComponent(s); } catch { return s; } };
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hostRe = HOSTS.map(esc).join('|');
// ふつうの住所（https://・//）と、JSON の中の住所（https:\/\/…\/）の両方
const RE = new RegExp('(?:https?:)?//(?:www\\.)?(' + hostRe + ')(/wp-content/[^"\'\\s),<>]+?\\.(?:jpe?g|png|webp|gif|svg))', 'g');
const REJ = new RegExp('(?:https?:)?\\\\/\\\\/(?:www\\.)?(' + hostRe + ')((?:\\\\/[^"\'\\s,<>\\\\]+)+?\\.(?:jpe?g|png|webp|gif|svg))', 'g');
const missing = new Set(); let files = 0, n = 0;
const local = (host, p) => {
  let key = host + dec(p);
  if (SUBST[key]) key = SUBST[key];
  const f = path.join(SITE, 'images', 'ext', key);
  if (!fs.existsSync(f)) { missing.add(host + p); return null; }
  return '/images/ext/' + key.split('/').map(encodeURIComponent).join('/');
};
for (const f of walk(SITE).filter(f => /\.(html|css|xml|json)$/.test(f))) {
  const h = fs.readFileSync(f, 'utf8');
  let c = 0;
  // OGP などの content="…" と JSON（構造化データ）は、外から読まれるので https://<このサイト>/… の形にする。src・url() は / から。
  let o = h.replace(RE, (m, host, p, off, all) => { const l = local(host, p); if (!l) return m; c++; return /content=["']$/.test(all.slice(Math.max(0, off - 9), off)) ? 'https://' + SELF + l : l; });
  o = o.replace(REJ, (m, host, p) => { const l = local(host, p.replace(/\\\//g, '/')); if (!l) return m; c++; return ('https://' + SELF + l).replace(/\//g, '\\/'); });
  if (o !== h) { fs.writeFileSync(f, o); files++; n += c; }
}
console.log('直したファイル', files, '置きかえ', n, '写しが無い画像', missing.size, [...missing]);
