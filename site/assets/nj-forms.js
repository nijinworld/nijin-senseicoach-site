// フォームを Studio の受け口へ送る（WordPress の Contact Form 7 の代わり・2026-12-08）。送り先のメールは受け口の表で決める。
(function(){
  // 送れたときの計測（2026-12-09 点検で足した）。WordPress のころは Contact Form 7 が送れたときに「wpcf7mailsent」を出し、
  // Site Kit（GA の contact）や、ページの中の計測（ともだちじゃぱんの school_signup・generate_lead など）がそれで動いていた。
  // 同じ合図を出して、前と同じに数える。WPForms だったフォーム（中学校てらす）は Site Kit の submit_lead_form を送る。
  function njLead(form){
    var kind=form.getAttribute('data-nj-form'), w=form.closest('.wpcf7'), id=w&&w.getAttribute('data-wpcf7-id'), own=true;
    if(id){
      var inputs=[]; [].forEach.call(form.elements,function(el){ if(el.name&&!/submit|button/.test(el.type)&&(!/checkbox|radio/.test(el.type)||el.checked)) inputs.push({name:el.name,value:el.value}); });
      try{ form.dispatchEvent(new CustomEvent('wpcf7mailsent',{bubbles:true,detail:{contactFormId:Number(id),unitTag:w.id||'',containerPostId:0,status:'mail_sent',inputs:inputs,apiResponse:{status:'mail_sent'}}})); }catch(e){}
      // ページの中に「wpcf7mailsent で generate_lead を送る」計測があれば、二重に数えないように自分では送らない
      own=![].some.call(document.querySelectorAll('script:not([src])'),function(x){ var c=x.textContent; return c.indexOf('wpcf7mailsent')>=0&&c.indexOf('generate_lead')>=0; });
    }
    var wf=/^wpforms-form-(\d+)$/.exec(form.id||''), sk=window._googlesitekit;
    if(wf&&sk&&sk.gtagEvent&&document.querySelector('script[src*="events-provider-wpforms"]')){ try{ sk.gtagEvent('submit_lead_form',{googlesitekit_event_provider:'wpforms',googlesitekit_form_id:wf[1]}); }catch(e){} }
    if(own&&window.gtag){ gtag('event','generate_lead',{form:kind}); }
  }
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
        .then(function(x){ if(x.ok){ var done=form.getAttribute('data-nj-done'); if(done){ njLead(form); setTimeout(function(){ location.href=done; },500); return; } njLead(form); say(t(2), true); form.reset(); } else { say((x.j&&x.j.message)||t(3), false); } })
        .catch(function(){ say(t(3), false); })
        .then(function(){ if(btn){ btn.disabled=false; btn.textContent=label; } });
    });
  });
})();
