// 新しい記事を 1 本足す（WordPress の「投稿」の代わり・2026-12-09）。にじいろ・授業てらす・中学校てらす・先生キャリアコーチで同じファイル。
//   node tools/add-post.cjs posts/<記事>.md          … 足す（同じ slug でもう一度動かすと「上書き」になる。二重にはならない）
//   node tools/add-post.cjs posts/<記事>.md --dry    … 変わるファイルを表示するだけ（何も書かない）
//   node tools/add-post.cjs --check                  … この道具の決まり（ページ送り）が今のサイトと同じか確かめる
// 使い方の説明（書く人向け）：tools/ADD-POST.md
//
// 入力（.md の頭の「---」の間、または .json）：
//   slug（住所・半角英小文字と数字と -）・title・date（日本時間。省略＝いま。上書きのときは前の公開日のまま）
//   categories（カテゴリの slug。最初のものがパンくずと一覧のラベル）・tags（省略可）・author（投稿者の slug）
//   description（検索結果に出る説明）・excerpt（一覧に出る抜粋。省略＝description）
//   eyecatch（アイキャッチ画像の住所 /wp-content/uploads/…）・eyecatch_alt（省略＝題）
//   本文：「---」の下に HTML（または簡単な Markdown）。.json なら body か body_file。
//
// すること：
//   1. site/<slug>/index.html を作る（同じカテゴリのいちばん新しい記事を型にして、題・説明・og・canonical・構造化データ・日付・
//      パンくず・カテゴリ・タグ・アイキャッチ・本文・目次・前後の記事・投稿者を入れかえる。ヘッダー・フッター・サイドバーは型のまま）
//   2. 一覧ページ（カテゴリ（親カテゴリも）・投稿者・タグ・投稿ページ）のいちばん上に入れて、後ろへずらす（1 ページの件数は今と同じ。ページが増えれば作る）
//   3. どのページにもある「新着記事」の部品や、ページの中の「新しい順の記事リスト」（中身から新着の並びだと分かるもの）に入れる
//   4. 前の記事の「次の記事」リンク
//   5. ページの JS が読む記事一覧の写し（site/data/wp-posts/N.json・site/data/wp-api/posts.json）
//   6. nginx/redirects.conf の ?p=番号 の転送・site/sitemap.xml（tools/gen-sitemap.cjs）
//   7. 画像が保存場所（Cloud Storage）から配られるサイト（にじいろ）は、保存場所にあるか確かめて tools/data/media*.txt に足す
//   8. tools/check-site.cjs で点検
// しないこと：人気記事ランキング（毎朝の集計）・関連記事（型の記事のものをそのまま使う）・カテゴリやタグや投稿者を新しく作ること。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const REPO = path.join(__dirname, '..'), SITE = path.join(REPO, 'site');
const HOST = (fs.readFileSync(path.join(__dirname, 'check-site.cjs'), 'utf8').match(/const HOST = '([^']+)'/) || [])[1];
if (!HOST) { console.error('STOP tools/check-site.cjs の HOST が読めません'); process.exit(1); }
const ARGS = process.argv.slice(2);
const DRY = ARGS.includes('--dry'), NOCHECK = ARGS.includes('--no-check');

// ---------------------------------------------------------------- 小さな道具
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
const decode = s => String(s).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENT[n] !== undefined ? ENT[n] : m);
const text = html => decode(String(html).replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const dec = u => { try { return decodeURI(u); } catch { return u; } };
const norm = u => dec(String(u).replace(HOST, '').split('#')[0].split('?')[0]).replace(/\/?$/, '/');
const rel = abs => String(abs || '').replace(HOST, '');
const relOf = f => '/' + path.relative(SITE, path.dirname(f)).split(path.sep).join('/').replace(/\/?$/, '/').replace(/^\/+/, '');
const fileOf = r => path.join(SITE, dec(r), 'index.html');
const splitAll = (s, a, b) => s.split(a).join(b);
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function cw(cp) { return (cp >= 0x1100 && cp <= 0x115F) || (cp >= 0x2E80 && cp <= 0x303E) || (cp >= 0x3041 && cp <= 0x33FF) || (cp >= 0x3400 && cp <= 0x4DBF) || (cp >= 0x4E00 && cp <= 0x9FFF) || (cp >= 0xAC00 && cp <= 0xD7A3) || (cp >= 0xF900 && cp <= 0xFAFF) || (cp >= 0xFF00 && cp <= 0xFF60) || (cp >= 0xFFE0 && cp <= 0xFFE6) ? 2 : 1; }
function strimwidth(s, width, marker) { // WordPress の抜粋と同じ切り方（全角は幅 2）
  const chars = [...s]; let w = 0; for (const c of chars) w += cw(c.codePointAt(0));
  if (w <= width) return s;
  let out = '', ww = 0; for (const c of chars) { const x = cw(c.codePointAt(0)); if (ww + x > width - marker.length) break; out += c; ww += x; }
  return out + marker;
}
function walk(d, o = []) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    if (d === SITE && ['wp-content', 'wp-includes', 'data', 'assets', 'images'].includes(f.name)) continue;
    const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : f.name === 'index.html' && o.push(p);
  }
  return o;
}
// 書きこみは最後にまとめて（--dry のときは表示だけ）
const OUT = new Map(), CREATED = [];
const cur = f => OUT.has(f) ? OUT.get(f) : (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null);
const put = (f, s) => { const o = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; if (o === s) OUT.delete(f); else OUT.set(f, s); };

// 日付：日本時間の Date をいろいろな形に
const pad = n => String(n).padStart(2, '0');
function jstParts(d) { const j = new Date(d.getTime() + 9 * 3600e3); return { y: j.getUTCFullYear(), m: j.getUTCMonth() + 1, d: j.getUTCDate(), H: j.getUTCHours(), M: j.getUTCMinutes(), S: j.getUTCSeconds() }; }
const isoJst = d => { const p = jstParts(d); return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.H)}:${pad(p.M)}:${pad(p.S)}`; };
const isoUtc = d => d.toISOString().slice(0, 19);
const ymd = d => isoJst(d).slice(0, 10);
const jaDate = d => { const p = jstParts(d); return `${p.y}年${p.m}月${p.d}日`; };
const likeTpl = (d, tpl) => /\+00:00$|Z$/.test(tpl || '') ? isoUtc(d) + '+00:00' : isoJst(d) + '+09:00'; // 型と同じ書き方（Yoast は UTC・Rank Math は日本時間）
function parseJst(s) {
  const m = String(s).trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) throw new Error('date の形がわかりません（例 2026-12-10 09:00）: ' + s);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], (+m[4] || 0) - 9, +m[5] || 0, +m[6] || 0));
}

// 構造化データ（ld+json）を読んで、直して、もとと同じ書き方（\/ や \uXXXX）で戻す
function ldEach(h, fn) {
  return h.replace(/(<script type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g, (m, a, j, b) => {
    let o; try { o = JSON.parse(j); } catch { return m; }
    const before = JSON.stringify(o); fn(o); if (JSON.stringify(o) === before) return m;
    let s = JSON.stringify(o);
    if (/\\\//.test(j)) s = s.replace(/\//g, '\\/');
    if (/\\u[0-9a-fA-F]{4}/.test(j)) s = s.replace(/[\u007f-￿]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
    return a + s + b;
  });
}
const graphOf = o => Array.isArray(o['@graph']) ? o['@graph'] : [o];
const types = n => [].concat(n && n['@type'] || []);
const isArticle = n => types(n).some(t => /Article|BlogPosting/.test(t));
function deepStr(o, f) { if (Array.isArray(o)) return o.map(x => deepStr(x, f)); if (o && typeof o === 'object') { for (const k of Object.keys(o)) o[k] = deepStr(o[k], f); return o; } return typeof o === 'string' ? f(o) : o; }
function ldGraph(h) { const out = []; for (const m of h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) { try { out.push(...graphOf(JSON.parse(m[1]))); } catch { } } return out; }

// 画像の大きさ（JPEG・PNG・WebP・GIF の頭を読む）
function imageSize(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), type: 'image/png' };
  if (b[0] === 0x47 && b[1] === 0x49) return { w: b.readUInt16LE(6), h: b.readUInt16LE(8), type: 'image/gif' };
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const c = b.toString('ascii', 12, 16);
    if (c === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3), type: 'image/webp' };
    if (c === 'VP8L') { const n = b.readUInt32LE(21); return { w: (n & 0x3FFF) + 1, h: ((n >> 14) & 0x3FFF) + 1, type: 'image/webp' }; }
    return { w: b.readUInt16LE(26) & 0x3FFF, h: b.readUInt16LE(28) & 0x3FFF, type: 'image/webp' };
  }
  if (b[0] === 0xFF && b[1] === 0xD8) {
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xFF) { i++; continue; }
      const mk = b[i + 1], len = b.readUInt16BE(i + 2);
      if (mk >= 0xC0 && mk <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(mk)) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5), type: 'image/jpeg' };
      i += 2 + len;
    }
  }
  return null;
}
// 画像の保存場所（nginx が /wp-content/uploads/ を Cloud Storage から配るサイト）
const NGINX = fs.existsSync(path.join(REPO, 'nginx', 'default.conf')) ? fs.readFileSync(path.join(REPO, 'nginx', 'default.conf'), 'utf8') : '';
const BUCKET = (NGINX.match(/rewrite \^ \/([a-z0-9._-]+)\$uri break;\s*proxy_pass https:\/\/storage\.googleapis\.com/) || [])[1] || null;
const MEDIA_TXT = path.join(__dirname, 'data', 'media.txt'), MEDIA_EXTRA = path.join(__dirname, 'data', 'media-extra.txt');
const mediaList = fs.existsSync(MEDIA_TXT) ? new Set(fs.readFileSync(MEDIA_TXT, 'utf8').split(/\r?\n/).filter(Boolean)) : null;
const newMedia = [];
async function imageInfo(u) {
  const f = path.join(SITE, dec(u));
  if (fs.existsSync(f)) return imageSize(fs.readFileSync(f)) || {};
  if (BUCKET && dec(u).startsWith('/wp-content/uploads/')) {
    const r = await fetch(`https://storage.googleapis.com/${BUCKET}${encodeURI(dec(u))}`, { headers: { Range: 'bytes=0-65535' } });
    if (r.ok || r.status === 206) { if (!mediaList.has(dec(u))) newMedia.push(dec(u)); return imageSize(Buffer.from(await r.arrayBuffer())) || {}; }
    throw new Error(`画像が site/ にも保存場所 gs://${BUCKET} にもありません: ${u}\n  → gcloud storage cp <画像> gs://${BUCKET}${path.posix.dirname(dec(u))}/ で入れてから、もう一度動かしてください`);
  }
  throw new Error('画像がありません: site' + dec(u) + '（画像は site/images/年-月/ に置いて、/images/年-月/ファイル名 と書いてください）');
}

