// 2026-12-10 開かないリンク先（古い WordPress のころから 404 だったもの）を直す。
//   表：tools/data/dead-links-1210.txt（毎朝の見守り sites-migration-daily-watch が見つけたもの）
//   - 2 列目がある行：そこへつなぎ直す（同じ名前の画像が別の月のフォルダにあった）
//   - 2 列目が無い行：<a> はリンクを外して文字だけ残す・<img> は外す（中身の文はそのまま）
// sync-from-wordpress.cjs が after-sync-*.cjs として最後に自動で走らせる（WordPress から拾い直しても戻らないように）。手で走らせてもよい。
// 何度動かしても同じ結果になる。<script> の中（台本の文字）はさわらない。
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..', 'site');
const TABLE = path.join(__dirname, 'data', 'dead-links-1210.txt');
if (!fs.existsSync(TABLE)) { console.log('dead-links：表がないので何もしません'); process.exit(0); }
const HOST = (() => {
  for (const f of ['index.html', 'lp/index.html']) {
    try { const m = fs.readFileSync(path.join(ROOT, f), 'utf8').match(/<link rel=["']canonical["'] href=["']https?:\/\/([^/"']+)/); if (m) return m[1]; } catch {}
  }
  return '';
})();
const dec = s => { try { return decodeURI(s); } catch { return s; } };
const DEAD = new Map();
for (const line of fs.readFileSync(TABLE, 'utf8').split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue;
  const [u, to] = line.split('\t');
  // 住所が引っ越していても（授業てらす jugyoterrace.nijin.co.jp → jugyoterrace.com）パスで当てる
  try { DEAD.set(dec(new URL(u).pathname + new URL(u).search), to || ''); } catch {}
}
const pageUrl = rel => {
  const p = rel.split(path.sep).join('/');
  const u = p === 'index.html' ? '/' : p.endsWith('/index.html') ? '/' + p.slice(0, -'index.html'.length) : '/' + p;
  return new URL(encodeURI(u), `https://${HOST || 'example.invalid'}/`);
};
const keyOf = (raw, base) => {
  let abs; try { abs = new URL(raw.replace(/&amp;/g, '&'), base); } catch { return null; }
  if (HOST && abs.hostname !== HOST && !(HOST === 'jugyoterrace.com' && abs.hostname === 'jugyoterrace.nijin.co.jp')) return null;
  if (!/^https?:$/.test(abs.protocol)) return null;
  const k = dec(abs.pathname + abs.search);
  return DEAD.has(k) ? k : null;
};
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}=(["'])([^"']*)\\1`, 'i')); return m ? m[2] : null; };
let files = 0, unlinked = 0, removedImg = 0, relinked = 0, removedCard = 0;
function fixChunk(html, base) {
  // 画像：つなぎ直す か 外す
  html = html.replace(/<img\b[^>]*>/gi, tag => {
    let dead = false, out = tag;
    for (const a of ['src', 'data-src']) {
      const v = attr(tag, a); if (!v) continue;
      const k = keyOf(v, base); if (k === null) continue;
      const to = DEAD.get(k);
      if (to) { out = out.split(`${a}="${v}"`).join(`${a}="${to}"`).split(`${a}='${v}'`).join(`${a}='${to}'`); relinked++; }
      else dead = true;
    }
    if (dead) { removedImg++; return ''; }
    return out;
  });
  // リンク：つなぎ直す か 外して文字だけ残す
  html = html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (all, attrs, inner) => {
    const v = attr(' ' + attrs, 'href'); if (!v) return all;
    const k = keyOf(v, base); if (k === null) return all;
    const to = DEAD.get(k);
    if (to) { relinked++; return all.replace(`href="${v}"`, `href="${to}"`).replace(`href='${v}'`, `href='${to}'`); }
    // カードやボタンの形のリンク（class がある・ブロックで並ぶ）は、文字だけ残すと形がくずれるので、まるごと外す。
    // ブログカードの題（p-blogCard__title）と、文の中のふつうのリンクは、文字だけ残す。
    if ((/\sclass=/i.test(' ' + attrs) && !/p-blogCard__title/.test(attrs)) || /display:\s*(flex|block|grid|inline-block)/i.test(attrs)) { removedCard++; return ''; }
    unlinked++; return inner;
  });
  // 画像やカードを外したあとに空になった入れ物
  html = html.replace(/<noscript>\s*<\/noscript>/gi, '').replace(/<figure\b[^>]*>\s*<\/figure>/gi, '').replace(/<li\b[^>]*>\s*<\/li>/gi, '');
  return html;
}
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'wp-content' && e.name !== 'wp-includes') walk(p); continue; }
    if (!e.name.endsWith('.html')) continue;
    const t = fs.readFileSync(p, 'utf8');
    const base = pageUrl(path.relative(ROOT, p));
    // <script>…</script> は切り分けて、外側だけ直す
    const parts = t.split(/(<script\b[\s\S]*?<\/script>)/i);
    const n = parts.map((s, i) => (i % 2 ? s : fixChunk(s, base))).join('');
    if (n !== t) { fs.writeFileSync(p, n); files++; }
  }
}
walk(ROOT);
console.log(`dead-links：${files} ファイル・リンクを外した ${unlinked}・カードを外した ${removedCard}・画像を外した ${removedImg}・つなぎ直した ${relinked}`);
