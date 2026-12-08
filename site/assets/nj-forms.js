// フォームを Studio の受け口へ送る（WordPress の Contact Form 7 の代わり・2026-12-08）。送り先のメールは受け口の表で決める。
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
      new Set([].map.call(form.elements,function(el){return el.name;})).forEach(function(k){ if(k) body[k.replace(/\[\]$/,'')]=d.getAll(k).map(String).filter(Boolean).join('、'); });
      if(btn){ btn.disabled=true; btn.textContent=t(1); }
      fetch(form.action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
        .then(function(r){ return r.json().catch(function(){return {};}).then(function(j){ return {ok:r.ok,j:j}; }); })
        .then(function(x){ if(x.ok){ var done=form.getAttribute('data-nj-done'); if(done){ if(window.gtag){ gtag('event','generate_lead',{form:form.getAttribute('data-nj-form')}); } location.href=done; return; } say(t(2), true); form.reset(); if(window.gtag){ gtag('event','generate_lead',{form:form.getAttribute('data-nj-form')}); } } else { say((x.j&&x.j.message)||t(3), false); } })
        .catch(function(){ say(t(3), false); })
        .then(function(){ if(btn){ btn.disabled=false; btn.textContent=label; } });
    });
  });
})();