// ---------------------------------------------------------------- 入力を読む
function parseFront(src) {
  const m = src.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) throw new Error('はじめに「---」で囲んだ設定（slug・title など）が要ります');
  const o = {}; let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const li = line.match(/^\s*-\s+(.*)$/);
    if (li && key) { o[key] = [].concat(o[key] || []).concat(unq(li[1])); continue; }
    const kv = line.match(/^([A-Za-z_]+)\s*:\s*(.*)$/);
    if (!kv) throw new Error('設定の行が読めません: ' + line);
    key = kv[1]; const v = kv[2].trim();
    o[key] = v === '' ? [] : /^\[.*\]$/.test(v) ? v.slice(1, -1).split(',').map(s => unq(s.trim())).filter(Boolean) : unq(v);
  }
  return { meta: o, body: m[2] };
  function unq(s) { s = s.trim(); return /^(["']).*\1$/.test(s) ? s.slice(1, -1) : s; }
}
// かんたんな Markdown（見出し・段落・箇条書き・番号・引用・太字・リンク・画像・区切り線）。HTML の行はそのまま。
function md(src) {
  const inl = s => esc(s).replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1">').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const out = []; let para = [], list = null;
  const flush = () => { if (para.length) out.push('<p>' + para.map(inl).join('<br>') + '</p>'); para = []; if (list) { out.push(`<${list.t}>` + list.items.map(x => `<li>${inl(x)}</li>`).join('') + `</${list.t}>`); list = null; } };
  for (const line of src.split(/\r?\n/)) {
    let m;
    if (!line.trim()) { flush(); continue; }
    if (/^\s*</.test(line)) { flush(); out.push(line); continue; }
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) { flush(); out.push(`<h${m[1].length}>${inl(m[2])}</h${m[1].length}>`); continue; }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) { flush(); out.push('<hr>'); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { flush(); out.push(`<blockquote><p>${inl(m[1])}</p></blockquote>`); continue; }
    if ((m = line.match(/^\s*([-*]|\d+\.)\s+(.*)$/))) { const t = /\d/.test(m[1]) ? 'ol' : 'ul'; if (para.length || (list && list.t !== t)) flush(); list = list || { t, items: [] }; list.items.push(m[2]); continue; }
    if (list) flush();
    para.push(line.trim());
  }
  flush();
  return out.join('\n');
}
function readInput(file) {
  const src = fs.readFileSync(file, 'utf8');
  let meta, body;
  if (/\.json$/i.test(file)) { meta = JSON.parse(src); body = meta.body_file ? fs.readFileSync(path.resolve(path.dirname(file), meta.body_file), 'utf8') : (meta.body || ''); }
  else ({ meta, body } = parseFront(src));
  body = body.trim();
  if (!/^</.test(body)) body = md(body);
  const list = v => [].concat(v || []).flatMap(x => String(x).split(',')).map(s => s.trim()).filter(Boolean);
  const p = {
    slug: String(meta.slug || '').trim(), title: String(meta.title || '').trim(), seoTitle: String(meta.seo_title || '').trim(), date: meta.date ? parseJst(meta.date) : null,
    categories: list(meta.categories || meta.category), tags: list(meta.tags), author: String(meta.author || '').trim(),
    description: String(meta.description || '').trim(), excerpt: String(meta.excerpt || '').trim(),
    eyecatch: String(meta.eyecatch || '').trim(), eyecatchAlt: String(meta.eyecatch_alt || '').trim(), body,
  };
  if (!/^[a-z0-9][a-z0-9-]*$/.test(p.slug)) throw new Error('slug は半角の英小文字・数字・- にしてください: ' + p.slug);
  if (!p.title) throw new Error('title がありません');
  if (!p.categories.length) throw new Error('categories がありません');
  if (!p.body) throw new Error('本文がありません');
  if (p.eyecatch && !p.eyecatch.startsWith('/')) p.eyecatch = rel(p.eyecatch);
  if (!p.description) p.description = strimwidth(text(p.body), 240, '…');
  if (!p.excerpt) p.excerpt = p.description;
  return p;
}

// ---------------------------------------------------------------- サイトを読む
function readPost(h, r) {
  const bc = (h.match(/id="body_wrap" class="([^"]*)"/) || [])[1] || '';
  const meta = n => (h.match(new RegExp(`<meta (?:property|name)="${n}" content="([^"]*)"`)) || [])[1];
  const tl = (h.match(/<div class="p-articleMetas__termList c-categoryList">([\s\S]*?)<\/div>/) || [, ''])[1];
  const tg = (h.match(/<div class="p-articleMetas__termList c-tagList">([\s\S]*?)<\/div>/) || [, ''])[1];
  const terms = s => [...s.matchAll(/href="([^"]+)" data-(?:cat|tag)-id="(\d+)">\s*([\s\S]*?)\s*<\/a>/g)].map(m => ({ href: rel(m[1]), id: +m[2], name: m[3].trim() }));
  const g = ldGraph(h), art = g.find(isArticle) || {};
  const au = art.author && (Array.isArray(art.author) ? art.author[0] : art.author) || {};
  const md = (h.match(/<span class="__md">([^<]+)<\/span>/) || [])[1];
  return {
    href: r, id: +((bc.match(/\bpostid-(\d+)/) || [])[1] || 0),
    titleHtml: ((h.match(/<h1 class="c-postTitle__ttl">([\s\S]*?)<\/h1>/) || [])[1] || '').trim(),
    pub: meta('article:published_time') || '', mod: meta('article:modified_time') || meta('article:published_time') || '',
    cats: terms(tl), tags: terms(tg), img: rel(meta('og:image') || ''), iw: +(meta('og:image:width') || 0), ih: +(meta('og:image:height') || 0),
    desc: meta('description') || '', authorName: au.name || '', authorId: au['@id'] || '', md,
  };
}
function catChain(href) { // /category/a/b/ → [/category/a/, /category/a/b/]
  const parts = norm(href).split('/').filter(Boolean); const out = [];
  for (let i = 2; i <= parts.length; i++) out.push('/' + parts.slice(0, i).join('/') + '/');
  return out;
}
function scanSite(slug) {
  const files = walk(SITE);
  const posts = [], pages = [], catInfo = new Map(), tagInfo = new Map(), archives = new Map(), mdVotes = { pad: 0, nopad: 0 };
  const me = `/${slug}/`;
  for (const f of files) {
    const h = fs.readFileSync(f, 'utf8'), r = relOf(f);
    const bc = (h.match(/id="body_wrap" class="([^"]*)"/) || [])[1] || '';
    if (/\bsingle-post\b/.test(bc)) {
      const p = readPost(h, r); p.file = f; posts.push(p);
      for (const c of p.cats) catInfo.set(norm(c.href), c);
      for (const t of p.tags) tagInfo.set(norm(t.href), t);
      if (p.md && p.pub) { const [mm, dd] = p.md.split('/'); if (/^0/.test(mm) || /^0/.test(dd)) mdVotes.pad++; else if (mm.length === 1 || dd.length === 1) mdVotes.nopad++; }
    }
    const lists = [...h.matchAll(/<ul class="(p-postList[^"]*)"/g)].map(m => m[1]).filter(c => !/p-relatedPosts|-w-ranking/.test(c));
    const isArchive = /(^|\s)(archive|blog)(\s|$)/.test(bc);
    if (lists.length || h.includes(`"${me}"`)) pages.push({ file: f, rel: r, isArchive });
    if (isArchive) {
      const m = r.match(/^(.*\/)page\/(\d+)\/$/), base = m ? m[1] : r, n = m ? +m[2] : 1;
      const a = archives.get(base) || { base, pages: {}, kind: (bc.match(/^(?:archive\s+)?(blog|category|author|tag)\b/) || bc.match(/\b(category|author|tag)\b/) || [, 'other'])[1], bc };
      a.pages[n] = f; if (n === 1) { a.bc = bc; a.title = (h.match(/<title>([^<]*)<\/title>/) || [])[1]; a.name = (h.match(/<span class="c-pageTitle__inner">([^<]+)/) || [])[1]; a.count = (mainList(h) || { items: [] }).items.length; }
      if (n === 2) a.title2 = (h.match(/<title>([^<]*)<\/title>/) || [])[1];
      archives.set(base, a);
      if (a.kind === 'category' && n === 1) { const id = +((bc.match(/\bcategory-(\d+)\b/) || [])[1] || 0); if (id && !catInfo.has(norm(base))) catInfo.set(norm(base), { href: base, id, name: a.name || '' }); }
      if (a.kind === 'tag' && n === 1) { const id = +((bc.match(/\btag-(\d+)\b/) || [])[1] || 0); if (id && !tagInfo.has(norm(base))) tagInfo.set(norm(base), { href: base, id, name: a.name || '' }); }
    }
  }
  return { posts, pages, catInfo, tagInfo, archives, mdPad: mdVotes.pad >= mdVotes.nopad };
}

// ---------------------------------------------------------------- 記事のリスト（ul.p-postList）
function listAt(h, start) {
  const open = h.indexOf('>', start) + 1, e = h.indexOf('</ul>', open);
  const inner = h.slice(open, e);
  const items = [...inner.matchAll(/<li class="p-postList__item">[\s\S]*?<\/li>/g)];
  if (!items.length) return { start, open, e, cls: (h.slice(start).match(/^<ul class="([^"]*)"/) || [])[1], items: [], lead: inner, sep: '\n', trail: '' };
  const last = items[items.length - 1];
  return {
    start, open, e, cls: (h.slice(start).match(/^<ul class="([^"]*)"/) || [])[1],
    lead: inner.slice(0, items[0].index), trail: inner.slice(last.index + last[0].length),
    sep: items.length > 1 ? inner.slice(items[0].index + items[0][0].length, items[1].index) : (inner.slice(items[0].index + items[0][0].length).match(/^\s*/) || [''])[0] || '\n',
    items: items.map(m => m[0]),
  };
}
function mainList(h) {
  const from = Math.max(0, h.indexOf('id="main_content"'));
  const re = /<ul class="(p-postList[^"]*)"/g; re.lastIndex = from; let m;
  while ((m = re.exec(h))) if (!/p-relatedPosts|-w-/.test(m[1])) return listAt(h, m.index);
  return null;
}
const hrefOf = card => (card.match(/<a href="([^"]+)"/) || [])[1] || '';
function joinList(h, L, items) { return h.slice(0, L.open) + L.lead + items.join(L.sep) + (items.length ? L.trail : '') + h.slice(L.e); }

