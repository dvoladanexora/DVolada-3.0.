// Optional Android pairing UI. Authentication remains entirely server-validated.
(()=>{
 if(!/^\/cuenta\/?$/.test(location.pathname)||new URLSearchParams(location.search).get('panel')!=='control')return;
 const native=/DvoladaAndroid\/1\.0\.3 control/.test(navigator.userAgent);
 async function post(path,body,admin=false){const res=await fetch('/api/v1/auth/control/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(admin?{'X-Dvolada-Admin':'1'}:{})},body:JSON.stringify(body),cache:'no-store'});if(!res.ok){let code='';try{code=(await res.json()).error}catch{}throw Error(code||'SIN_CONEXION')}return res.status===204?null:res.json()}
 const style=document.createElement('style');style.textContent='.dvolada-native-access{position:fixed;inset:0;z-index:9999;overflow:auto;background:#fffaf3;color:#201c1a;display:grid;place-items:center;padding:24px;box-sizing:border-box;font:16px system-ui}.dvolada-native-access form{width:min(100%,420px);display:grid;gap:16px}.dvolada-native-access img{width:100%;height:145px;object-fit:contain}.dvolada-native-access h1{font-size:25px;margin:0}.dvolada-native-access p{margin:0;line-height:1.5}.dvolada-native-access input{box-sizing:border-box;width:100%;padding:13px;border:1px solid #aaa;border-radius:10px;font:17px monospace}.dvolada-native-access button,.dvolada-native-ticket button{border:0;border-radius:10px;background:#e85f23;color:#fff;padding:13px;font:700 15px system-ui;cursor:pointer}.dvolada-native-ticket{display:grid;gap:12px;padding:14px;border:1px solid #9995;border-radius:12px}.dvolada-native-ticket output{white-space:pre-wrap;overflow-wrap:anywhere;font:700 17px monospace}.dvolada-native-ticket p{margin:0;line-height:1.5}';document.head.append(style);
 let overlay;
 function nativeLogin(){
  if(document.querySelector('.dvl-admin-shell')){overlay?.remove();overlay=null;return;}
  if(overlay||!document.querySelector('section[aria-label="Acceso administrativo"]'))return;
  overlay=document.createElement('section');overlay.className='dvolada-native-access';overlay.setAttribute('aria-label','Vincular Dvolada Control');
  overlay.innerHTML='<form><img src="/branding/v1.0.2/control-logo.webp" alt="Dvolada Control"><h1>Vincular Dvolada Control</h1><p>Desde tu Control ya abierto, entrá a <strong>Mi acceso → Vincular app Android</strong>. Pegá aquí el código de un solo uso.</p><label>Código de vinculación<input name="code" required autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="64" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"></label><button>Entrar a Control</button><p role="alert"></p><small>El código vence en 5 minutos. La sesión administrativa dura 8 horas.</small></form>';
  const form=overlay.querySelector('form'),button=form.querySelector('button'),error=form.querySelector('[role="alert"]');
  form.onsubmit=async event=>{event.preventDefault();if(button.disabled)return;button.disabled=true;error.textContent='';try{await post('native-login',{code:form.elements.code.value});location.reload()}catch(failure){error.textContent=failure.message==='LOGIN_RATE_LIMITED'?'Demasiados intentos. Esperá unos minutos.':'El código venció, ya se usó o no es válido. Generá otro desde tu cuenta autorizada.';button.disabled=false}};
  document.body.append(overlay);
 }
 function browserLink(){
  if(!document.querySelector('.dvl-admin-shell'))return;
  const title=[...document.querySelectorAll('h2')].find(h=>h.textContent.trim()==='Mi acceso'),parent=title?.closest('section');
  if(!parent||parent.querySelector('.dvolada-native-ticket'))return;
  const box=document.createElement('div');box.className='dvolada-native-ticket';box.innerHTML='<strong>Vincular app Android</strong><p>Generá un código para entrar a tu APK de Control. Vence en 5 minutos y se usa una sola vez. No lo compartás.</p><button type="button">Generar código para Android</button><output aria-live="polite"></output>';
  const button=box.querySelector('button'),output=box.querySelector('output');button.onclick=async()=>{button.disabled=true;output.textContent='';try{const ticket=await post('native-ticket',{},true);output.textContent=ticket.code+'\nSesión administrativa: '+ticket.sessionHours+' horas.'}catch(failure){output.textContent=failure.message==='NATIVE_TICKET_LIMIT'?'Ya generaste varios códigos. Esperá cinco minutos.':'No se pudo generar el código. Verificá tu sesión Google autorizada.'}finally{button.disabled=false}};parent.append(box);
 }
 function update(){if(native)nativeLogin();else browserLink()}
 function start(){update();let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;update()})}).observe(document.body,{childList:true,subtree:true})}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
