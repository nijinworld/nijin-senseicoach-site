// フォームを Studio の受け口（/api/public/company-contact）へ送る形にする（授業てらす・中学校てらす・にじいろ）。何度動かしても同じ結果。
// 使い方: node forms4.cjs <リポジトリ> <名前>
const fs = require('fs'), path = require('path');
const [REPO, N] = process.argv.slice(2);
const SITE = path.join(REPO, 'site');
const cf7 = require('./cf7-to-api.cjs');
const CF7 = { jugyoterrace: { 730: 'jt-contact', 743: 'jt-trainee' }, nijiiro: { 13860: 'nijiiro-contact' } }[N] || {};
function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
let files = 0, forms = 0;
for (const f of walk(SITE).filter(f => f.endsWith('.html') && !/[\/]wp-(content|includes)[\/]/.test(f))) {
  let h = fs.readFileSync(f, 'utf8'), o = h;
  if (h.includes('<div class="wpcf7 ')) { const r = cf7.convert(h, CF7); h = r.html; forms += r.n; }
  // 中学校てらす：WPForms 545（/contact/）→ ms-contact。送ったあとは WordPress と同じく /contact-complete/ へ。
  if (N === 'msterrace' && h.includes('id="wpforms-form-545"')) {
    const title = ((h.match(/<title>([^<]*)<\/title>/) || [])[1] || '').trim();
    h = h.replace(/<form id="wpforms-form-545" class="wpforms-validate wpforms-form wpforms-ajax-form"[^>]*>/,
      `<form id="wpforms-form-545" class="wpforms-form nj-api-form" data-nj-form="ms-contact" data-nj-done="/contact-complete/" method="post" action="${cf7.API}"><input type="hidden" name="form" value="ms-contact"><input type="hidden" name="page" value="${esc(title)}"><input type="hidden" name="lang" value="ja">`);
    const names = { 1: 'your-name', 2: 'your-kana', 3: 'your-email', 4: 'website', 5: 'your-organization', 6: 'inquiry-type', 8: 'your-message' };
    h = h.replace(/name="wpforms\[fields\]\[(\d+)\]"/g, (m, i) => `name="${names[i]}"`);
    h = h.replace(/<input type="hidden" name="(?:wpforms\[[a-z_]+\]|page_title|page_url|url_referer|page_id)" value="[^"]*">/g, '');
    h = h.replace(/<button type="submit" name="wpforms\[submit\]"/, '<button type="submit"');
    h = h.replace(/(<\/button>)(<img decoding="async" src="data:image\/gif;base64[^>]*class="wpforms-submit-spinner)/, '$1<div class="nj-result" role="status" aria-live="polite" hidden></div>$2');
    if (!h.includes('/assets/nj-forms.js')) h = h.replace('</body>', '<script src="/assets/nj-forms.js" defer></script>\n</body>');
    forms++;
  }
  if (h !== o) { fs.writeFileSync(f, h); files++; }
}
cf7.writeJs(SITE);
console.log(N, 'ページ', files, 'フォーム', forms);
