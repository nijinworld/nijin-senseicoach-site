// WordPress のサイトを丸ごと写す（ページ・画像・CSS・JS・転送）。1回だけ使う移しかえの道具。
// 使い方: node crawl.cjs <ホスト名> <出力フォルダ>
// 出力: <out>/html/<道>/index.html（もとの HTML そのまま）・<out>/assets/<道>（画像など）・<out>/meta.json（転送・ID・失敗）
const fs = require('fs'), path = require('path');
const [HOSTNAME, OUT] = process.argv.slice(2);
const ORIGIN = 'https://' + HOSTNAME;
const UA = { 'user-agent': 'Mozilla/5.0 (NIJIN-site-migrate)' };
const meta = { redirects: {}, ids: {}, failed: [], pages: [], assets: 0, external: {} };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(u, opt = {}) {
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(u, { headers: UA, redirect: 'manual', ...opt }); if (r.status >= 500 || r.status === 429) { await sleep(2000 * (i + 1)); continue; } return r; }
    catch (e) { await sleep(2000 * (i + 1)); }
  }
  return null;
}
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const it = items[i++]; await fn(it); } })); }
async function all(endpoint, fields) {
  let rows = [];
  for (let page = 1; ; page++) {
    const r = await get(`${ORIGIN}/wp-json/wp/v2/${endpoint}?per_page=100&page=${page}&_fields=${fields}`);
    if (!r || r.status === 400) break;
    if (!r.ok) throw new Error(endpoint + ' ' + r.status);
    rows = rows.concat(await r.json());
    if (page >= Number(r.headers.get('x-wp-totalpages') || 1)) break;
  }
  return rows;
}
const norm = u => { try { const x = new URL(u, ORIGIN); if (x.hostname !== HOSTNAME) return null; let p = x.pathname; try { p = decodeURI(p); } catch { } return p; } catch { return null; } };
const isAsset = p => /\.(jpe?g|png|gif|webp|svg|ico|css|js|woff2?|ttf|otf|eot|mp4|mp3|pdf|json|txt|xml|webm|avif)$/i.test(p);
const isSkip = p => /^\/(wp-admin|wp-login\.php|xmlrpc\.php|wp-json|wp-cron\.php|feed|comments\/feed)(\/|$)/.test(p) || /\/feed\/?$/.test(p) || /\/(embed|trackback)\/?$/.test(p) || /^\/\?/.test(p);
const fileFor = p => /\.html?$/i.test(p) ? path.join(OUT, 'html', p) : path.join(OUT, 'html', p === '/' ? 'index' : p, 'index.html');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const queue = new Set(['/']);
  // 1) WordPress の API から、公開中の記事・固定ページ・カテゴリ・タグ・投稿者の住所と ID を集める
  for (const [ep, f] of [['posts', 'id,link'], ['pages', 'id,link'], ['categories', 'id,link,count'], ['tags', 'id,link,count'], ['users', 'id,link']]) {
    let rows = []; try { rows = await all(ep, f); } catch (e) { console.log('API', ep, e.message); }
    for (const r of rows) { const p = norm(r.link); if (!p) continue; if (ep === 'posts' || ep === 'pages') meta.ids[r.id] = p; if (ep !== 'users' && r.count === 0) continue; queue.add(p); }
    console.log('API', ep, rows.length);
  }
  // 1b) サイトマップ（API が止められているサイトでも、公開中のページを全部知るため）
  for (const sm of ['/wp-sitemap.xml', '/sitemap_index.xml', '/sitemap.xml']) {
    const todo = [sm], doneSm = new Set();
    while (todo.length) {
      const u = todo.shift(); if (doneSm.has(u)) continue; doneSm.add(u);
      const r = await get(ORIGIN + u); if (!r || r.status !== 200) continue;
      const x = await r.text();
      for (const m of x.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) { const p = norm(m[1].replace(/&amp;/g, '&')); if (!p) continue; if (/\.xml$/.test(p)) todo.push(p); else queue.add(p); }
    }
  }
  console.log('seeds', queue.size);
  // 2) ページをたどる（リンクから新しいページを見つけたら足す）
  const seen = new Set(), assets = new Set();
  let wave = [...queue];
  while (wave.length) {
    const next = [];
    await pool(wave, 6, async p => {
      if (seen.has(p)) return; seen.add(p);
      const r = await get(ORIGIN + encodeURI(p));
      if (!r) { meta.failed.push('ERR ' + p); return; }
      if (r.status >= 300 && r.status < 400) {
        const loc = r.headers.get('location'); const to = new URL(loc, ORIGIN);
        const tp = to.hostname === HOSTNAME ? norm(to.href) + (to.search || '') : to.href;
        if (norm(to.href) !== p || to.hostname !== HOSTNAME) meta.redirects[p] = tp;
        if (to.hostname === HOSTNAME && !seen.has(norm(to.href))) next.push(norm(to.href));
        return;
      }
      if (r.status !== 200) { meta.failed.push(r.status + ' ' + p); return; }
      const ct = r.headers.get('content-type') || '';
      if (!ct.includes('text/html')) { assets.add(p); return; }
      const h = await r.text();
      const out = fileFor(p); try { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, h); } catch (e) { meta.failed.push("FS " + p); return; }
      meta.pages.push(p);
      { const m = h.match(/rel=['"]shortlink['"][^>]*href=['"][^'"]*[?&](?:p|page_id)=(\d+)/) || h.match(/<body[^>]*class=["'][^"']*\b(?:postid|page-id)-(\d+)\b/); if (m && !meta.ids[m[1]]) meta.ids[m[1]] = p; }
      for (const m of h.matchAll(/(?:href|src|data-src|poster|action)=["']([^"']+)["']/g)) found(m[1], next, ORIGIN + encodeURI(p));
      for (const m of h.matchAll(/content=["'](https?:\/\/[^"'\s]+)["']/g)) found(m[1], next, ORIGIN + encodeURI(p));
      for (const m of h.matchAll(/(?:srcset|data-srcset)=["']([^"']+)["']/g)) for (const part of m[1].split(',')) found(part.trim().split(/\s+/)[0], next, ORIGIN + encodeURI(p));
      for (const m of h.matchAll(/url\((["']?)([^"')]+)\1\)/g)) found(m[2], next, ORIGIN + encodeURI(p));
      for (const m of h.matchAll(/https?:\\\/\\\/[^"'\s]+/g)) found(m[0].replace(/\\\//g, '/'), next);
    });
    wave = [...new Set(next)].filter(p => !seen.has(p));
    console.log('pages', meta.pages.length, 'next', wave.length);
  }
  function found(u, next, base = ORIGIN + '/') {
    u = u.replace(/&amp;/g, '&').replace(/&#0?38;/g, '&');
    if (/^(mailto|tel|javascript|data):/i.test(u) || u.startsWith('#')) return;
    let x; try { x = new URL(u, base); } catch { return; }
    if (x.hostname !== HOSTNAME) { if (/^https?:$/.test(x.protocol)) meta.external[x.hostname] = (meta.external[x.hostname] || 0) + 1; return; }
    let p = norm(x.href); if (!p) return;
    if (/^\/(wp-content|wp-includes)\//.test(p) || isAsset(p)) { assets.add(p); return; }
    if (isSkip(p) || x.search) return;
    if (!seen.has(p)) next.push(p);
  }
  // 2b) メディアライブラリの画像はページで使っていなくても全部写す（元の大きさ＋作られた全サイズ）
  let media = []; try { media = await all('media', 'id,source_url,media_details'); } catch (e) { console.log('API media', e.message); }
  for (const m of media) { const p = norm(m.source_url); if (p) assets.add(p); for (const s of Object.values(m.media_details?.sizes || {})) { const q = norm(s.source_url); if (q) assets.add(q); } if (m.media_details?.original_image && p) assets.add(p.replace(/[^/]+$/, m.media_details.original_image)); }
  console.log('API media', media.length);
  // 3) 画像・CSS・JS を写す（CSS の中の url() と @import もたどる）
  const doneA = new Set();
  let awave = [...assets];
  while (awave.length) {
    const more = [];
    await pool(awave, 8, async p => {
      if (doneA.has(p)) return; doneA.add(p);
      const r = await get(ORIGIN + encodeURI(p));
      if (!r || r.status !== 200) { meta.failed.push((r ? r.status : 'ERR') + ' ' + p); return; }
      const buf = Buffer.from(await r.arrayBuffer());
      const out = path.join(OUT, 'assets', p); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, buf);
      meta.assets++;
      if (/\.css$/i.test(p)) for (const m of buf.toString('utf8').matchAll(/url\((["']?)([^"')]+)\1\)|@import\s+["']([^"']+)["']/g)) {
        const u = m[2] || m[3]; if (!u || u.startsWith('data:')) continue;
        let x; try { x = new URL(u, ORIGIN + encodeURI(p)); } catch { continue; }
        const q = norm(x.href); if (q && !doneA.has(q)) more.push(q);
      }
    });
    awave = [...new Set(more)].filter(p => !doneA.has(p));
  }
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));
  console.log('done pages', meta.pages.length, 'assets', meta.assets, 'redirects', Object.keys(meta.redirects).length, 'failed', meta.failed.length);
})().catch(e => { console.error('STOP', e); process.exit(1); });
