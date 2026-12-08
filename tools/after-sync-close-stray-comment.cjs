// 記事の本文に、こわれた「<!--」（閉じていない HTML のコメント）が混ざっているページを直す（2026-12-08）。
// WordPress では、そのあとのコメント欄の「<!-- #respond -->」の「-->」でたまたま閉じていたので、記事の後半は隠れていたが、
// フッターは出ていた。静的なサイトではコメント欄を消したので、フッターまで隠れてしまう。
// WordPress と同じ見え方にするため、その記事の </article> の直前で「-->」を閉じる（記事の後半が隠れているのは WordPress と同じ。直すなら本文を直す）。
// sync-from-wordpress.cjs が after-sync-*.cjs として自動で走らせる（手で走らせてもよい）。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let fixed = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const q = path.join(d, e.name);
    if (e.isDirectory()) walk(q);
    else if (e.name.endsWith('.html')) {
      let t = fs.readFileSync(q, 'utf8');
      let i = 0, changed = false;
      while (true) {
        const a = t.indexOf('<!--', i); if (a < 0) break;
        const b = t.indexOf('-->', a + 4); if (b < 0) break;
        const inner = t.slice(a, b);
        const art = inner.indexOf('</article>');
        // コメントが記事の終わりもフッターもまたいでいる＝こわれた「<!--」
        if (art >= 0 && /class="l-footer|<footer/.test(inner)) {
          t = t.slice(0, a + art) + '-->' + t.slice(a + art);
          changed = true; i = a + art + 3; continue;
        }
        i = b + 3;
      }
      if (changed) { fs.writeFileSync(q, t); fixed.push(path.relative(ROOT, q)); }
    }
  }
})(path.join(ROOT, 'site'));
console.log(`閉じていない <!-- を記事の終わりで閉じた：${fixed.length} ページ ${fixed.join(' ')}`);
