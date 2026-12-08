// 記事一覧の「抜粋」をスマホ・タブレットの幅では隠す（2026-12-08）。
// WordPress（テーマ SWELL）は、スマホで開いたときだけ抜粋の無い HTML を返していた（wp_is_mobile）。静的なサイトは HTML が 1 種類なので、
// 同じ見た目にするため、SWELL がスマホ向けの並びに変わる幅（959px 以下）で .p-postList__excerpt を隠す。
// sync-from-wordpress.cjs が after-sync-*.cjs として自動で走らせる（手で走らせてもよい）。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const TAG = '<style id="nj-sp-excerpt">@media (max-width:959px){.p-postList__excerpt{display:none}}</style>';
let n = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const q = path.join(d, e.name);
    if (e.isDirectory()) walk(q);
    else if (e.name.endsWith('.html')) {
      const t = fs.readFileSync(q, 'utf8');
      if (!t.includes('p-postList__excerpt') || t.includes('id="nj-sp-excerpt"')) continue;
      const out = t.replace('</head>', TAG + '\n</head>');
      if (out !== t) { fs.writeFileSync(q, out); n++; }
    }
  }
})(path.join(ROOT, 'site'));
console.log(`抜粋をスマホ幅で隠す CSS を ${n} ページに入れた`);
