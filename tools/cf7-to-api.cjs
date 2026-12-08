// WordPress の Contact Form 7 のフォームを、Studio の受け口（https://studio.nijin.app/api/public/company-contact）へ送る形に置きかえる。
// 見た目（wpcf7-form などのクラス）はページの CSS が使っているので残す。送り先のメールは HTML に書かない（受け口の表で決める）。
// 使い方（ほかの道具から）：require('./cf7-to-api.cjs').convert(html, { 72: 'tj-waitlist', … }) → { html, n }
// 送る JS は site/assets/nj-forms.js（このファイルの JS を書き出す）。何度動かしても同じ結果。
const fs = require('fs'), path = require('path');
const API = 'https://studio.nijin.app/api/public/company-contact';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function convert(h, FORMS) {
  let n = 0;
  const title = ((h.match(/<title>([^<]*)<\/title>/) || [])[1] || '').trim()
    .replace(/&#(\d+);/g, (m, c) => String.fromCodePoint(Number(c))).replace(/&#x([0-9a-f]+);/gi, (m, c) => String.fromCodePoint(parseInt(c, 16)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const lang = ((h.match(/<html[^>]*\blang="([^"]+)"/) || [])[1] || 'ja');
  let pos = 0, out = '';
  for (;;) {
    const start = h.indexOf('<div class="wpcf7 ', pos);
    if (start < 0) break;
    const fEnd = h.indexOf('</form>', start);
    if (fEnd < 0) break;
    const end = h.indexOf('</div>', fEnd) + '</div>'.length;
    let form = h.slice(start, end);
    const id = (/data-wpcf7-id="(\d+)"/.exec(form) || /wpcf7-f(\d+)-/.exec(form) || [])[1];
    const kind = FORMS[id];
    if (!kind) throw new Error('知らないフォーム番号: ' + id);
    form = form.replace(/<div class="wpcf7 no-js"/, '<div class="wpcf7"');
    form = form.replace(/<div class="screen-reader-response">[\s\S]*?<\/div>\s*/, '');
    form = form.replace(/<form action="[^"]*" method="post" class="wpcf7-form init"/, `<form data-nj-form="${kind}" action="${API}" method="post" class="wpcf7-form init nj-api-form"`);
    form = form.replace(/<fieldset class="hidden-fields-container">[\s\S]*?<\/fieldset>\s*/,
      `<input type="hidden" name="form" value="${kind}"><input type="hidden" name="page" value="${esc(title)}"><input type="hidden" name="lang" value="${esc(lang)}">\n` +
      '<p class="nj-hp" style="position:absolute;left:-9999px;top:-9999px" aria-hidden="true"><label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></p>\n');
    // CF7 のスパム対策の項目（WordPress でしか意味がない）と Turnstile は外す（受け口側で数の制限とわなの項目で守る）
    form = form.replace(/<span[^>]*class="wpcf7-form-control-wrap"[^>]*data-name="(?:website-check-[^"]*|xd871u94pq62)"[^>]*>[\s\S]*?<\/span>\s*<\/span>|<input[^>]*name="(?:website-check-random-hash|website-check-time-token|xd871u94pq62)"[^>]*>/g, '');
    form = form.replace(/<div[^>]*class="[^"]*wpcf7-turnstile[^"]*"[\s\S]*?<\/div>/g, '');
    form = form.replace(/aria-required="true"(?![^>]*\srequired)/g, 'aria-required="true" required');
    // 同意のチェック（CF7 の acceptance）は、チェックしないと送れない
    form = form.replace(/(<span class="wpcf7-form-control wpcf7-acceptance(?! optional)[^"]*">[\s\S]*?<input type="checkbox")/g, '$1 required');
    form = form.replace(/<input class="wpcf7-form-control (?:has-spinner )?wpcf7-submit[^"]*" type="submit" value="([^"]*)" \/>/, '<button class="wpcf7-form-control wpcf7-submit" type="submit">$1</button>');
    form = form.replace(/<div class="wpcf7-response-output" aria-hidden="true"><\/div>/, '<div class="wpcf7-response-output nj-result" role="status" aria-live="polite" hidden></div>');
    out += h.slice(pos, start) + form; pos = end; n++;
  }
  if (!n) return { html: h, n };
  out += h.slice(pos);
  // Cloudflare Turnstile（CF7 用のロボット対策）の読み込みは使わないので外す
  out = out.replace(/<script[^>]*id="cloudflare-turnstile-js"[^>]*><\/script>\s*/g, '').replace(/<script id="cloudflare-turnstile-js-after">[\s\S]*?<\/script>\s*/g, '');
  if (!out.includes('/assets/nj-forms.js')) out = out.replace('</body>', '<script src="/assets/nj-forms.js" defer></script>\n</body>');
  return { html: out, n };
}

const JS = `// フォームを Studio の受け口へ送る（WordPress の Contact Form 7 の代わり・2026-12-08）。送り先のメールは受け口の表で決める。
(function(){
  var T={ja:['必須の項目を入力してください。','送信中…','ありがとうございます。送信しました。','送信できませんでした。少し時間をおいて、もう一度お試しください。'],
         en:['Please fill in the required fields.','Sending…','Thank you. Your message has been sent.','Sorry, we could not send it. Please try again later.']};
  function t(i){var l=(document.documentElement.lang||'ja').slice(0,2);return (T[l]||T.en)[i];}
  document.querySelectorAll('form.nj-api-form').forEach(function(form){
    var out=form.querySelector('.nj-result'), btn=form.querySelector('[type=submit]'), label=btn?btn.textContent:'';
    function say(text, ok){ if(!out) return; out.hidden=false; out.textContent=text; out.style.cssText='margin-top:16px;padding:12px;border:2px solid '+(ok?'#1a7f37':'#c62828')+';border-radius:8px;'; }
    form.addEventListener('submit', function(e){
      e.preventDefault();
      if(!form.checkValidity()){ form.reportValidity(); say(t(0), false); return; }
      var d=new FormData(form), body={};
      new Set([].map.call(form.elements,function(el){return el.name;})).forEach(function(k){ if(k) body[k.replace(/\\[\\]$/,'')]=d.getAll(k).map(String).filter(Boolean).join('、'); });
      if(btn){ btn.disabled=true; btn.textContent=t(1); }
      fetch(form.action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
        .then(function(r){ return r.json().catch(function(){return {};}).then(function(j){ return {ok:r.ok,j:j}; }); })
        .then(function(x){ if(x.ok){ var done=form.getAttribute('data-nj-done'); if(done){ if(window.gtag){ gtag('event','generate_lead',{form:form.getAttribute('data-nj-form')}); } location.href=done; return; } say(t(2), true); form.reset(); if(window.gtag){ gtag('event','generate_lead',{form:form.getAttribute('data-nj-form')}); } } else { say((x.j&&x.j.message)||t(3), false); } })
        .catch(function(){ say(t(3), false); })
        .then(function(){ if(btn){ btn.disabled=false; btn.textContent=label; } });
    });
  });
})();
`;
function writeJs(siteDir) { const f = path.join(siteDir, 'assets', 'nj-forms.js'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JS); }
module.exports = { convert, writeJs, API };

// 単独で：node cf7-to-api.cjs <site フォルダ> <フォーム番号=名前,…>
if (require.main === module) {
  const [SITE, spec] = process.argv.slice(2);
  const FORMS = Object.fromEntries(spec.split(',').map(x => x.split('=')));
  function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
  let files = 0, forms = 0;
  for (const f of walk(SITE).filter(f => f.endsWith('.html') && !/[\\/]wp-(content|includes)[\\/]/.test(f))) {
    const s = fs.readFileSync(f, 'utf8'); if (!s.includes('wpcf7-form')) continue;
    const r = convert(s, FORMS); if (r.n) { fs.writeFileSync(f, r.html); files++; forms += r.n; }
  }
  writeJs(SITE);
  console.log('ページ', files, 'フォーム', forms);
}
