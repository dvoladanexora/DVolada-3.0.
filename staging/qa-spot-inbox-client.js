(()=>{'use strict';
 const main='/api/v1/spot-requests', admin='/api/v1/admin/control/spots/requests', origin=location.origin;
 const expected='https://dvolada-qa.dvoladanexora.workers.dev';if(origin!==expected)return;
 const mode=document.currentScript?.dataset.mode;
 function node(tag,text,attrs={}){const e=document.createElement(tag);if(text)e.textContent=text;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e}
 const placements=['advice','carousel','compact','all'];
 if(mode==='public'){
  const states=new WeakMap();
  function setup(form){
   if(states.has(form))return states.get(form);
   const actions=form.querySelector('.dv-ad-modal-actions'),submit=actions?.querySelector('button[type=submit]');
   const controls=form.querySelectorAll('.dv-ad-form-grid input'),details=form.querySelector('.dv-ad-form-grid textarea'),type=form.querySelector('.dv-ad-form-grid select'),consent=form.querySelector('.dv-ad-consent input[type=checkbox]');
   if(!submit||controls.length!==4||!type||type.options.length!==4||!details||!consent)return null;
   const notice=node('p','',{class:'dv-ad-feedback',role:'status',hidden:''});
   form.insertBefore(notice,actions);
   consent.required=true; controls[2].required=true;
   const s={actions,submit,controls,details,type,consent,notice,requestId:null,pending:false,complete:false};states.set(form,s);
   form.addEventListener('input',()=>{if(!s.pending&&!s.complete)s.requestId=null});
   return s;
  }
  function rename(form,s){
   if(!s.pending&&!s.complete&&s.submit.textContent!=='Enviar solicitud')s.submit.textContent='Enviar solicitud';
   for(const b of s.actions.querySelectorAll('button:not([type=submit])')){b.hidden=true;b.style.display='none'}
   for(const e of form.querySelectorAll('.dv-ad-recipient,.dv-ad-copy-text,.dv-ad-feedback:not([data-dv-spot-status])'))if(e!==s.notice){e.hidden=true;e.style.display='none'}
   if(form.querySelector('.dv-ad-privacy')?.textContent!=='Dvolada guardará estos datos para revisar tu solicitud y contactarte. Enviarla no genera cobro ni reserva de espacio.'){
    const p=form.querySelector('.dv-ad-privacy');if(p)p.textContent='Dvolada guardará estos datos para revisar tu solicitud y contactarte. Enviarla no genera cobro ni reserva de espacio.';
   }
   const desc=form.closest('.dv-ad-modal')?.querySelector('#dv-ad-form-desc');
   if(desc&&desc.textContent!=='Contanos sobre tu negocio. Revisaremos la solicitud y te contactaremos al número que dejés.')desc.textContent='Contanos sobre tu negocio. Revisaremos la solicitud y te contactaremos al número que dejés.';
  }
  function inspect(){const form=document.querySelector('.dv-ad-modal form');if(!form)return;const s=setup(form);if(s)rename(form,s);}
  document.addEventListener('submit',async event=>{
   const form=event.target;
   if(!form.matches?.('.dv-ad-modal form'))return;
   event.preventDefault();event.stopImmediatePropagation();
   const s=setup(form);if(!s||s.pending||s.complete)return;
   const [name,business,phone,city]=[...s.controls].map(e=>e.value.trim());
   const message=text=>{s.notice.textContent=text;s.notice.hidden=false;};
   if(name.length<2||business.length<2||!s.consent.checked){message('Completá tu nombre, negocio y autorizá el contacto.');return}
   if(!/^(?:\+?504)?[0-9]{8}$/.test(phone.replace(/[ ()-]/g,''))){message('Ingresá un teléfono de Honduras de 8 dígitos.');s.controls[2].focus();return}
   if(!navigator.onLine){message('No hay conexión. Mantené el formulario abierto e intentá de nuevo.');return}
   s.pending=true;s.notice.hidden=true;s.submit.disabled=true;s.submit.textContent='Enviando…';
   try{
    s.requestId??=crypto.randomUUID();
    const res=await fetch(main,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:s.requestId,name,business,phone,city,placement:placements[s.type.selectedIndex],note:s.details.value,consent:s.consent.checked})});
    const payload=await res.json().catch(()=>null);
    if(!res.ok||!payload?.received){message(res.status===429?'Esperá un momento antes de volver a enviar.':'No se pudo enviar. Revisá los datos e intentá de nuevo.');return}
    s.complete=true;
    for(const item of [...s.controls,s.consent,s.type,s.details])item.disabled=true;
    s.actions.hidden=true;s.actions.style.display='none';
    message('Solicitud recibida. El equipo de Dvolada la revisará y te contactará al número que dejaste para coordinar el anuncio y pedirte las imágenes.');
    s.notice.tabIndex=-1;s.notice.focus();
   }catch{message('No se confirmó el envío. Revisá la conexión e intentá de nuevo.')}
   finally{s.pending=false;if(!s.complete){s.submit.disabled=false;s.submit.textContent='Enviar solicitud';}}
  },true);
  let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;inspect()})}).observe(document.documentElement,{subtree:true,childList:true});inspect();
 }
 if(mode==='control'){
  const raw=window.fetch;let approvedHeaders=null,panel=null,oldHeading=null,generation=0;
  function sync(){
   const heading=[...document.querySelectorAll('h2')].find(h=>h.textContent.trim()==='Spots publicitarios');
   if(!heading){if(panel){panel.remove();panel=null;oldHeading=null;approvedHeaders=null;generation++}return}
   if(!approvedHeaders||heading===oldHeading&&panel?.isConnected)return;
   panel?.remove();oldHeading=heading;
   panel=node('section','',{class:'dvl-panel dvl-stack','aria-label':'Solicitudes de spots'});
   panel.append(node('h3','Solicitudes de spots'));
   const controls=node('div','',{class:'dvl-inline'}),pick=node('select','',{'aria-label':'Estado de la solicitud'}),load=node('button','Ver solicitudes',{type:'button',class:'dvl-action secondary'});
   for(const [v,label] of [['pending','Pendientes'],['accepted','Aceptadas'],['declined','Rechazadas']])pick.append(node('option',label,{value:v}));
   const info=node('p','',{role:'status'}),list=node('div','',{class:'dvl-stack'});controls.append(pick,load);panel.append(controls,info,list);
   (heading.closest('.dvl-admin-section-heading')||heading).after(panel);
   const names={advice:'Asesoría',carousel:'Carrusel',compact:'Compacto',all:'Todos los espacios'};
   const ask=async(path,options)=>fetch(path,{cache:'no-store',credentials:'same-origin',...options,headers:{...approvedHeaders,...options?.headers}});
   let cursor=null;
   const more=node('button','Ver más',{type:'button',class:'dvl-action secondary',hidden:''}); panel.append(more);
   async function refresh(append=false){
    if(!approvedHeaders||!panel?.isConnected)return;
    const g=++generation;load.disabled=true;more.hidden=true;if(!append){cursor=null;list.replaceChildren()};info.textContent='Cargando…';
    try{
     const r=await ask(admin+'?status='+encodeURIComponent(pick.value)+(append&&cursor?'&before='+encodeURIComponent(cursor):''));if(!r.ok)throw Error();
     const data=await r.json();if(g!==generation||!panel?.isConnected)return;
     info.textContent=!data.requests.length?'No hay solicitudes en este estado.':''; cursor=data.next;more.hidden=!cursor;
     for(const row of data.requests){
      const item=node('article','',{class:'dvl-panel dvl-stack'});
      item.append(node('strong',row.business),node('span',row.requester+' · '+row.phone),node('small',[row.city,names[row.placement]].filter(Boolean).join(' · ')));
      if(row.note)item.append(node('p',row.note));
      const bar=node('div','',{class:'dvl-inline'});item.append(bar);
      if(row.status==='pending')for(const [status,label] of [['accepted','Aceptar solicitud'],['declined','Rechazar']]){
       const b=node('button',label,{type:'button',class:status==='accepted'?'dvl-action':'dvl-action secondary'});bar.append(b);
       b.addEventListener('click',async()=>{b.disabled=true;try{const res=await ask(admin+'/'+encodeURIComponent(row.id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status})});if(!res.ok)throw Error();if(status==='accepted')pick.value='accepted';await refresh()}catch{if(g===generation)info.textContent='No se pudo guardar el cambio. Actualizá la lista.';b.disabled=false}});
      }
      if(row.status==='accepted'&&/^\+504[0-9]{8}$/.test(row.phone)){
       const copy='Hola, '+row.requester+'. Te escribimos de Dvolada por la solicitud de publicidad de '+row.business+'. ¿Podés enviarnos las fotos o el arte del anuncio para revisar los detalles del spot?';
       bar.append(node('a','Contactar por WhatsApp',{class:'dvl-action secondary',href:'https://wa.me/'+row.phone.slice(1)+'?text='+encodeURIComponent(copy),target:'_blank',rel:'noopener noreferrer'}));
      }
      list.append(item);
     }
    }catch{if(g===generation)info.textContent='No se pudieron cargar las solicitudes.'}finally{if(g===generation)load.disabled=false}
   }
   load.addEventListener('click',()=>refresh());pick.addEventListener('change',()=>refresh());more.addEventListener('click',()=>refresh(true));
  }
  window.fetch=async function(input,init){const response=await raw.call(this,input,init);try{
   const url=new URL(input instanceof Request?input.url:input,location.href);
   if(url.origin===origin&&url.pathname==='/api/v1/admin/control/spots'&&String(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase()==='GET'){
    if(!response.ok){approvedHeaders=null;panel?.remove();panel=null;oldHeading=null;generation++;return response}
    const received=new Headers(init?.headers||(input instanceof Request?input.headers:undefined));approvedHeaders={};
    for(const k of ['Authorization','X-Dvolada-Admin'])if(received.has(k))approvedHeaders[k]=received.get(k);
    sync();
   }
  }catch{}return response};
  let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;sync()})}).observe(document.documentElement,{subtree:true,childList:true});
 }
})();