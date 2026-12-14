(()=>{'use strict';
 const role=location.pathname==='/cliente/'||location.pathname==='/cliente/cuenta/';
 if(!role||typeof fetch!=='function'||typeof MutationObserver==='undefined')return;
 const original=window.fetch.bind(window), path='/api/v1/customer/order-notifications';
 let headers=null, epoch=0, currentKey='', active=null, queued=false;
 const el=(name,text)=>{const n=document.createElement(name);if(text)n.textContent=text;return n;};
 function reset(){headers=null;currentKey='';epoch++;if(active){active.remove();active=null;}}
 addEventListener('pagehide',reset);
 window.fetch=function(input,init){
  let target,method,h;
  try{
   target=new URL(input instanceof Request?input.url:input,location.href);
   if(target.origin!==location.origin)return original(input,init);
   if(target.pathname==='/api/v1/auth/logout'||target.pathname==='/api/v1/auth/revoke-sessions'){reset();return original(input,init);}
   method=(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();
   if(target.pathname!=='/api/v1/customer/orders'||method!=='GET')return original(input,init);
   h=new Headers(init?.headers||(input instanceof Request?input.headers:undefined));
   if(!h.has('Authorization')&&!h.has('X-Client-Account'))return original(input,init);
  }catch{return original(input,init);}
  const key=(h.get('Authorization')||'')+'|'+(h.get('X-Client-Account')||'');
  if(key!==currentKey){reset();currentKey=key;}
  const now=epoch;
  return original(input,init).then(r=>{
   if(now!==epoch)return r;
   if(r.status===401){reset();return r;}
   if(r.ok){headers=new Headers({Accept:'application/json'});for(const id of ['Authorization','X-Client-Account'])if(h.has(id))headers.set(id,h.get(id));schedule();}
   return r;
  });
 };
 const opts=[['preparing','En preparación'],['ready','Pedido listo'],['onTheWay','Repartidor en camino']];
 function legacyPanel(){return [...document.querySelectorAll('details.dv-batch3-box')].find(n=>n.querySelector('summary')?.textContent.trim()==='Preferencias de notificaciones');}
 function init(){
  queued=false;const dialog=document.querySelector('.dv-sound-dialog'), old=legacyPanel();
  if(old)old.hidden=true;
  if(!headers||!dialog){if(!dialog)active=null;return;}
  if(active&&dialog.contains(active)){active.sync?.();return;}
  const heading=dialog.querySelector('h2');if(heading)heading.textContent='Sonidos y notificaciones';
  // Leave the existing React controls in place; proxy clicks preserve the actual permission flow.
  const muted=dialog.querySelector('.dv-sound-request');if(muted)muted.hidden=true;
  const obsolete=dialog.querySelector('.dv-sound-disclaimer');if(obsolete)obsolete.hidden=true;
  const legacyPerm=[...dialog.querySelectorAll('.dv-sound-setting')].find(n=>n.querySelector('strong')?.textContent==='Permiso de notificaciones');if(legacyPerm)legacyPerm.hidden=true;
  const region=el('section');region.className='dv-order-notify-settings';dialog.append(region);active=region;
  const round=epoch;
  const findPush=()=>[...(legacyPanel()?.querySelectorAll('button')||[])].find(b=>['Activar notificaciones de Android','Desactivar notificaciones'].includes(b.textContent.trim()));
  const push=el('button');push.type='button';push.className='dv-sound-request';
  const help=el('small','En la APK podés permitir los avisos de Android. La configuración del teléfono siempre se respeta.');
  region.append(el('h3','Avisos del pedido'),help,push);
  region.sync=()=>{const x=findPush();push.hidden=!x;const text=x?.textContent.trim();if(text&&push.textContent!==text)push.textContent=text;if(x&&push.disabled!==x.disabled)push.disabled=x.disabled;};region.sync();
  push.addEventListener('click',()=>findPush()?.click());
  region.append(el('p','Avisos fijos: aceptado, rechazado, recogido y repartidor afuera.'));
  const g=el('fieldset'),legend=el('legend','Avisos opcionales');g.append(legend);region.append(g);
  const status=el('p');status.setAttribute('role','status');region.append(status);
  const retry=el('button','Volver a cargar');retry.type='button';retry.hidden=true;region.append(retry);
  const state={value:null,busy:false};const controls=new Map();
  function render(){for(const [k,n] of controls){n.checked=state.value?.[k]===true;n.disabled=state.busy||!state.value;}}
  function valid(p){return p&&opts.every(([k])=>typeof p[k]==='boolean');}
  async function read(){
   if(state.busy||epoch!==round)return;
   state.busy=true;retry.hidden=true;status.textContent='Cargando…';render();
   try{const r=await original(path,{headers:new Headers(headers),credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error();
    const p=await r.json();if(!valid(p))throw Error();if(round!==epoch||!region.isConnected)return;state.value=p;status.textContent='';
   }catch{if(round===epoch&&region.isConnected){status.textContent='No se pudieron cargar tus preferencias.';retry.hidden=false;}}
   finally{state.busy=false;render();}
  }
  for(const [k,title] of opts){const label=el('label');const input=el('input');input.type='checkbox';label.append(input,document.createTextNode(' '+title));g.append(label);controls.set(k,input);
   input.addEventListener('change',async()=>{
    if(state.busy||!state.value||round!==epoch)return;const value=input.checked;state.busy=true;render();status.textContent='Guardando…';
    try{const h=new Headers(headers);h.set('Content-Type','application/json');const r=await original(path,{method:'PATCH',headers:h,credentials:'same-origin',cache:'no-store',body:JSON.stringify({[k]:value})});if(!r.ok)throw Error();const p=await r.json();if(!valid(p))throw Error();if(round!==epoch||!region.isConnected)return;state.value=p;status.textContent='Preferencia guardada.';
    }catch{if(round===epoch&&region.isConnected)status.textContent='No se guardó. Probá de nuevo.';}
    finally{state.busy=false;render();}
   });
  }
  const other=el('details'),summary=el('summary','Otros avisos');other.append(summary);
  for(const originalSwitch of (old?.querySelectorAll('label')||[])){const name=originalSwitch.textContent.trim();if(!['Promociones','Novedades'].includes(name))continue;
   const box=el('input');box.type='checkbox';box.checked=originalSwitch.querySelector('input')?.checked===true;
   const label=el('label');label.append(box,document.createTextNode(' '+name));other.append(label);
   box.addEventListener('change',()=>{[...old.querySelectorAll('label')].find(n=>n.textContent.trim()===name)?.querySelector('input')?.click();});
  }
  if(other.children.length>1)region.append(other);
  retry.addEventListener('click',()=>void read());void read();
 }
 function schedule(){if(queued)return;queued=true;requestAnimationFrame(init);}
 new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true});schedule();
})();