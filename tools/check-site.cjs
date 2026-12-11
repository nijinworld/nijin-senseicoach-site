// 公開の前に必ず通すチェック。1つでも「だめ」があれば、終了コード 1 で止まります。
//   node tools/check-site.cjs
// 見ること：
//   - サイトの中のリンク・画像・CSS・JS が、ファイルとしてあるか（無い＝リンク切れ）
//   - WordPress の API・管理画面の住所が残っていないか
//   - どのページにも <title> と canonical（senseicoach.nijin.co.jp のページ）があるか
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site');
const HOST = 'https://senseicoach.nijin.co.jp';
const redirects = fs.readFileSync(path.join(__dirname, '..', 'nginx', 'redirects.conf'), 'utf8');
const redirectFrom = new Set([...redirects.matchAll(/^\s+"(\/[^"]*)"\s+"[^"]+";/gm)].map(m => m[1]));

// WordPress のころから切れていたもの（tools/wp-broken.txt）は数えない
const wpBroken = new Set((fs.existsSync(path.join(__dirname, 'wp-broken.txt')) ? fs.readFileSync(path.join(__dirname, 'wp-broken.txt'), 'utf8') : '').split(/\r?\n/).filter(l => l && !l.startsWith('#')));
function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
const files = walk(ROOT);
const exists = new Set(files.map(f => '/' + path.relative(ROOT, f).split(path.sep).join('/')));
if (exists.has('/data/wp-posts/1.json')) exists.add('/data/wp-posts'); // 記事一覧の写し（nginx が ?… で N.json を返す）
function resolves(u) {
  let p = u.split('#')[0].split('?')[0];
  if (!p || p === '/') return true;
  if (/^\/(wp-admin|wp-login\.php|xmlrpc\.php|feed)(\/|$)/.test(p) || /\/feed\/?$/.test(p)) return true; // nginx が 404・転送で答える
  try { p = decodeURI(p); } catch { /* そのまま */ }
  if (exists.has(p) || wpBroken.has(p) || wpBroken.has(p.replace(/\/?$/, '/'))) return true;
  if (exists.has(p.replace(/\/?$/, '/') + 'index.html')) return true;
  if (redirectFrom.has(p) || redirectFrom.has(p.replace(/\/?$/, '/')) || redirectFrom.has(encodeURI(p))) return true;
  return false;
}
const problems = {};
const add = (kind, file, detail) => { (problems[kind] = problems[kind] || []).push(`${file}: ${detail}`); };
let pages = 0;
for (const f of files.filter(f => f.endsWith('.html'))) {
  const rel = '/' + path.relative(ROOT, f).split(path.sep).join('/');
  if (rel.startsWith('/wp-content/') || rel.startsWith('/wp-includes/')) continue;
  const h = fs.readFileSync(f, 'utf8');
  pages++;
  if (rel === '/404.html') continue;
  if (!/<title>[^<]+<\/title>/.test(h)) add('タイトルが無い', rel, '');
  const canon = (h.match(/<link rel=["']canonical["'] href=["']([^"']+)["']/) || [])[1];
  const noindex = /<meta name=['"]robots['"][^>]*noindex/i.test(h); // 検索に出さないページ（投稿者の一覧など）は canonical が無くてよい
  if (!canon) { if (!noindex) add('canonical が無い', rel, ''); }
  else if (!canon.startsWith(HOST + '/')) add('canonical がほかのサイト', rel, canon);
  else if (!resolves(canon.slice(HOST.length))) add('canonical の行き先が無い', rel, canon);
  // 構造化データは JSON として読めること（2026-12-09）
  for (const m of h.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) { try { JSON.parse(m[1]); } catch (e) { add('構造化データが JSON として読めない', rel, e.message.slice(0, 60)); } }
  if (/wp-json|admin-ajax|wp-login/.test(h)) add('WordPress の API が残っている', rel, (h.match(/.{0,40}(wp-json|admin-ajax|wp-login).{0,20}/) || [''])[0]);
  for (const m of h.matchAll(/\b(?:href|src|data-src)=["'](\/[^"'\s]*)["']/g)) {
    if (m[1].startsWith('//')) continue;
    if (m[1].includes('${')) continue; // ページの JS が記事ごとに作るリンクの型（例：/${p.slug}/）。本物の住所ではないので数えない（2026-12-11）
    if (!resolves(m[1].replace(/&amp;/g, '&'))) add('リンク切れ（サイトの中）', rel, m[1]);
  }
  for (const m of h.matchAll(/\b(?:srcset|data-srcset)=["']([^"']+)["']/g)) {
    for (const part of m[1].split(',')) { const u = part.trim().split(/\s+/)[0]; if (u.startsWith('/') && !u.startsWith('//') && !u.includes('${') && !resolves(u)) add('画像切れ（srcset）', rel, u); }
  }
}
// サイトマップの住所は、このサイトの本番の住所で、% の形（日本語のままにしない）であること（2026-12-09）
if (fs.existsSync(path.join(ROOT, 'sitemap.xml'))) for (const m of fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g)) {
  if (!m[1].startsWith(HOST + '/')) add('サイトマップにほかのサイトの住所', '/sitemap.xml', m[1]);
  else if (/[^\x21-\x7e]/.test(m[1])) add('サイトマップの住所が % の形でない', '/sitemap.xml', m[1]);
}
let bad = 0;
for (const [kind, list] of Object.entries(problems)) {
  bad += list.length;
  console.log(`\n■ ${kind}：${list.length}件`);
  for (const line of [...new Set(list)].slice(0, 15)) console.log('  ' + line);
}
console.log(`\nページ ${pages}・ファイル ${files.length}・だめ ${bad}件`);
process.exit(bad ? 1 : 0);