// 型のカードを、新しい記事のカードにする
function makeCard(tpl, p, label) {
  let c = tpl.replace(/(<a href=")[^"]*(")/, `$1${p.href}$2`);
  c = c.replace(/(<(h2|h3|div) class="p-postList__title">)[\s\S]*?(<\/\2>)/, `$1${p.titleHtml}$3`);
  c = c.replace(/(<div class="p-postList__excerpt">\s*)[^<]*?(\s*<\/div>)/, `$1${esc(p.excerpt)}$2`);
  c = c.replace(/(<time class="c-postTimes__posted[^"]*" datetime=")[^"]*("[^>]*>)[^<]*(<\/time>)/, `$1${ymd(p.date)}$2${jaDate(p.date)}$3`);
  c = c.replace(/(<time class="c-postTimes__modified[^"]*" datetime=")[^"]*("[^>]*>)[^<]*(<\/time>)/, `$1${ymd(p.modDate)}$2${jaDate(p.modDate)}$3`);
  c = c.replace(/(<span class="c-postTimes__posted[^"]*">)[^<]*(<\/span>)/, `$1${jaDate(p.date)}$2`);
  if (label) c = c.replace(/(data-cat-id=")\d+(">)[^<]*(<\/span>)/, `$1${label.id}$2${label.name}$3`);
  if (p.img) {
    c = c.replace(/<img\b[^>]*>/, img => {
      let x = img.replace(/\bwidth="\d+"/, `width="${p.iw}"`).replace(/\bheight="\d+"/, `height="${p.ih}"`).replace(/\balt="[^"]*"/, `alt="${esc(p.alt)}"`);
      x = x.replace(/\bdata-src="[^"]*"/, `data-src="${p.img}"`).replace(/\bdata-srcset="[^"]*"/, `data-srcset="${p.img} ${p.iw}w"`).replace(/\bdata-aspectratio="[^"]*"/, `data-aspectratio="${p.iw}/${p.ih}"`);
      x = x.replace(/\bsrc="(?!data:)[^"]*"/, `src="${p.img}"`).replace(/(\s)srcset="[^"]*"/, `$1srcset="${p.img} ${p.iw}w"`);
      return x;
    });
    c = c.replace(/(<noscript><img src=")[^"]*(")/, `$1${p.img}$2`);
  }
  return c;
}
const dateOfCard = (card, idx) => { const p = idx.get(norm(hrefOf(card))); if (p) return p.pub; const m = card.match(/datetime="([^"]+)"/); return m ? m[1] : ''; };
const t = s => s ? new Date(s.length <= 10 ? s + 'T23:59:59+09:00' : s).getTime() : 0;
// 新しい順の並びに入れる（同じ記事は先に外す）。返り値：新しい並び
function insertSorted(items, card, p, idx) {
  const me = norm(p.href); const rest = items.filter(c => norm(hrefOf(c)) !== me);
  let i = rest.findIndex(c => t(dateOfCard(c, idx)) < p.date.getTime());
  if (i < 0) i = rest.length;
  return [...rest.slice(0, i), card, ...rest.slice(i)];
}

// ---------------------------------------------------------------- ページ送り（SWELL と同じ形）
function pagination(base, curN, total) {
  base = encodeURI(dec(base)); // 日本語の住所は %E8… の形（WordPress と同じ）
  const url = i => i === 1 ? base : `${base}page/${i}/`;
  let out = '';
  if (curN - 1 > 2) out += `<a href="${url(1)}" class="page-numbers -to-first">1</a><span class="c-pagination__dot">...</span>`;
  for (let i = Math.max(1, curN - 2); i <= Math.min(total, curN + 2); i++) {
    if (i === curN) { out += `<span class="page-numbers current">${i}</span>`; continue; }
    let cls = 'page-numbers'; if (i === curN - 1) cls += ' -to-prev'; else if (i === curN + 1) cls += ' -to-next';
    out += `<a href="${url(i)}" class="${cls}" data-apart="${Math.abs(i - curN)}">${i}</a>`;
  }
  if (total - curN > 2) out += `<span class="c-pagination__dot">...</span><a href="${url(total)}" class="page-numbers -to-last">${total}</a>`;
  return out;
}
function setPaging(h, base, n, total) {
  const pg = pagination(base, n, total);
  if (/<div class="c-pagination">/.test(h)) h = h.replace(/<div class="c-pagination">[\s\S]*?<\/div>/, total > 1 ? `<div class="c-pagination">\n${pg}</div>` : '');
  else if (total > 1) { const L = mainList(h); if (L) { const e = L.e + 5; h = h.slice(0, e) + `<div class="c-pagination">\n${pg}</div>` + h.slice(e); } }
  h = h.replace(/(\d+)ページ目 \(\d+ページ中\)/g, (m, x) => `${x}ページ目 (${total}ページ中)`).replace(/Page (\d+) of \d+/g, (m, x) => `Page ${x} of ${total}`);
  if (/<link rel="canonical"/.test(h)) {
    h = h.replace(/\s*<link rel="(prev|next)" href="[^"]*" ?\/?>/g, '');
    const b = encodeURI(dec(base)).replace(/%[0-9A-F]{2}/g, x => x.toLowerCase()); // 前後のページへのリンクは %e8… の形（今のサイトと同じ）
    const u = i => i === 1 ? b : `${b}page/${i}/`;
    let add = ''; if (n > 1) add += `\n\t<link rel="prev" href="${u(n - 1)}" />`; if (n < total) add += `\n\t<link rel="next" href="${u(n + 1)}" />`;
    h = h.replace(/(<link rel="canonical"[^>]*>)/, `$1${add}`);
  }
  return h;
}
// 1 ページしかなかった一覧に 2 ページ目を作るときの題（このサイトのほかの一覧の 2 ページ目から、書き方をまねる）
function pagedTitle(title, n, total, sample) {
  const re = /( [-|–] )?\d+ページ目 \(\d+ページ中\)( [-|–] )?/;
  const seg = s => s.replace(/\d+ページ目/, `${n}ページ目`).replace(/\d+ページ中/, `${total}ページ中`);
  if (sample && sample.t1 && sample.t2) {
    const m = sample.t2.match(re);
    if (m) {
      const tail = sample.t1.slice(m.index);
      if (tail && title.endsWith(tail)) return title.slice(0, title.length - tail.length) + seg(m[0]) + tail;
      return title + seg(m[0]).replace(/( [-|–] )$/, '');
    }
  }
  return `${title} - ${n}ページ目 (${total}ページ中)`;
}
function makePaged(h1, base, n, total, sample) {
  let h = h1;
  const pageUrl = `${HOST}${base}page/${n}/`, baseUrl = HOST + base;
  h = h.replace(/<title>([^<]*)<\/title>/, (m, x) => `<title>${pagedTitle(x, n, total, sample)}</title>`);
  h = h.replace(/(<meta property="og:title" content=")([^"]*)(")/, (m, a, x, b) => a + pagedTitle(x, n, total, sample) + b);
  h = h.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${pageUrl}$2`);
  h = ldEach(h, o => {
    deepStr(o, s => s === baseUrl + '#breadcrumb' ? pageUrl + '#breadcrumb' : s === baseUrl + '#primaryimage' ? pageUrl + '#primaryimage' : s);
    for (const node of graphOf(o)) if (types(node).some(x => /CollectionPage|ProfilePage/.test(x)) && (node['@id'] === baseUrl || node.url === baseUrl)) {
      node['@id'] = String(node['@id'] || baseUrl).replace(baseUrl, pageUrl); node.url = pageUrl; if (node.name) node.name = pagedTitle(node.name, n, total, sample);
      for (const a of [].concat(node.potentialAction || [])) if (Array.isArray(a.target)) a.target = a.target.map(x => x === baseUrl ? pageUrl : x);
    }
  });
  h = h.replace(/(id="body_wrap" class=")((?:archive|blog)\b)/, `$1$2 paged`).replace(/(id="body_wrap" class="[^"]*?)(\s-body-)/, `$1 paged-${n}$2`);
  return h;
}

// ---------------------------------------------------------------- 一覧（カテゴリ・投稿者・タグ・投稿ページ）
function updateArchive(a, card, p, should, idx, perDefault, samples) {
  const nums = Object.keys(a.pages).map(Number).sort((x, y) => x - y);
  const hs = nums.map(n => cur(a.pages[n]));
  const Ls = hs.map(mainList);
  if (Ls.some(L => !L)) return should ? 'skip（一覧が読めない）' : null;
  const all0 = Ls.flatMap(L => L.items);
  const me = norm(p.href);
  const had = all0.some(c => norm(hrefOf(c)) === me);
  if (!should && !had) return null;
  const per = nums.length > 1 ? Ls[0].items.length : Math.max(perDefault || 10, Ls[0].items.length);
  const all = should ? insertSorted(all0, card, p, idx) : all0.filter(c => norm(hrefOf(c)) !== me);
  const total = Math.max(1, Math.ceil(all.length / per));
  const out = [];
  for (let n = 1; n <= Math.max(total, nums.length); n++) {
    const f = a.pages[n] || path.join(SITE, dec(a.base), 'page', String(n), 'index.html');
    if (n > total) { out.push(`${a.base}page/${n}/ を消す`); OUT.set(f, null); continue; }
    let h;
    if (a.pages[n]) h = hs[nums.indexOf(n)];
    else if (nums.length > 1) { // いちばん後ろのページをまねる
      const k = nums[nums.length - 1]; h = hs[nums.indexOf(k)];
      for (const [x, y] of [[`${a.base}page/${k}/`, `${a.base}page/${n}/`], [`${HOST}${a.base}page/${k}/`.replace(/\//g, '\\/'), `${HOST}${a.base}page/${n}/`.replace(/\//g, '\\/')]]) h = splitAll(h, x, y);
      h = h.replace(new RegExp(`${k}ページ目`, 'g'), `${n}ページ目`).replace(new RegExp(`Page ${k} of`, 'g'), `Page ${n} of`).replace(new RegExp(`\\bpaged-${k}\\b`, 'g'), `paged-${n}`);
      out.push(`${a.base}page/${n}/ を作る`); CREATED.push(f);
    } else { h = makePaged(hs[0], a.base, n, total, samples[a.kind] || samples.any); out.push(`${a.base}page/${n}/ を作る`); CREATED.push(f); }
    const L = mainList(h);
    h = joinList(h, L, all.slice((n - 1) * per, n * per));
    h = setPaging(h, a.base, n, total);
    put(f, h);
  }
  return `${all.length} 件・${total} ページ` + (out.length ? '（' + out.join('・') + '）' : '');
}

// ---------------------------------------------------------------- 中身から「新しい順のリスト」かを見分ける
function makeInfer(posts, me) {
  const sorted = posts.filter(x => norm(x.href) !== me).sort((a, b) => t(b.pub) - t(a.pub));
  const cache = new Map();
  return hrefs => {
    const key = hrefs.join('|'); if (cache.has(key)) return cache.get(key);
    let res = null;
    const ps = hrefs.map(h => sorted.find(x => norm(x.href) === norm(h)));
    if (hrefs.length >= 3 && ps.every(Boolean)) {
      const cands = [{ kind: 'all', test: () => true }];
      const catsOf = x => new Set(x.cats.flatMap(c => catChain(c.href)));
      for (const c of catsOf(ps[0])) if (ps.every(x => catsOf(x).has(c))) cands.push({ kind: 'cat', key: c, test: x => catsOf(x).has(c) });
      for (const tg of ps[0].tags) if (ps.every(x => x.tags.some(y => norm(y.href) === norm(tg.href)))) cands.push({ kind: 'tag', key: norm(tg.href), test: x => x.tags.some(y => norm(y.href) === norm(tg.href)) });
      if (ps.every(x => x.authorName === ps[0].authorName)) cands.push({ kind: 'author', key: ps[0].authorName, test: x => x.authorName === ps[0].authorName });
      const want = new Set(hrefs.map(norm));
      res = cands.filter(c => { const top = sorted.filter(c.test).slice(0, hrefs.length); return top.length === want.size && top.every(x => want.has(norm(x.href))); });
      if (!res.length) res = null;
    }
    cache.set(key, res); return res;
  };
}

// ---------------------------------------------------------------- 新しい記事のページ
function buildPage(T, tplHtml, p, site) {
  let h = tplHtml;
  const oldUrl = HOST + T.href, newUrl = HOST + p.href;
  const oldTitleDec = decode(T.titleHtml), newTitleDec = decode(p.titleHtml);
  const headEnd = h.indexOf('</head>');
  let head = h.slice(0, headEnd), body = h.slice(headEnd);
  const enc = s => encodeURIComponent(s);
  const phpEnc = s => encodeURIComponent(s).replace(/%20/g, '+').replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());

  // --- 頭（題・説明・og・canonical）
  const setMeta = (s, n, v) => s.replace(new RegExp(`(<meta (?:property|name)="${reEsc(n)}" content=")[^"]*(")`, 'g'), `$1${v}$2`);
  // <title>：型の題の部分だけを入れかえる。型が別の SEO 用の題なら「新しい題＋ | サイト名」
  const oldFull = (head.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  head = head.replace(/<title>([^<]*)<\/title>/, (m, x) => `<title>${p.seoTitle ? esc(p.seoTitle) : x.includes(T.titleHtml) ? x.split(T.titleHtml).join(p.titleHtml) : p.titleHtml + ((x.match(/( [|\-–] [^|\-–]+)$/) || [, ''])[1])}</title>`);
  const fullTitle = (head.match(/<title>([^<]*)<\/title>/) || [])[1];
  for (const n of ['og:title', 'twitter:title']) head = setMeta(head, n, fullTitle);
  for (const n of ['description', 'og:description', 'twitter:description']) head = setMeta(head, n, esc(p.description));
  head = head.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${newUrl}$2`);
  head = setMeta(head, 'og:url', newUrl);
  head = setMeta(head, 'article:published_time', likeTpl(p.date, T.pub));
  head = setMeta(head, 'article:modified_time', likeTpl(p.modDate, T.mod || T.pub));
  head = setMeta(head, 'og:updated_time', likeTpl(p.modDate, T.mod || T.pub));
  head = setMeta(head, 'article:section', esc(p.cats[0].name));
  head = head.replace(/\s*<meta property="article:tag" content="[^"]*" \/>/g, '');
  if (/<meta property="article:section"/.test(head) && p.tags.length) head = head.replace(/(<meta property="article:section"[^>]*>)/, `$1` + p.tags.map(x => `\n<meta property="article:tag" content="${esc(x.name)}" />`).join(''));
  if (p.img) {
    for (const n of ['og:image', 'og:image:secure_url', 'twitter:image']) head = setMeta(head, n, HOST + p.img);
    head = setMeta(head, 'og:image:width', p.iw); head = setMeta(head, 'og:image:height', p.ih);
    head = setMeta(head, 'og:image:alt', esc(p.alt)); if (p.imgType) head = setMeta(head, 'og:image:type', p.imgType);
  }
  // 書いた人・読む時間（twitter:data1・data2）
  head = head.replace(/(<meta name="twitter:label1" content="[^"]*" \/>\s*<meta name="twitter:data1" content=")[^"]*(")/, `$1${esc(p.authorName)}$2`);
  head = head.replace(/(<meta name="twitter:label2" content="(?:読む時間|推定読み取り時間|Est\. reading time)" \/>\s*<meta name="twitter:data2" content=")\d+(分|[^"]*)(")/, (m, a, u, b) => a + Math.max(1, Math.ceil(text(p.body).length / 600)) + u + b);
  head = splitAll(head, `?p=${T.id}'`, `?p=${p.id}'`).split(`?p=${T.id}"`).join(`?p=${p.id}"`);
  // 構造化データ
  const newAuthorNodes = p.authorFrom ? ldGraph(p.authorFrom) : null;
  const doLd = s => ldEach(s, o => {
    const pairs = [[oldUrl, newUrl], [decode(oldFull), decode(fullTitle)], [oldTitleDec, newTitleDec], [decode(T.desc), p.description]];
    if (T.img && p.img) pairs.push([HOST + T.img, HOST + p.img]);
    deepStr(o, s => { for (const [a, b] of pairs) if (a && s.includes(a)) s = s.split(a).join(b); return s; });
    for (const n of graphOf(o)) {
      if (n.datePublished) n.datePublished = likeTpl(p.date, n.datePublished);
      if (n.dateModified) n.dateModified = likeTpl(p.modDate, n.dateModified);
      if (n.uploadDate) n.uploadDate = likeTpl(p.date, n.uploadDate);
      if (isArticle(n)) {
        if ('articleSection' in n) n.articleSection = Array.isArray(n.articleSection) ? p.cats.map(c => decode(c.name)) : decode(p.cats[0].name);
        if ('keywords' in n) { if (p.tags.length) n.keywords = Array.isArray(n.keywords) ? p.tags.map(x => decode(x.name)) : p.tags.map(x => decode(x.name)).join(', '); else delete n.keywords; }
        if ('wordCount' in n) n.wordCount = text(p.body).length;
        if ('headline' in n) n.headline = newTitleDec;
        if (p.authorChanged && n.author && newAuthorNodes) { const na = newAuthorNodes.find(isArticle); if (na && na.author) n.author = JSON.parse(JSON.stringify(na.author)); }
      }
      if (p.authorChanged && newAuthorNodes && types(n).includes('Person')) { const np = newAuthorNodes.find(x => types(x).includes('Person') && x['@id'] && x['@id'].includes('/schema/person/')) || newAuthorNodes.find(x => types(x).includes('Person')); if (np && n['@id'] && n['@id'].includes('/schema/person/')) Object.assign(n, JSON.parse(JSON.stringify(np))); else if (n.name === T.authorName) n.name = p.authorName; }
      if (types(n).includes('ImageObject') && p.img && (n.url === HOST + p.img || n.contentUrl === HOST + p.img)) { n.width = p.iw; n.height = p.ih; if ('caption' in n) n.caption = p.alt; }
      if (types(n).includes('BreadcrumbList') && Array.isArray(n.itemListElement) && n.itemListElement.length >= 2) {
        const L = n.itemListElement, first = L[0], mid = L.length > 2 ? L[1] : null, last = L[L.length - 1];
        const crumbs = [first];
        if (mid) for (const c of p.chain) { const x = JSON.parse(JSON.stringify(mid)); x.name = decode(c.name); if (typeof x.item === 'string') x.item = HOST + c.href; else if (x.item) { x.item['@id'] = HOST + c.href; if ('name' in x.item) x.item.name = decode(c.name); } crumbs.push(x); }
        const l = JSON.parse(JSON.stringify(last)); l.name = newTitleDec; if (l.item && typeof l.item === 'object' && 'name' in l.item) l.item.name = newTitleDec; crumbs.push(l);
        crumbs.forEach((x, i) => { x.position = i + 1; }); n.itemListElement = crumbs;
      }
    }
  });
  head = doLd(head);

  // --- 体（パンくず・題・日付・カテゴリ・タグ・アイキャッチ・本文・前後の記事・投稿者）
  // 記事のリスト（新着の部品など）は型の記事のカードが入っているので、入れかえの前によけておく
  const masks = []; body = body.replace(/<ul class="p-postList[\s\S]*?<\/ul>/g, m => { masks.push(m); return `\u0000M${masks.length - 1}\u0000`; });
  body = doLd(body);
  body = splitAll(body, `"${T.href}"`, `"${p.href}"`);
  body = splitAll(body, oldUrl, newUrl).split(enc(oldUrl)).join(enc(newUrl));
  body = splitAll(body, phpEnc(oldTitleDec), phpEnc(newTitleDec)).split(enc(oldTitleDec)).join(enc(newTitleDec));
  body = body.replace(new RegExp(`\\bpostid-${T.id}\\b`, 'g'), `postid-${p.id}`).replace(new RegExp(`\\bid_${T.id}\\b`, 'g'), `id_${p.id}`).split(`?p=${T.id}"`).join(`?p=${p.id}"`);
  body = body.replace(new RegExp(`(data-post-?id=")${T.id}"`, 'g'), `$1${p.id}"`);
  // パンくず
  body = body.replace(/(<ol class="p-breadcrumb__list[^"]*">)([\s\S]*?)(<\/ol>)/, (m, a, inner, b) => {
    const lis = [...inner.matchAll(/<li class="p-breadcrumb__item">[\s\S]*?<\/li>/g)].map(x => x[0]);
    if (lis.length < 2) return m;
    const catLi = lis.length > 2 ? lis[1] : null, last = lis[lis.length - 1];
    const crumbs = [lis[0]];
    if (catLi) for (const c of p.chain) crumbs.push(catLi.replace(/href="[^"]*"/, `href="${c.href}"`).replace(/<span>[^<]*<\/span>/, `<span>${c.name}</span>`));
    crumbs.push(last.replace(/(<span class="p-breadcrumb__text">)[^<]*(<\/span>)/, `$1${p.titleHtml}$2`));
    return a + crumbs.join('') + b;
  });
  body = body.replace(/(<h1 class="c-postTitle__ttl">)[\s\S]*?(<\/h1>)/, `$1${p.titleHtml}$2`);
  const P = jstParts(p.date);
  body = body.replace(/(<time class="c-postTitle__date u-thin" datetime=")[^"]*("[\s\S]*?<span class="__y">)[^<]*(<\/span>\s*<span class="__md">)[^<]*(<\/span>)/, `$1${ymd(p.date)}$2${P.y}$3${site.mdPad ? pad(P.m) + '/' + pad(P.d) : P.m + '/' + P.d}$4`);
  body = body.replace(/(<time class="c-postTimes__posted icon-posted" datetime=")[^"]*(" aria-label="[^"]*">)[^<]*(<\/time>)/g, `$1${ymd(p.date)}$2${jaDate(p.date)}$3`);
  // 更新日：公開日と同じ日なら出さない（SWELL と同じ）
  body = body.replace(/<time class="c-postTimes__modified icon-modified" datetime="[^"]*"( aria-label="[^"]*">)[^<]*<\/time>/, (m, a) => ymd(p.modDate) === ymd(p.date) ? '' : `<time class="c-postTimes__modified icon-modified" datetime="${ymd(p.modDate)}"${a}${jaDate(p.modDate)}</time>`);
  // カテゴリ・タグ（記事の上と下）
  const termsHtml = (inner, list, kind) => {
    const one = (inner.match(new RegExp(`\\s*<a class="c-${kind}List__link[\\s\\S]*?<\\/a>`)) || [])[0];
    if (!one) return inner;
    const tail = inner.slice(inner.lastIndexOf('</a>') + 4);
    return list.map(x => one.replace(/href="[^"]*"/, `href="${x.href}"`).replace(/data-(cat|tag)-id="\d+"/, `data-$1-id="${x.id}"`).replace(/(">\s*)[^<]*?(\s*<\/a>)/, `$1${x.name}$2`)).join('') + tail;
  };
  body = body.replace(/(<div class="p-articleMetas__termList c-categoryList">)([\s\S]*?<\/a>[\s\S]*?)(<\/div>)/g, (m, a, inner, b) => a + termsHtml(inner, p.cats, 'category') + b);
  body = body.replace(/(\s*<div class="p-articleMetas__termList c-tagList">)([\s\S]*?<\/a>[\s\S]*?)(<\/div>)/g, (m, a, inner, b) => p.tags.length ? a + termsHtml(inner, p.tags, 'tag') + b : '');
  if (p.tags.length && !/c-tagList">/.test(body)) site.warn.push('型の記事にタグの欄が無いので、記事のページにはタグを出していません（タグの一覧には入れました）');
  // アイキャッチ
  body = body.replace(/<figure class="p-articleThumb">[\s\S]*?<\/figure>/, fig => {
    if (!p.img) return '';
    return fig.replace(/<img\b[^>]*>/, img => img.replace(/\bwidth="\d+"/, `width="${p.iw}"`).replace(/\bheight="\d+"/, `height="${p.ih}"`).replace(/\bsrc="[^"]*"/, `src="${p.img}"`).replace(/\balt="[^"]*"/, `alt="${esc(p.alt)}"`).replace(/\bsrcset="[^"]*"/, `srcset="${p.img} ${p.iw}w"`).replace(/\bsizes="[^"]*"/, `sizes="(min-width: 960px) 960px, 100vw"`)).replace(/<figcaption[\s\S]*?<\/figcaption>/, '');
  });
  // 前後の記事
  body = body.replace(/<ul class="p-pnLinks[^"]*">[\s\S]*?<\/ul>/, m => pnBlock(m, p.prev, p.next));
  // 投稿者（型と人がちがうとき）
  if (p.authorChanged && p.authorFrom) {
    const box = s => (s.match(/<section class="l-articleBottom__section -author">[\s\S]*?<\/section>/) || [])[0];
    const nb = box(p.authorFrom); if (nb && box(body)) body = body.replace(box(body), () => nb);
  }
  body = body.replace(/\u0000M(\d+)\u0000/g, (m, i) => masks[+i]);
  // 関連記事：自分自身は出さない
  body = body.replace(/(<ul class="p-postList p-relatedPosts[^"]*">)([\s\S]*?)(<\/ul>)/, (m, a, inner, b) => a + inner.replace(/<li class="p-postList__item">[\s\S]*?<\/li>\s*/g, li => norm(hrefOf(li)) === norm(p.href) ? '' : li) + b);
  // 本文（最後に入れる。目次は型にあって見出しが 2 つ以上あれば、最初の h2 の前に）
  const s = body.indexOf('<div class="post_content">');
  if (s < 0) throw new Error('型の記事に本文（post_content）が見つかりません: ' + T.href);
  const re = /<div\b|<\/div>/g; re.lastIndex = s; let d = 0, x, e = -1;
  while ((x = re.exec(body))) { if (x[0] === '</div>') { if (--d === 0) { e = x.index; break; } } else d++; }
  const oldInner = body.slice(s + '<div class="post_content">'.length, e);
  const toc = (oldInner.match(/<div class="p-toc[^"]*"><span class="p-toc__ttl">[^<]*<\/span><\/div>/) || [])[0];
  let nb = p.body;
  if (toc && (nb.match(/<h2[\s>]/g) || []).length >= 2 && !nb.includes('class="p-toc')) nb = nb.replace(/<h2[\s>]/, m => toc + m);
  const endMark = (oldInner.match(/\s*<!--\[googlesitekit-end-of-content\]-->\s*$/) || [''])[0];
  body = body.slice(0, s) + '<div class="post_content">\n' + nb + '\n' + (endMark || '\n') + body.slice(e);
  return head + body;
}
function pnBlock(old, prev, next) {
  const cls = (old.match(/<ul class="(p-pnLinks[^"]*)"/) || [, 'p-pnLinks -style-normal'])[1];
  const item = (x, k) => `<li class="p-pnLinks__item -${k}">\n\t\t\t\t<a href="${x.href}" rel="${k}" class="p-pnLinks__link">\n\t\t\t\t<span class="p-pnLinks__title">${x.titleHtml}</span>\n\t</a>\n\t\t\t</li>`;
  let s = `<ul class="${cls}">`;
  if (prev) s += '\n\t\t\t' + item(prev, 'prev');
  if (next) s += '\n\t\t\t\t' + item(next, 'next') + '\n\t</ul>'; else s += '\n\t\t</ul>';
  return s;
}

// ---------------------------------------------------------------- ページの JS が読む記事一覧の写し
function feedEntry(tpl, p, ctx) {
  const media = { id: p.mediaId, date: isoJst(p.date), slug: path.posix.basename(p.img || '').replace(/\.[a-z0-9]+$/i, ''), type: 'attachment', link: p.img, title: { rendered: esc(p.alt) }, author: ctx.authorWpId, caption: { rendered: '' }, alt_text: p.alt, media_type: 'image', mime_type: p.imgType || 'image/jpeg', media_details: { width: p.iw, height: p.ih, file: (p.img || '').replace(/^\/wp-content\/uploads\//, ''), sizes: { full: { file: path.posix.basename(p.img || ''), width: p.iw, height: p.ih, mime_type: p.imgType || 'image/jpeg', source_url: p.img } } }, source_url: p.img };
  const absLink = /^https?:/.test(String(tpl.link || '')); const L = u => absLink ? HOST + u : u;
  media.link = L(media.link || ''); media.source_url = L(media.source_url || ''); media.media_details.sizes.full.source_url = media.source_url;
  const term = (x, tax) => { const known = ctx.terms.get(tax + ':' + x.id); if (known) return JSON.parse(JSON.stringify(known)); return { id: x.id, link: L(x.href), name: decode(x.name), slug: dec(x.href).split('/').filter(Boolean).pop(), taxonomy: tax }; };
  const full = {
    id: p.id, date: isoJst(p.date), date_gmt: isoUtc(p.date), guid: { rendered: `${HOST}/?p=${p.id}` }, modified: isoJst(p.modDate), modified_gmt: isoUtc(p.modDate),
    slug: p.slug, status: 'publish', type: 'post', link: L(p.href), title: { rendered: p.titleHtml }, content: { rendered: p.body, protected: false },
    excerpt: { rendered: `<p>${esc(p.excerpt)}</p>\n`, protected: false }, author: ctx.authorWpId, featured_media: p.img ? p.mediaId : 0, comment_status: 'closed', ping_status: 'closed',
    sticky: false, template: '', format: 'standard', categories: p.cats.map(c => c.id), tags: p.tags.map(x => x.id),
    class_list: ['post-' + p.id, 'post', 'type-post', 'status-publish', 'format-standard', ...(p.img ? ['has-post-thumbnail'] : []), 'hentry', ...p.cats.map(c => 'category-' + dec(c.href).split('/').filter(Boolean).pop()), ...p.tags.map(x => 'tag-' + dec(x.href).split('/').filter(Boolean).pop())],
    yoast_head_json: p.img ? { og_image: [{ width: p.iw, height: p.ih, url: L(p.img), type: p.imgType }] } : {},
    fm: p.img ? { id: p.mediaId, source_url: L(p.img), alt_text: p.alt, media_details: { width: p.iw, height: p.ih, sizes: { full: { source_url: L(p.img), width: p.iw, height: p.ih } } } } : null,
    _embedded: { author: ctx.authorEmbed ? [ctx.authorEmbed] : undefined, 'wp:featuredmedia': p.img ? [media] : undefined, 'wp:term': [p.cats.map(c => term(c, 'category')), p.tags.map(x => term(x, 'post_tag'))] },
  };
  const out = {};
  for (const k of Object.keys(tpl)) {
    if (k === '_embedded') { out[k] = {}; for (const kk of Object.keys(tpl[k] || {})) if (full._embedded[kk] !== undefined) out[k][kk] = full._embedded[kk]; else out[k][kk] = tpl[k][kk]; }
    else if (k === 'fm' && tpl.fm) out[k] = full.fm && Object.fromEntries(Object.keys(tpl.fm).map(kk => [kk, full.fm[kk]]));
    else if (k === 'yoast_head_json' && tpl[k] && typeof tpl[k] === 'object') out[k] = Object.keys(tpl[k]).length === 1 && tpl[k].og_image ? full.yoast_head_json : { ...tpl[k], ...full.yoast_head_json };
    else if (k in full) out[k] = full[k];
    else out[k] = JSON.parse(JSON.stringify(tpl[k]));
  }
  if (out._embedded && out._embedded['wp:featuredmedia'] && tpl._embedded && tpl._embedded['wp:featuredmedia'] && tpl._embedded['wp:featuredmedia'][0]) {
    const keys = Object.keys(tpl._embedded['wp:featuredmedia'][0]); out._embedded['wp:featuredmedia'] = out._embedded['wp:featuredmedia'].map(m => Object.fromEntries(keys.filter(k => k in m).map(k => [k, m[k]])));
  }
  return out;
}
function updateFeeds(p, site) {
  const feeds = []; // { file, q（条件）, limit }
  const rc = path.join(REPO, 'nginx', 'redirects.conf');
  const conf = fs.existsSync(rc) ? fs.readFileSync(rc, 'utf8') : '';
  const mm = conf.match(/map \$args \$wp_posts_feed \{([\s\S]*?)\n\}/);
  if (mm) for (const m of mm[1].matchAll(/^\s*"([^"]+)" "(\d+)";/gm)) { const q = new URLSearchParams(m[1].replace(/\\"/g, '"')); feeds.push({ file: path.join(SITE, 'data', 'wp-posts', m[2] + '.json'), q, limit: Math.min(100, +(q.get('per_page') || 10)) }); }
  const wpApi = path.join(SITE, 'data', 'wp-api', 'posts.json');
  if (fs.existsSync(wpApi)) feeds.push({ file: wpApi, q: new URLSearchParams(''), limit: Infinity });
  if (!feeds.length) return [];
  const loaded = feeds.filter(f => fs.existsSync(f.file)).map(f => ({ ...f, list: JSON.parse(cur(f.file)) }));
  // 投稿者の番号・term の写し・使われている番号（新しい番号を決めるため）
  const terms = new Map(); let authorWpId = 0, authorEmbed = null; const ids = [];
  for (const f of loaded) for (const e of f.list) {
    ids.push(e.id || 0, e.featured_media || 0);
    for (const grp of (e._embedded && e._embedded['wp:term']) || []) for (const x of grp || []) if (x && x.id) terms.set(x.taxonomy + ':' + x.id, x);
    const post = site.idx.get(norm(rel(e.link || '')));
    if (post && post.authorName === p.authorName && e.author) { authorWpId = e.author; if (e._embedded && e._embedded.author) authorEmbed = e._embedded.author[0]; }
  }
  const out = [];
  for (const f of loaded) {
    if (!f.list.length) continue;
    const me = f.list.find(e => e.slug === p.slug || norm(rel(e.link || '')) === norm(p.href));
    if (me && me.featured_media) p.mediaId = me.featured_media;
    const tplE = f.list.find(e => e !== me) || f.list[0];
    let list = f.list.filter(e => e !== me);
    const cats = (f.q.get('categories') || '').split(',').filter(Boolean).map(Number), tags = (f.q.get('tags') || '').split(',').filter(Boolean).map(Number);
    const ok = (!cats.length || p.cats.some(c => cats.includes(c.id))) && (!tags.length || p.tags.some(x => tags.includes(x.id)));
    if (ok) {
      const e = feedEntry(tplE, p, { terms, authorWpId: authorWpId || tplE.author || 1, authorEmbed });
      const asc = f.q.get('order') === 'asc';
      const key = x => String(x.date || '');
      let i = list.findIndex(x => asc ? key(x) > e.date : key(x) < e.date); if (i < 0) i = list.length;
      list.splice(i, 0, e);
      if (f.list.length >= f.limit || list.length > f.limit) list = list.slice(0, Math.max(f.limit === Infinity ? list.length : f.limit, 0));
    }
    if (JSON.stringify(list) === JSON.stringify(f.list)) continue;
    const orig = cur(f.file); let s = /\n/.test(orig.slice(0, 200)) ? JSON.stringify(list, null, 1) : JSON.stringify(list);
    if (orig.includes('\\/')) s = s.replace(/\//g, '\\/');
    put(f.file, s); if (OUT.has(f.file)) out.push(path.relative(REPO, f.file));
  }
  return out;
}

// ---------------------------------------------------------------- 点検（--check）：ページ送りの形が今のサイトと同じか
function check() {
  let ok = 0, ng = 0;
  for (const f of walk(SITE)) {
    const h = fs.readFileSync(f, 'utf8'); const pg = h.match(/<div class="c-pagination">\s*([\s\S]*?)<\/div>/); if (!pg) continue;
    const r = relOf(f); const m = r.match(/^(.*\/)page\/(\d+)\/$/); const base = m ? m[1] : r, n = m ? +m[2] : 1;
    let total = 1; while (fs.existsSync(fileOf(`${base}page/${total + 1}/`))) total++;
    if (pagination(base, n, total) === pg[1].trim()) ok++; else { ng++; if (ng < 4) console.log('NG', r, '\n  今:', pg[1].trim().slice(0, 300), '\n  作:', pagination(base, n, total).slice(0, 300)); }
  }
  console.log('ページ送り 同じ', ok, 'ちがう', ng); process.exit(ng ? 1 : 0);
}

// ---------------------------------------------------------------- 本体
(async () => {
  if (ARGS.includes('--check')) return check();
  const file = ARGS.find(a => !a.startsWith('--'));
  if (!file) { console.log('使い方: node tools/add-post.cjs <記事の .md か .json> [--dry]（くわしくは tools/ADD-POST.md）'); process.exit(1); }
  const p = readInput(path.resolve(file));
  p.href = `/${p.slug}/`;
  const me = norm(p.href);
  console.log(`記事 ${p.href}「${p.title}」を読みこみ中…（${HOST}）`);
  const site = scanSite(p.slug); site.warn = [];
  const idx = new Map(site.posts.map(x => [norm(x.href), x])); site.idx = idx;
  const existing = idx.get(me);
  const pageFile = fileOf(p.href);
  if (!existing && fs.existsSync(pageFile)) throw new Error(`site${p.href} は記事ではないページとしてすでにあります。ほかの slug にしてください`);
  // カテゴリ・タグ・投稿者
  const findTerm = (map, v, kind) => {
    const want = String(v).trim().replace(/^\/|\/$/g, '');
    const hits = [...map.entries()].filter(([k, x]) => k === `/${kind}/${want}/` || k.endsWith(`/${want}/`) || decode(x.name) === want);
    const exact = hits.find(([k]) => k === `/${kind}/${want}/`) || hits[0];
    if (!exact) return null;
    const [k, x] = exact;
    let name = x.name; if (!name) { const a = site.archives.get(k) || [...site.archives.values()].find(a => norm(a.base) === k); name = a && (a.name || (a.title && a.title.split(/ [|\-–] /)[0])) || want; }
    return { href: x.href, id: x.id, name };
  };
  p.cats = p.categories.map(c => { const x = findTerm(site.catInfo, c, 'category'); if (!x) throw new Error(`カテゴリ「${c}」がサイトにありません。使えるもの: ` + [...site.catInfo.keys()].map(k => k.replace(/^\/category\/|\/$/g, '')).join(', ')); return x; });
  p.tags = p.tags.map(c => { const x = findTerm(site.tagInfo, c, 'tag'); if (!x) site.warn.push(`タグ「${c}」はサイトにまだ無いので付けません（タグを新しく作るのはこの道具ではできません）`); return x; }).filter(Boolean);
  p.chain = catChain(p.cats[0].href).map(h => { const c = site.catInfo.get(h); return c && { href: c.href, name: c.name || h }; }).filter(Boolean);
  const authorBase = p.author ? `/author/${p.author}/` : null;
  let authorPost = null;
  if (authorBase) {
    const a = site.archives.get(authorBase);
    if (!a) throw new Error(`投稿者「${p.author}」がサイトにいません。いる人: ` + [...site.archives.keys()].filter(k => k.startsWith('/author/')).map(k => k.split('/')[2]).join(', '));
    const first = (mainList(fs.readFileSync(a.pages[1], 'utf8')) || { items: [] }).items.map(hrefOf).map(norm).find(h => idx.has(h) && h !== me);
    authorPost = first && idx.get(first);
  }
  // 型：同じカテゴリ・同じ投稿者のいちばん新しい記事
  const others = site.posts.filter(x => norm(x.href) !== me && x.pub).sort((a, b) => t(b.pub) - t(a.pub));
  const inCat = x => x.cats.some(c => norm(c.href) === norm(p.cats[0].href));
  // 型の選び方：住所が半角英数（日本語の住所は書き方が何通りもあり入れかえもれが出る）＞同じカテゴリ＞同じ投稿者＞タグの欄がある
  const ascii = x => /^[\x21-\x7e]+$/.test(x.href), sameAu = x => !authorPost || x.authorName === authorPost.authorName, tagOk = x => !p.tags.length || x.tags.length > 0;
  const T = [x => ascii(x) && inCat(x) && sameAu(x) && tagOk(x), x => ascii(x) && inCat(x) && sameAu(x), x => ascii(x) && inCat(x), x => ascii(x) && sameAu(x), ascii, () => true].map(f => others.find(f)).find(Boolean);
  if (!T) throw new Error('型にする記事がありません');
  p.authorName = authorPost ? authorPost.authorName : T.authorName;
  p.authorChanged = authorPost && authorPost.authorName !== T.authorName;
  if (p.authorChanged) p.authorFrom = fs.readFileSync(authorPost.file, 'utf8');
  if (!authorBase) { const ab = [...site.archives.keys()].find(k => k.startsWith('/author/') && site.archives.get(k).title && site.archives.get(k).title.includes(T.authorName)); if (ab) site.warn.push(`author が無いので、型の記事と同じ人（${T.authorName}）にしました`); }
  // 日付・番号・画像
  p.date = p.date || (existing && existing.pub ? new Date(existing.pub) : new Date(Math.floor(Date.now() / 1000) * 1000));
  p.modDate = existing ? new Date(Math.floor(Date.now() / 1000) * 1000) : p.date;
  if (p.modDate < p.date) p.modDate = p.date;
  const rcText = fs.existsSync(path.join(REPO, 'nginx', 'redirects.conf')) ? fs.readFileSync(path.join(REPO, 'nginx', 'redirects.conf'), 'utf8') : '';
  const maxId = Math.max(0, ...site.posts.map(x => x.id), ...[...rcText.matchAll(/^\s*"(\d+)" "/gm)].map(m => +m[1]));
  p.id = existing && existing.id ? existing.id : maxId + 1;
  p.mediaId = p.id + 100000;
  p.titleHtml = esc(p.title).replace(/&quot;/g, '"');
  p.alt = p.eyecatchAlt || p.title;
  if (p.eyecatch) { const info = await imageInfo(p.eyecatch); p.img = p.eyecatch; p.iw = info.w || 1200; p.ih = info.h || 630; p.imgType = info.type; }
  for (const m of p.body.matchAll(/\b(?:src|href)="(\/wp-content\/uploads\/[^"]+)"/g)) if (/\.(jpe?g|png|webp|gif)$/i.test(m[1]) && !fs.existsSync(path.join(SITE, dec(m[1]))) && !(mediaList && mediaList.has(dec(m[1])))) await imageInfo(m[1]);
  // 前後の記事
  const seq = [...others.map(x => ({ href: x.href, titleHtml: x.titleHtml, time: t(x.pub), x })), { href: p.href, titleHtml: p.titleHtml, time: p.date.getTime(), self: true }].sort((a, b) => a.time - b.time);
  const at = seq.findIndex(x => x.self);
  p.prev = seq[at - 1] || null; p.next = seq[at + 1] || null;

  console.log(`型にした記事: ${T.href}（${decode(T.titleHtml).slice(0, 40)}）・番号 ${p.id}・公開 ${isoJst(p.date)}・カテゴリ ${p.cats.map(c => decode(c.name)).join(', ')}` + (p.tags.length ? '・タグ ' + p.tags.map(x => decode(x.name)).join(', ') : '') + `・書いた人 ${p.authorName}`);
  const report = [];
  // 1. 記事のページ
  put(pageFile, buildPage(T, fs.readFileSync(T.file, 'utf8'), p, site));
  report.push(`記事のページ ${existing ? '上書き' : '新しく作る'}: site${p.href}index.html`);
  const newPost = { ...readPost(cur(pageFile), p.href), file: pageFile };
  idx.set(me, newPost);
  const pc = { href: p.href, titleHtml: p.titleHtml, excerpt: p.excerpt, date: p.date, modDate: p.modDate, img: p.img, iw: p.iw, ih: p.ih, alt: p.alt };

  // 2. 一覧
  const should = new Set([...p.cats.flatMap(c => catChain(c.href)), ...p.tags.map(x => norm(x.href)), ...(authorBase ? [authorBase] : [])]);
  if (!authorBase) for (const [k, a] of site.archives) if (a.kind === 'author' && a.title && a.title.includes(T.authorName)) should.add(k);
  const per = {}; for (const a of site.archives.values()) if (a.pages[2] && a.count) (per[a.kind] = per[a.kind] || []).push(a.count);
  const mode = arr => arr && arr.length ? [...arr].sort((x, y) => arr.filter(v => v === y).length - arr.filter(v => v === x).length)[0] : 0;
  const perAll = mode(Object.values(per).flat());
  const samples = {}; for (const a of site.archives.values()) if (a.title && a.title2) { samples[a.kind] = samples[a.kind] || { t1: a.title, t2: a.title2 }; samples.any = samples.any || { t1: a.title, t2: a.title2 }; }
  for (const a of site.archives.values()) {
    const inIt = a.kind === 'blog' || should.has(norm(a.base));
    const has = Object.values(a.pages).some(f => site.pages.some(x => x.file === f));
    if (!inIt && !has) continue;
    const L1 = mainList(cur(a.pages[1]) || ''); const tplCard = L1 && L1.items.find(c => norm(hrefOf(c)) !== me);
    if (!tplCard && inIt) { site.warn.push(`一覧 ${a.base} にカードの型が無いので入れられませんでした`); continue; }
    const label = a.kind === 'category' ? (p.cats.find(c => catChain(c.href).includes(norm(a.base))) || p.cats[0]) : p.cats[0];
    const r = updateArchive(a, tplCard ? makeCard(tplCard, pc, label) : '', pc, inIt, idx, mode(per[a.kind]) || perAll, samples);
    if (r) report.push(`一覧 ${dec(a.base)}: ${r}`);
  }
  // 3. ほかのリスト（新着の部品・ページの中の新しい順のリスト）
  const infer = makeInfer(site.posts, me);
  const matchPost = c => !c ? false : c.kind === 'all' ? true : c.kind === 'cat' ? p.cats.some(x => catChain(x.href).includes(c.key)) : c.kind === 'tag' ? p.tags.some(x => norm(x.href) === c.key) : c.kind === 'author' ? p.authorName === c.key : false;
  const listStats = {}, ambiguous = new Map();
  for (const f of [pageFile, ...CREATED]) if (!site.pages.some(x => x.file === f)) site.pages.push({ file: f, rel: '', isArchive: CREATED.includes(f) });
  for (const pg of site.pages) {
    let h = cur(pg.file); if (h == null) continue;
    const mainL = pg.isArchive ? mainList(h) : null;
    const re = /<ul class="(p-postList[^"]*)"/g; let m, changed = false; const starts = [];
    while ((m = re.exec(h))) if (!/p-relatedPosts|-w-ranking/.test(m[1]) && !(mainL && m.index === mainL.start)) starts.push(m.index);
    for (const st of starts.reverse()) {
      const L = listAt(h, st); if (!L.items.length) continue;
      const hrefs = L.items.map(hrefOf), had = hrefs.some(x => norm(x) === me);
      const rest = L.items.filter(c => norm(hrefOf(c)) !== me);
      // 当てはまる条件（全部・カテゴリ・タグ・投稿者）が複数あって、新しい記事を入れるかどうかが分かれるときは、さわらない
      // （新着記事の部品 -w-new は「全部の新着」とみなす）
      let fs_ = infer(rest.map(hrefOf)), f = null;
      if (fs_ && (L.cls || '').includes('-w-new') && fs_.some(c => c.kind === 'all')) f = fs_.find(c => c.kind === 'all');
      else if (fs_ && fs_.every(c => matchPost(c) === matchPost(fs_[0]))) f = fs_[0];
      else if (fs_) { const k = `${hrefOf(rest[0])} から始まる ${rest.length} 本の記事リスト`; ambiguous.set(k, (ambiguous.get(k) || new Set()).add(dec(pg.rel || relOf(pg.file)))); }
      let items = rest;
      if (f && matchPost(f)) {
        const tplCard = rest[0];
        const lab = (tplCard.match(/data-cat-id="(\d+)"/) || [])[1];
        items = insertSorted(rest, makeCard(tplCard, pc, lab ? (f.kind === 'cat' ? (p.cats.find(c => catChain(c.href).includes(f.key)) || p.cats[0]) : p.cats[0]) : null), pc, idx);
        const n = had ? L.items.length : rest.length; items = items.slice(0, n);
      } else if (!had) continue;
      if (items.join('') === L.items.join('')) continue;
      h = joinList(h, L, items); changed = true;
      const k = (L.cls || '').includes('-w-new') ? '新着記事の部品' : 'ページの中の新しい順のリスト'; listStats[k] = (listStats[k] || 0) + 1;
    }
    if (changed) put(pg.file, h);
  }
  for (const [k, n] of Object.entries(listStats)) report.push(`${k}: ${n} ページ`);
  for (const [k, s] of ambiguous) site.warn.push(`${[...s].slice(0, 3).join(' ')}${s.size > 3 ? ` ほか ${s.size - 3} ページ` : ''} の「${k}」は、何の新着か読み切れないのでさわりませんでした（必要なら手で直してください）`);
  // 4. 前後の記事（となりの記事のリンクを直す）
  if (/<ul class="p-pnLinks/.test(cur(pageFile))) {
    const all = [...seq]; const fix = new Set();
    if (p.prev && p.prev.x) fix.add(p.prev.x); if (p.next && p.next.x) fix.add(p.next.x);
    for (const pg of site.pages) if (pg.file !== pageFile) { const h = cur(pg.file); if (h && new RegExp(`class="p-pnLinks__item[^"]*">\\s*<a href="${reEsc(p.href)}"`).test(h)) { const x = site.posts.find(y => y.file === pg.file); if (x) fix.add(x); } }
    for (const x of fix) {
      const i = all.findIndex(y => y.x === x); if (i < 0) continue;
      const h = cur(x.file); const nh = h.replace(/<ul class="p-pnLinks[^"]*">[\s\S]*?<\/ul>/, m => pnBlock(m, all[i - 1] || null, all[i + 1] || null));
      if (nh !== h) { put(x.file, nh); report.push(`前後の記事のリンク: ${dec(x.href)}`); }
    }
  }
  // 5. 記事一覧の写し（JSON）
  for (const f of updateFeeds(p, site)) report.push(`記事一覧の写し: ${f}`);
  // 6. ?p=番号 の転送
  const rf = path.join(REPO, 'nginx', 'redirects.conf');
  if (rcText.includes('map $arg_p $redirect_p {') && !new RegExp(`^\\s*"${p.id}" "`, 'm').test(rcText)) {
    const s0 = rcText.indexOf('map $arg_p $redirect_p {'), end = rcText.indexOf('\n}', s0);
    put(rf, rcText.slice(0, end) + `\n    "${p.id}" "${p.href}";` + rcText.slice(end)); report.push(`転送 ?p=${p.id} → ${p.href}: nginx/redirects.conf`);
  }
  // 7. 保存場所の画像の一覧
  if (newMedia.length && mediaList) {
    const ex = fs.existsSync(MEDIA_EXTRA) ? fs.readFileSync(MEDIA_EXTRA, 'utf8').split(/\r?\n/).filter(Boolean) : [];
    put(MEDIA_EXTRA, [...new Set([...ex, ...newMedia])].join('\n') + '\n');
    put(MEDIA_TXT, [...new Set([...mediaList, ...newMedia])].sort().join('\n') + '\n');
    report.push(`保存場所 gs://${BUCKET} にある画像 ${newMedia.length} 件を tools/data/media-extra.txt・media.txt に足す`);
  }

  for (const r of report) console.log('  ' + r);
  for (const w of new Set(site.warn)) console.log('  注意: ' + w);
  const files = [...OUT.keys()];
  if (DRY) {
    console.log(`\n--dry：書きこみはしていません。変わるファイル ${files.length} 個（ほかに site/sitemap.xml を作り直します）`);
    for (const f of files.slice(0, 40)) console.log('  ' + (OUT.get(f) == null ? '消す ' : '') + path.relative(REPO, f));
    if (files.length > 40) console.log(`  …ほか ${files.length - 40} 個`);
    return;
  }
  for (const [f, s] of OUT) {
    if (s == null) { if (fs.existsSync(f)) { fs.rmSync(f); try { fs.rmdirSync(path.dirname(f)); } catch { } } continue; }
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s);
  }
  console.log(`\n${files.length} 個のファイルを書きました。`);
  cp.execFileSync(process.execPath, [path.join(__dirname, 'gen-sitemap.cjs')], { stdio: 'inherit' });
  if (!NOCHECK) {
    try { cp.execFileSync(process.execPath, [path.join(__dirname, 'check-site.cjs')], { stdio: 'inherit' }); }
    catch { console.error('\nSTOP 点検（check-site）でだめが出ました。上の一覧を直してから、もう一度動かしてください。'); process.exit(1); }
  }
  console.log(`\nDONE ${HOST}${p.href} を足しました。git add -A posts site nginx tools/data → git commit → git push で公開されます。`);
})().catch(e => { console.error('STOP ' + (e && e.message || e)); process.exit(1); });
