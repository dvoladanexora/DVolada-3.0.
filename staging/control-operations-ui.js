(()=>{
 'use strict';
 if(window.__dvOperationsUi)return;window.__dvOperationsUi=true;
 const root='/api/v1/admin/',couriers=root+'courier-email-applications',spots=root+'control/spots/requests';
 const original=window.fetch;let auth=null,panel=null,shell=null,view='couriers',state='pending',generation=0,queue=false,active=false,codeOpen=false;
 const node=(tag,text,attrs={})=>{const e=document.createElement(tag);if(text)e.textContent=text;for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);return e};
 const button=(text,action,secondary=false)=>{const b=node('button',text,{type:'button',class:'dv-ops-button'+(secondary?' secondary':'')});b.onclick=action;return b};
 const phone=n=>/^\+504\d{8}$/.test(n||'')?n.slice(1):null;
 const wa=(n,message,label='Contactar por WhatsApp')=>phone(n)?node('a',label,{href:'https://wa.me/'+phone(n)+'?text='+encodeURIComponent(message),target:'_blank',rel:'noopener noreferrer',class:'dv-ops-button secondary'}):node('span','Teléfono no disponible');
 async function api(path,method='GET',body){
  if(!auth||!document.querySelector('.dvl-admin-shell'))throw Error('Tu sesión de Control terminó. Volvé a ingresar.');
  if(!navigator.onLine)throw Error('Sin conexión. Intentá de nuevo cuando vuelva internet.');
  const r=await original.call(window,path,{method,credentials:'same-origin',cache:'no-store',headers:{...auth,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(r.status===409?'Otra persona modificó la solicitud. Actualizá la lista.':r.status===401||r.status===403?'Volvé a ingresar con tu cuenta autorizada de Control.':r.status===429?'Esperá un momento antes de reintentar.':'No se pudo confirmar la operación. Revisá los datos y reintentá.');
  return data;
 }
 function feedback(text,error=false){const box=panel?.querySelector('[data-ops-status]');if(box){box.textContent=text;box.setAttribute('role',error?'alert':'status')}}
 function invite(data){
  codeOpen=true;const region=node('section','',{class:'dv-ops-invite','aria-label':'Activación del repartidor'});
  const message='Hola, '+data.display_name+'. Tu solicitud de repartidor en Dvolada fue aprobada. Activá tu cuenta en '+location.origin+'/repartidores/?mode=activate con el correo '+data.email+' y este código de un solo uso: '+data.code+'. Vence en 24 horas. No lo compartás.';
  region.append(node('h3','Aprobado: enviá el código por WhatsApp'),node('p','El código vence en 24 horas y solo se puede usar una vez.'));
  const text=node('textarea','',{rows:'5','aria-label':'Mensaje de activación',readonly:''});text.value=message;region.append(text);
  const actions=node('div','',{class:'dv-ops-actions'});
  actions.append(wa(data.phone_e164,message,'Abrir mensaje en WhatsApp'),button('Copiar mensaje',async()=>{try{await navigator.clipboard.writeText(message);feedback('Mensaje copiado.')}catch{text.focus();text.select();feedback('Seleccioná y copiá el mensaje.')}} ,true),button('Ya envié / cerrar código',()=>{codeOpen=false;region.remove();load()},true));
  region.append(actions,node('small','WhatsApp se abre con un borrador. Vos decidís cuándo enviarlo.'));panel.querySelector('[data-ops-list]').prepend(region);region.scrollIntoView({block:'nearest'});text.focus();
 }
 async function decide(row,action,card){
  if(active||codeOpen)return;active=true;card.querySelectorAll('button').forEach(b=>b.disabled=true);feedback('Guardando…');
  try{
   const data=await api(view==='couriers'?couriers+'/'+row.id:spots+'/'+row.id,view==='couriers'?'PATCH':'PATCH',view==='couriers'?{action,revision:row.revision}:{status:action});
   feedback('Cambio guardado.');card.remove();
   if(data.code)invite({...row,...data});else if(action==='accepted'){state='accepted';updateFilters();active=false;await load()}
  }catch(e){feedback(e.message,true);card.querySelectorAll('button').forEach(b=>b.disabled=false)}finally{active=false}
 }
 function item(row){
  const courier=view==='couriers',card=node('article','',{class:'dv-ops-card'}),name=courier?row.display_name:row.business;
  card.append(node('h3',name),node('p',courier?row.email:row.requester),node('p',courier?row.phone_e164:row.phone),node('small',courier?row.zone:[row.city,row.placement].filter(Boolean).join(' · ')));
  if(row.note)card.append(node('p',row.note));
  const actions=node('div','',{class:'dv-ops-actions'});card.append(actions);
  if(state==='pending'){
   actions.append(button(courier?'Aprobar y generar código':'Aceptar solicitud',()=>decide(row,courier?'approve':'accepted',card)),button('Rechazar',()=>{if(confirm('¿Rechazar esta solicitud?'))decide(row,courier?'reject':'declined',card)},true));
  }
  if(courier&&state==='approved')actions.append(button('Renovar código',()=>{if(confirm('El código anterior dejará de funcionar. ¿Generar uno nuevo?'))decide(row,'reissue',card)},true));
  const contact=courier?row.phone_e164:row.phone;
  actions.append(wa(contact,'Hola, '+(courier?row.display_name:row.requester)+'. Te escribimos de Dvolada por tu solicitud '+(courier?'de repartidor.':'de publicidad para '+row.business+'. ¿Podés enviarnos las imágenes del anuncio?')));
  if(!courier&&state==='accepted'){
   if(row.published_spot_id)card.append(node('small','Imagen ya agregada · '+(row.published_spot_active?'activo':'pausado')+'. Podés editarla desde Spots publicitarios.'));
   else{const add=button('Añadir imagen y publicar',()=>editor(row));add.dataset.opsPublish=row.id;actions.append(add)}
  }
  return card;
 }
 function updateFilters(){const select=panel?.querySelector('[data-ops-filter]');if(!select)return;select.replaceChildren();for(const [v,label]of view==='couriers'?[['pending','Pendientes'],['approved','Por activar'],['active','Activadas'],['rejected','Rechazadas']]:[['pending','Pendientes'],['accepted','Aceptadas'],['declined','Rechazadas']])select.append(node('option',label,{value:v}));select.value=state;panel.querySelectorAll('[data-ops-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.opsTab===view)))}
 async function load(before=null){
  if(!panel||active||codeOpen)return;const g=++generation;const list=panel.querySelector('[data-ops-list]'),more=panel.querySelector('[data-ops-more]');if(!before)list.replaceChildren();more.hidden=true;feedback('Cargando solicitudes…');
  try{const data=await api((view==='couriers'?couriers:spots)+'?'+new URLSearchParams({status:state,...(before?{before}:{})}));if(g!==generation||!panel?.isConnected)return;
   const rows=view==='couriers'?data.applications:data.requests;if(!Array.isArray(rows))throw Error('No se pudo cargar esta lista.');rows.forEach(row=>list.append(item(row)));feedback(rows.length?'':'No hay solicitudes en este estado.');more.hidden=!data.next;more.onclick=()=>load(data.next);
  }catch(e){if(g===generation)feedback(e.message,true)}
 }
 const localDate=t=>new Date(t-21600000).toISOString().slice(0,16);
 async function imageData(file){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('Elegí una imagen JPG, PNG o WebP de hasta 10 MB.');
  const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();if(!image.width||!image.height)throw Error('La imagen no se pudo leer.');const scale=Math.min(1,960/Math.max(image.width,image.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
   for(const quality of [.85,.7,.55,.4,.25]){const data=canvas.toDataURL('image/webp',quality);if(!data.startsWith('data:image/webp;base64,'))throw Error('Este navegador no pudo preparar la imagen.');if(data.split(',')[1].length<=163840)return data}throw Error('La imagen sigue siendo muy grande. Elegí una más pequeña.');
  }finally{URL.revokeObjectURL(url)}
 }
 function editor(row){
  if(document.querySelector('.dv-ops-editor'))return;
  const dialog=node('dialog','',{class:'dv-ops-editor','aria-labelledby':'dv-ops-editor-title'}),form=node('form','',{class:'dv-ops-form'}),title=node('h2','Preparar anuncio con imagen',{id:'dv-ops-editor-title'});form.append(title,node('p','Revisá la imagen, fechas y ubicación antes de publicarlo.'));
  function field(label,name,type,value,attrs={}){const l=node('label',label),input=node('input','',{name,type,...attrs});if(value!=null)input.value=value;l.append(input);form.append(l);return input}
  field('Anunciante','advertiser','text',row.business,{required:'',maxlength:'120'});field('Título del anuncio','title','text',row.business,{required:'',maxlength:'120'});
  const file=field('Imagen del anuncio','image','file',null,{accept:'image/png,image/jpeg,image/webp',required:''}),preview=node('img','',{alt:'Vista previa del anuncio',hidden:''});form.append(preview);
  const label=node('label','Dónde se verá'),placement=node('select','',{name:'placement'});for(const [v,l]of [['carousel','Carrusel principal'],['feed','Entre productos'],['restaurants','Restaurantes']])placement.append(node('option',l,{value:v}));label.append(placement);form.append(label);
  field('Publicar desde (Honduras)','start','datetime-local',localDate(Date.now()),{required:''});field('Mostrar hasta (Honduras)','end','datetime-local',localDate(Date.now()+7*86400000),{required:''});field('Segundos por aparición','duration','number','5',{min:'5',max:'30',required:''});field('Enlace del anuncio (opcional)','link','url','',{maxlength:'400'});field('Precio acordado (L)','price','number','0',{min:'0',max:'1000000',step:'.01',required:''});
  const status=node('p','',{role:'status'}),actions=node('div','',{class:'dv-ops-actions'}),submit=node('button','Guardar y publicar anuncio',{type:'submit',class:'dv-ops-button'});let image=null,reading=0,saving=false;
  const close=button('Cancelar',()=>dialog.close(),true);actions.append(submit,close);form.append(status,actions);dialog.append(form);document.body.append(dialog);
  dialog.onclose=()=>{reading++;dialog.remove()};dialog.oncancel=e=>{if(saving)e.preventDefault()};
  file.onchange=async()=>{const seq=++reading;image=null;preview.hidden=true;submit.disabled=true;status.textContent='Preparando imagen…';try{const data=await imageData(file.files[0]);if(seq!==reading)return;image=data.split(',')[1];preview.src=data;preview.hidden=false;status.textContent='Imagen lista para publicar.'}catch(e){if(seq===reading)status.textContent=e.message}finally{if(seq===reading)submit.disabled=!image}};
  form.onsubmit=async e=>{e.preventDefault();if(saving||!image)return;saving=true;submit.disabled=true;close.disabled=true;status.textContent='Publicando…';const values=Object.fromEntries(new FormData(form));
   try{const published=await api(root+'control/spot-requests/'+encodeURIComponent(row.id)+'/publish','POST',{advertiser:values.advertiser.trim(),title:values.title.trim(),placement:values.placement,startsAt:Math.floor(Date.parse(values.start+'-06:00')/1000),endsAt:Math.floor(Date.parse(values.end+'-06:00')/1000),durationSeconds:Number(values.duration),link:values.link,priceMinor:Math.round(Number(values.price)*100),paidMinor:0,imageBase64:image});dialog.close();row.published_spot_id=published.id;row.published_spot_active=published.active;for(const b of panel.querySelectorAll('[data-ops-publish]'))if(b.dataset.opsPublish===row.id){b.disabled=true;b.textContent='Imagen ya publicada'}feedback(published.active===0?'Anuncio guardado. Está pausado; podés activarlo desde Spots publicitarios.':'Anuncio guardado y activo. Se mostrará durante las fechas configuradas.');
   }catch(e){status.textContent=e.message;status.setAttribute('role','alert')}finally{saving=false;submit.disabled=false;close.disabled=false}
  };
  dialog.showModal();
 }
 function mount(){
  const current=document.querySelector('.dvl-admin-shell');if(!current){if(shell){generation++;panel?.remove();panel=null;shell=null;auth=null;codeOpen=false;document.querySelector('.dv-ops-editor')?.remove()}return}
  if(!auth||panel?.isConnected)return;shell=current;
  panel=node('section','',{class:'dv-ops-hub','aria-label':'Solicitudes y publicidad'});panel.append(node('h2','Solicitudes y publicidad'),node('p','Revisá solicitudes, enviá códigos y prepará los anuncios desde aquí.'));
  const actions=node('div','',{class:'dv-ops-actions'});
  for(const [v,l]of [['couriers','Repartidores'],['spots','Publicidad']]){const b=button(l,()=>{if(active||codeOpen){feedback('Cerrá primero el código de activación.');return}view=v;state='pending';updateFilters();load()});b.dataset.opsTab=v;actions.append(b)}
  const filter=node('select','',{'aria-label':'Filtrar solicitudes','data-ops-filter':''});filter.onchange=()=>{if(codeOpen||active){filter.value=state;return}state=filter.value;load()};const refresh=button('Actualizar solicitudes',()=>load(),true);actions.append(filter,refresh);const info=node('p','',{role:'status','data-ops-status':''}),list=node('div','',{'data-ops-list':'',class:'dv-ops-list'}),more=button('Ver más solicitudes',()=>{},true);more.dataset.opsMore='';more.hidden=true;panel.append(actions,info,list,more);
  // A collapsed hub keeps Control uncluttered; lists load only when opened.
  const details=node('details','',{class:'dv-ops-access'}),summary=node('summary','Revisar solicitudes y publicar anuncios');details.append(summary,panel);(current.querySelector('main.dvl-main')||current).prepend(details);panel=details.querySelector('.dv-ops-hub');details.ontoggle=()=>{if(details.open&&!list.childElementCount&&!codeOpen)load()};updateFilters();
 }
 window.fetch=async function(input,init){const r=await original.call(this,input,init);try{const u=new URL(input instanceof Request?input.url:input,location.href);if(u.origin===location.origin&&u.pathname.startsWith(root)&&r.ok){const h=new Headers(init?.headers||(input instanceof Request?input.headers:undefined));if(h.get('X-Dvolada-Admin')==='1'){auth={'X-Dvolada-Admin':'1'};if(h.has('Authorization'))auth.Authorization=h.get('Authorization');mount()}}if(u.pathname==='/api/v1/auth/logout'){auth=null;generation++;panel?.closest('.dv-ops-access')?.remove();panel=null;shell=null}}catch{}return r};
 new MutationObserver(()=>{if(queue)return;queue=true;requestAnimationFrame(()=>{queue=false;mount()})}).observe(document.documentElement,{subtree:true,childList:true});mount();
})();
