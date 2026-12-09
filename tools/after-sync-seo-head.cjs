// 検索エンジン向けの <head> の小さなこわれを直す（2026-12-09 SEO の見直し）。WordPress のころからのこわれも直す。
//  1) 構造化データ（<script type="application/ld+json">）が JSON として読めないとき、よくある書きまちがい
//     （「}」と「{」のあいだのカンマ抜け・最後の余分なカンマ）だけを直す。直して読めるようになったときだけ書きかえる。
//  2) 同じ中身の <meta name="description"> と <link rel="canonical"> が 2 つあるとき、あとの方を消す（SEO の道具が 2 つ入っていたページ）。
// sync-from-wordpress.cjs が after-sync-*.cjs として自動で走らせる（手で走らせてもよい）。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site');
const ok = s => { try { JSON.parse(s); return true; } catch { return false; } };
let ld = 0, dup = 0, body = 0; const files = [];
//  3) 本文（<body> の中）に貼りこまれた <title>・<meta name="description">・og:／twitter: の <meta>・<link rel="canonical"> を消す
//     （書き手がほかの HTML をまるごと貼った記事。授業てらすの /mitateru-jugyo/ では本文の canonical が 404 のページを指していた・2026-12-09）。
//     <svg> の中の <title> は残す。
function cleanBody(t) {
  const b = t.search(/<body[\s>]/i); if (b < 0) return [t, 0];
  let n = 0;
  // <script>・<style>・<textarea>・<template> の中（JS の文字列で印刷用の <title> を作るなど）はさわらない
  const parts = t.slice(b).split(/(<(script|style|textarea|template)\b[\s\S]*?<\/\2>)/i);
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 3 === 2) continue; // split の 2 つ目のかっこ（タグ名）
    let x = parts[i];
    if (i % 3 === 0) {
      x = x.replace(/<link\s+rel=["']canonical["'][^>]*>[ \t]*\n?/gi, () => { n++; return ''; });
      x = x.replace(/<meta\s+(?:name|property)=["'](?:description|og:[a-z_:]+|twitter:[a-z_:]+)["'][^>]*>[ \t]*\n?/gi, () => { n++; return ''; });
      x = x.replace(/<title>[\s\S]*?<\/title>[ \t]*\n?/gi, (m, off, all) => { const before = all.slice(0, off); if (before.lastIndexOf('<svg') > before.lastIndexOf('</svg>')) return m; n++; return ''; });
    }
    out.push(x);
  }
  return [t.slice(0, b) + out.join(''), n];
}
function fixHead(t) {
  let n = 0;
  const end = t.search(/<\/head>/i); if (end < 0) return [t, 0];
  let head = t.slice(0, end);
  for (const [re, key] of [[/<meta\s+name=["']description["']\s+content=(["'])([\s\S]*?)\1\s*\/?>/gi, m => m[2].trim()], [/<link\s+rel=["']canonical["']\s+href=(["'])([^"']*)\1\s*\/?>/gi, m => m[2].trim()]]) {
    const all = [...head.matchAll(re)];
    if (all.length < 2 || new Set(all.map(key)).size !== 1) continue;
    for (const m of all.slice(1).reverse()) { head = head.slice(0, m.index) + head.slice(m.index + m[0].length); n++; }
  }
  return [head + t.slice(end), n];
}
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const q = path.join(d, e.name);
    if (e.isDirectory()) { if (!/^wp-(content|includes)$/.test(e.name)) walk(q); continue; }
    if (!e.name.endsWith('.html')) continue;
    const t = fs.readFileSync(q, 'utf8');
    let changed = 0;
    let out = t.replace(/(<script[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi, (m, a, body, c) => {
      if (ok(body)) return m;
      const fixed = body.replace(/\}(\s*)\{"@type"/g, '},$1{"@type"').replace(/,(\s*[\]}])/g, '$1');
      if (!ok(fixed)) return m;
      changed++; ld++; return a + fixed + c;
    });
    const [o2, n] = fixHead(out); out = o2; dup += n; changed += n;
    const [o3, nb] = cleanBody(out); out = o3; body += nb; changed += nb;
    if (changed) { fs.writeFileSync(q, out); files.push(path.relative(ROOT, q)); }
  }
})(ROOT);
console.log(`構造化データを直した：${ld} か所・同じ description / canonical の 2 つ目を消した：${dup} か所・本文に貼りこまれた head の札を消した：${body} か所（${files.length} ファイル）`);
