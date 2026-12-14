(()=>{
 const bridge=window.DvoladaPush;
 if(!bridge?.postMessage||!/(?:^| )DvoladaAndroid\/1\.0\.6 control(?: |$)/.test(navigator.userAgent)||
    !/^\/cuenta\/?$/.test(location.pathname)||new URLSearchParams(location.search).get('panel')!=='control')return;
 const pending=new Map();
 let seq=0,hadControl=false;
 bridge.onmessage=event=>{
  try{
   const data=JSON.parse(event.data),entry=pending.get(data.id);
   if(!entry)return;
   clearTimeout(entry.timer);pending.delete(data.id);
   if(data.error)entry.reject(Error(data.error));else entry.resolve(data);
  }catch{/* Ignore malformed SDK replies. */}
 };
 function sdk(action,identity={}){
  return new Promise((resolve,reject)=>{
   const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('TIMEOUT'))},20000);
   pending.set(id,{resolve,reject,timer});
   try{bridge.postMessage(JSON.stringify({id,action,...identity}));}
   catch(error){clearTimeout(timer);pending.delete(id);reject(error);}
  });
 }
 async function identity(){
  const r=await fetch('/api/v1/admin/control/report-push/identity',{method:'POST',headers:{'X-Dvolada-Admin':'1'},credentials:'same-origin',cache:'no-store'});
  if(!r.ok){let error;try{error=(await r.json()).error}catch{}throw Error(error||'NO_CONNECTION')}
  const data=await r.json();
  return {appId:data.appId,externalId:data.externalId,jwt:data.jwt};
 }
 function mount(){
  const shell=document.querySelector('.dvl-admin-shell');
  if(!shell){if(hadControl){hadControl=false;sdk('disable').catch(()=>{});}return;}
  hadControl=true;
  const heading=[...shell.querySelectorAll('h2')].find(h=>h.textContent.trim()==='Mi acceso'),panel=heading?.closest('section');
  if(!panel||panel.querySelector('[data-control-report-push]'))return;
  const box=document.createElement('section');box.dataset.controlReportPush='1';box.setAttribute('aria-label','Notificaciones de fallos');
  const button=document.createElement('button');button.type='button';button.textContent='Activar notificaciones de fallos';
  const off=document.createElement('button');off.type='button';off.textContent='Desactivar';off.hidden=true;
  const status=document.createElement('p');status.setAttribute('role','status');
  const show=result=>{off.hidden=!result.optedIn;button.hidden=result.optedIn&&result.permission;status.textContent=
   result.optedIn&&result.permission?(result.registered?'Notificaciones activadas para esta sesión de Control.':'Permiso concedido. El teléfono aún no está registrado.') :
    'Podés activar los avisos de fallos para esta sesión de Control.';};
  button.onclick=async()=>{
   button.disabled=true;
   try{show(await sdk('enable',await identity()));}
   catch(error){status.textContent=error.message==='PUSH_SETUP_PENDING'?'Los avisos push aún no están configurados en Pruebas.':'No se pudieron activar. Verificá el permiso de Android y tu sesión.';}
   finally{button.disabled=false;}
  };
  off.onclick=async()=>{off.disabled=true;try{show(await sdk('disable'));}catch{status.textContent='No se pudo confirmar que se desactivaron.';}finally{off.disabled=false;}};
  box.append(button,off,status);panel.append(box);sdk('status').then(result=>{
   if(result.optedIn){off.hidden=false;button.textContent='Confirmar avisos para esta sesión';
    status.textContent='Si volviste a vincular Control, confirmá los avisos para la sesión actual.';}
  }).catch(()=>{});
 }
 mount();new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});
})();
