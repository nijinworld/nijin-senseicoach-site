// 記事一覧の「抜粋」をスマホ・タブレットの幅では隠す（2026-12-08）。
// WordPress（テーマ SWELL）は、スマホで開いたときだけ抜粋の無い HTML を返していた（wp_is_mobile）。静的なサイトは HTML が 1 種類なので、
// 同じ見た目にするため、SWELL がスマホ向けの並びに変わる幅（959px 以下）で .p-postList__excerpt を隠す。
// 抜粋が無いとき SWELL は日付（meta）の上を .25em にしているので、それもそろえる（隠すだけだと 1 枚ごとに 5px ずれる）。
// sync-from-wordpress.cjs が after-sync-*.cjs として自動で走らせる（手で走らせてもよい）。前の版のタグは入れかえる。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
// 2026-12-09：このサイトの「追加 CSS」（wp-custom-css）が抜粋に display:-webkit-box !important を付けていて、隠せていなかった。!important と強い指定で上書きする。
const TAG = '<style id="nj-sp-excerpt">@media (max-width:959px){html body .p-postList__excerpt{display:none!important}'
  + '.-type-card .p-postList__title+.p-postList__excerpt+.p-postList__meta,.-type-list .p-postList__title+.p-postList__excerpt+.p-postList__meta{margin-top:.25em}}</style>';
let n = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const q = path.join(d, e.name);
    if (e.isDirectory()) walk(q);
    else if (e.name.endsWith('.html')) {
      const t = fs.readFileSync(q, 'utf8');
      if (!t.includes('p-postList__excerpt')) continue;
      const out = t.includes('id="nj-sp-excerpt"')
        ? t.replace(/<style id="nj-sp-excerpt">[\s\S]*?<\/style>/, TAG)
        : t.replace('</head>', TAG + '\n</head>');
      if (out !== t) { fs.writeFileSync(q, out); n++; }
    }
  }
})(path.join(ROOT, 'site'));
console.log(`抜粋をスマホ幅で隠す CSS を ${n} ページに入れた（入れかえ含む）`);
