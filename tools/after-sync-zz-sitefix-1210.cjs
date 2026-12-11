// 2026-12-10 移したサイトの点検の直し（壊れたリンク・ログインが要る / 閉じた Google フォーム・見られない動画）。
// sync-from-wordpress.cjs が after-sync-*.cjs として自動で走らせる（WordPress から拾い直しても戻らないように）。手で走らせてもよい。
// 何度動かしても同じ結果になる（直したあとの住所には、もう当てはまらない）。
//  1) 校長 12/10「Google フォームはもう使わないので、応募フォームは新しい採用のページの応募フォームに」
//     - 採用の応募フォーム（ログインしないと開けない）→ Studio の応募ページ https://studio.nijin.app/recruit/apply?job=…
//     - 消えた（404）体験・説明会の申し込みフォーム → NIJINアカデミーの体験申込 https://academy.nijin.co.jp/entryform/
//  2) 校長 12/10「アカデミーのリンクのない十数本、良きに転送して」：academy.nijin.co.jp の 404 のページ → いまあるいちばん近いページ
//  3) 消えた note（nijin_academy）・非公開の YouTube・消えたチャンネル → リンクの箱ごと外す（文はそのまま）
//  4) 消えた ニジ高の個別相談の Jicoo → ニジ高の体験説明会・個別相談のページ
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..', 'site');
const HOST = (() => {
  const t = (() => { try { return fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); } catch { return ''; } })();
  const m = t.match(/<link rel=["']canonical["'] href=["']https?:\/\/([^/"']+)/); return m ? m[1] : 'nijin.co.jp';
})();
const DEFAULT_OG = (() => {
  for (const f of ['index.html', 'lp/index.html']) {  // 先生キャリアコーチはトップが /lp/
    try { const t = fs.readFileSync(path.join(ROOT, f), 'utf8'); const m = t.match(/<meta property=["']og:image["'] content=["']([^"']+)["']/); if (m) return m[1]; } catch {}
  }
  return '';
})();
const AC = 'https://academy.nijin.co.jp';
// academy の 404 → 行き先（2026-12-10 に本番で 404 を確かめた 11 本）
const ACADEMY_MOVED = [
  ['/nijin-academy-consultation/', '/entryform/'],
  ['/classroom/osaka-suita-espark/', '/realclassroom/'],
  ['/classroom/sapporo_shiroishi/', '/realclassroom/'],
  ['/nijinoffice/', '/realclassroom/'],
  ['/corporate_collaboration', '/co-creation/'],
  ['/-bukatsudo', '/circle/'],
  ['/-classes', '/curriculum/'],
  ['/manabi-carikyuramu/', '/curriculum/'],
  ['/2026/07/18/akitanikaho-yutti-interview/', '/realclassroom/'],
  ['/2026/08/01/hutoukou-egao-torimodosu/', '/family-voice/'],
  ['/expo2026-nijin/', 'https://expo.nijin.co.jp/'],
];
const CARD_TITLE = {
  '/entryform/': '体験申込 - NIJINアカデミー│不登校オンラインフリースクール',
  '/realclassroom/': 'フリースクール全国の教室一覧｜NIJINアカデミー 週1通学と出席扱い',
  '/co-creation/': '企業共創 - NIJINアカデミー│不登校オンラインフリースクール',
  '/circle/': 'サークル活動 - NIJINアカデミー│不登校オンラインフリースクール',
  '/curriculum/': 'カリキュラム・シラバス - NIJINアカデミー│不登校オンラインフリースクール',
  '/family-voice/': 'フリースクールの口コミ・評判｜保護者の声-オンラインフリースクールNIJINアカデミー',
};
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// 「/」と JSON の「\/」の両方に当てる
const slashy = p => esc(p).replace(/\//g, '\\\\?/');
const FORM = id => new RegExp('(?:https?:)?\\\\?/\\\\?/docs\\.google\\.com\\\\?/forms\\\\?/d\\\\?/' + esc(id).replace(/\//g, '\\\\?/') + '(?:\\\\?/[a-z]*)?(?:\\?[^"\'\\s<>\\\\]*)?', 'g');
const FORMS = {
  dead_trial: ['e/1FAIpQLSd-EHrw-gQ2LpV_Vn2XshUhJDH5dMfnASt6uwfnSK7NC2CIKw', '1MQXFnzADrNXa9dB7VnbYvRlOZpHNJEyd3vKOBaDpUp0'],
  real_classroom: 'e/1FAIpQLScBCKQ517aDfSLxcb_aBDLEkk3w9BhNTCLhlNhNdpz79FINFA',
  general_recruit: 'e/1FAIpQLSdjnGqCh4U73mV-oIOOq3TEwNol-k99qJiUEE9pjtxrgKSoDg',
  coach_volunteer: 'e/1FAIpQLSdkSMKSysRhwED6QkLWNer9VrYqXSfWYi8zceYonqLy2QXJFg',
};
function applyUrl(job, medium, campaign, content, lang) {
  const q = [];
  if (lang) q.push('lang=' + lang);
  q.push('job=' + job, 'utm_source=' + HOST, 'utm_medium=' + medium, 'utm_campaign=' + campaign);
  if (content) q.push('utm_content=' + encodeURIComponent(content));
  return 'https://studio.nijin.app/recruit/apply?' + q.join('&amp;');
}
// 開きタグの位置から、対になる閉じタグまでを返す（div・figure）
function blockAt(t, start, tag) {
  const re = new RegExp('<(/?)' + tag + '\\b[^>]*>', 'g'); re.lastIndex = start; let d = 0, m;
  while ((m = re.exec(t))) { d += m[1] ? -1 : 1; if (d === 0) return re.lastIndex; }
  return -1;
}
// url を含む箱（open で始まる）を外す。箱が見つからなければ何もしない
function removeBoxes(t, urlRe, open, tag) {
  let out = t, guard = 0;
  for (;;) {
    urlRe.lastIndex = 0; const m = urlRe.exec(out); if (!m || ++guard > 50) break;
    const s = out.lastIndexOf(open, m.index); if (s < 0 || m.index - s > 6000) break;
    const e = blockAt(out, s, tag); if (e < 0 || e < m.index) break;
    out = out.slice(0, s) + out.slice(e);
  }
  return out;
}
function fix(t, rel) {
  const slug = rel.split(/[\\/]/).slice(0, -1).join('/') || 'top';
  let o = t;
  // ---- 1) Google フォーム ----
  for (const id of FORMS.dead_trial) o = o.replace(FORM(id), AC + '/entryform/');
  o = o.replace(FORM(FORMS.real_classroom), () => applyUrl('real-classroom-leader', 'article', 'real_classroom_recruit', slug));
  o = o.replace(FORM(FORMS.general_recruit), () => {
    if (/university\.nijin\.co\.jp/.test(HOST)) return applyUrl('intern', slug === 'people' ? 'people' : 'page', 'college_entry', slug);
    if (/tomodachi/.test(HOST)) { const lang = slug.split('/')[0]; return applyUrl('tomodachi-japan-founding', 'recruit_page_' + lang, 'tomodachi', slug, lang === 'ja' ? '' : 'en'); }
    return applyUrl('corporate', 'page', 'recruit', slug);
  });
  // 先生コーチ：ボランティアの募集 → 応募ページ。同じ閉じたフォームを使っていた「民間企業のヒアリング協力」はリンクを外す
  o = o.replace(new RegExp('<a href="' + FORM(FORMS.coach_volunteer).source + '"[^>]*>(先生コーチに協力したい)</a>', 'g'), '$1（受付は終了しました）');
  o = o.replace(FORM(FORMS.coach_volunteer), () => applyUrl('sensei-career-coach-volunteer', 'article', 'senseicoach_volunteer', slug));
  // ---- 2) academy の 404 ----
  // にじいろの「保護者の声」の箱（njvc）にある、消えた記事のカード（JSON の中・ふつうの HTML の両方）
  o = o.replace(/<a class=\\?"vc\\?" href=\\?"https:\\?\/\\?\/academy\.nijin\.co\.jp\\?\/2026\\?\/08\\?\/01\\?\/hutoukou-egao-torimodosu\\?\/\\?"(?:(?!<\\?\/a>)[\s\S])*<\\?\/a>/g, '');
  o = o.replace(/→ たっぴーさんのお母さまのインタビューを読む/g, '→ NIJINアカデミーの保護者の声を読む')
       .replace(/NIJINアカデミー｜たっぴーさん保護者インタビュー/g, 'NIJINアカデミー｜保護者の声')
       .replace(/秋田にかほ校の教室長インタビューを読む/g, '全国のリアル教室の一覧を見る');
  for (const [from, to] of ACADEMY_MOVED) {
    const re = new RegExp('(?:https?:)?\\\\?/\\\\?/(?:www\\.)?academy\\.nijin\\.co\\.jp' + slashy(from) + '(?:\\?[^"\'\\s<>\\\\]*)?(?![\\w%-])', 'g');
    o = o.replace(re, (m) => { const url = /^https?:/.test(to) ? to : AC + to; return m.includes('\\/') ? url.replace(/\//g, '\\/') : url; });
  }
  // ブログカードの題が「Page Not Found」のまま残っているものを、行き先の題にする
  o = o.replace(/(<a class="p-blogCard__title" href="https:\/\/academy\.nijin\.co\.jp(\/[^"]*)"[^>]*>)\s*Page Not Found[^<]*(<\/a>)/g, (m, a, p, c) => CARD_TITLE[p] ? a + CARD_TITLE[p] + c : m);
  // ---- 3) 消えた note・非公開の動画・消えたチャンネル ----
  const NOTE = /https?:\/\/note\.com\/nijin_academy(?:\/[^"'\s<>]*)?/g;
  o = removeBoxes(o, NOTE, '<div class="swell-block-postLink"', 'div');
  o = o.replace(/<p class="wp-block-paragraph">関西ピクニックに参加したニジアカ生の記事は以下のリンクからお読みください。<\/p>\s*/g, '');
  o = o.replace(/<p class="wp-block-paragraph">NIJINアカデミーnote<\/p>\s*/g, '');
  o = o.replace(/<p class="wp-block-paragraph"><a href="https?:\/\/note\.com\/nijin_academy[^"]*">[^<]*<\/a><\/p>\s*/g, '');
  o = o.replace(/<a [^>]*href="https?:\/\/note\.com\/nijin_academy[^"]*"[^>]*>([\s\S]*?)<\/a>/g, '$1');
  const PRIVATE_YT = /https?:\/\/(?:youtu\.be\/|(?:www\.)?youtube\.com\/watch\?v=)(?:OkXIjKM8oDI|ZMr0Eno4ub0)[^"'\s<>]*/g;
  o = removeBoxes(o, PRIVATE_YT, '<figure', 'figure');
  o = removeBoxes(o, PRIVATE_YT, '<div class="swell-block-postLink"', 'div');
  o = o.replace(/<a class="" href="https:\/\/youtu\.be\/zo_nXwXRrgQ[^"]*">教室紹介YouTubeはこちら<\/a>/g, '<a class="" href="https://www.youtube.com/@nijin.academy">NIJINアカデミー公式YouTubeはこちら</a>');
  o = o.replace(/<p class="wp-block-paragraph"><span class="swl-marker mark_yellow">▼そらちーくんのYouTubeチャンネルはこちらから▼<\/span><\/p>\s*<p class="wp-block-paragraph"><a href="https:\/\/youtube\.com\/@sorachiichanneru-l7b[^"]*">[^<]*<\/a><\/p>\s*/g, '');
  o = o.replace(/<p class="wp-block-paragraph"><strong>▼先生コーチYouTube<\/strong><br><a href="https:\/\/www\.youtube\.com\/@先生コーチ">[^<]*<\/a><\/p>\s*/g, '');
  // ---- 4) 消えたニジ高の個別相談の Jicoo ----
  o = o.replace(/https:\/\/www\.jicoo\.com\/t\/iZBKzNpIpL9t\/e\/W4frBgtQ/g, 'https://highschool.nijin.co.jp/trial/');
  // ---- 4b) 仮の住所 example.com の写真（授業てらす /tanoshii-sansuu-jugyo/ の 5 枚）を外し、文だけにする ----
  o = o.replace(/\n[ \t]*<div class="image-block">\s*<img [^>]*example\.com[^>]*>(?:<noscript>[\s\S]*?<\/noscript>)?\s*<p class="image-caption">[^<]*<\/p>\s*<\/div>\n/g, '\n');
  o = o.replace(/<div class="two-column">\s*<div>\s*<img [^>]*example\.com[^>]*>(?:<noscript>[\s\S]*?<\/noscript>)?\s*<\/div>\s*<div class="two-column-text">([\s\S]*?)<\/div>\s*<\/div>/g, (m, inner) => inner.trim());
  // ---- 5) 一覧・著者のページなど og:image が無いページに、サイトの既定の画像（トップの og:image）を入れる ----
  if (/\.html$/.test(rel) && !/^404\.html$/.test(rel) && DEFAULT_OG && /<\/head>/i.test(o) && !/property=["']og:image["']/.test(o) && !/http-equiv=["']refresh/i.test(o)) {
    const tag = '<meta property="og:image" content="' + DEFAULT_OG + '" />';
    const m = o.match(/<meta property=["']og:(?:url|title|type)["'][^>]*>/);
    o = m ? o.replace(m[0], m[0] + '\n\t' + tag) : o.replace(/<\/head>/i, tag + '\n</head>');
  }
  return o;
}
module.exports = { fix };
if (require.main === module) {
  let files = 0;
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const q = path.join(d, e.name);
      if (e.isDirectory()) { if (!/^wp-(content|includes)$/.test(e.name)) walk(q); continue; }
      if (!/\.(html|json)$/.test(e.name)) continue;
      const t = fs.readFileSync(q, 'utf8'); const o = fix(t, path.relative(ROOT, q));
      if (o !== t) { fs.writeFileSync(q, o); files++; }
    }
  })(ROOT);
  console.log(`12/10 の点検の直し（フォーム・academy の 404・消えた note / 動画）：${files} ファイル（${HOST}）`);
}
