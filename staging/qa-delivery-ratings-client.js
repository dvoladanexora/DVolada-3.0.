(()=>{
 'use strict';
 const path=location.pathname;
 const role=path==='/repartidores/'?'courier':path==='/cliente/'||path==='/cliente/cuenta/'?'customer':null;
 if(!role||typeof window.fetch!=='function'||typeof HTMLDialogElement==='undefined')return;
 const real=window.fetch.bind(window), root='/api/v1/'+role, UUID=/^[0-9a-f-]{36}$/i;
 const list=root+'/orders', delivery=/^\/api\/v1\/courier\/orders\/[0-9a-f-]{36}\/deliver$/i;
 const seen=new Set(),closed=new Set();
 let account='',epoch=0,seq=0,inFlight=false,recheck=false,lastInitial=false,modal=null,fresh=null;
 const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x};
 const dismiss=()=>{if(modal){if(modal.open)modal.close();modal.remove();modal=null}};
 function reset(){epoch++;account='';seq=0;lastInitial=false;fresh=null;seen.clear();closed.clear();dismiss()}
 addEventListener('pagehide',reset);
 function display(prompt,headers,current){
  if(epoch!==current||modal||closed.has(prompt.orderId))return;
  const target=role==='customer'?'repartidor':'cliente';
  const d=el('dialog');modal=d;d.className='dv-delivery-rating';d.setAttribute('aria-labelledby','dv-rating-title');
  const title=el('h2','Calificar '+target);title.id='dv-rating-title';d.append(title);
  const desc=el('p','Pedido '+prompt.orderNumber+'. La calificación es opcional.');d.append(desc);
  const group=el('fieldset'),legend=el('legend','Estrellas (1 a 5)');group.append(legend);d.append(group);
  const radios=el('div');radios.className='dv-rating-stars';group.append(radios);
  let value=0,saving=false;
  function update(){
   send.disabled=saving||!value; skip.disabled=saving; note.disabled=saving;
   for(const x of radios.querySelectorAll('label'))x.classList.toggle('selected',Number(x.dataset.value)<=value);
  }
  for(let i=1;i<=5;i++){
   const label=el('label');label.dataset.value=i;
   const r=el('input');r.type='radio';r.name='dv-delivery-rating-stars';r.value=i;r.setAttribute('aria-label',i+' de 5 estrellas');
   const span=el('span','★');span.setAttribute('aria-hidden','true');label.append(r,span);radios.append(label);
   label.addEventListener('change',()=>{value=i;update()});
  }
  const comment=el('label',role==='customer'?'Comentario (opcional)':'Observación (opcional)');
  const note=el('textarea');note.maxLength=300;note.rows=3;note.setAttribute('autocomplete','off');comment.append(note);d.append(comment);
  const hint=el('small','No incluyás datos personales.');d.append(hint);
  const message=el('p');message.setAttribute('role','status');d.append(message);
  const buttons=el('div');buttons.className='dv-rating-actions';d.append(buttons);
  const skip=el('button','Omitir'),send=el('button','Enviar calificación');skip.type=send.type='button';buttons.append(skip,send);update();
  async function record(action){
   if(saving||epoch!==current)return;
   if(action==='skip'){closed.add(prompt.orderId);dismiss()}else{saving=true;update()}
   try{
    const requestHeaders=new Headers(headers);requestHeaders.set('Content-Type','application/json');
    const result=await real(root+'/delivery-rating/'+encodeURIComponent(prompt.orderId),{method:'POST',credentials:'same-origin',cache:'no-store',headers:requestHeaders,keepalive:true,body:JSON.stringify(action==='skip'?{action}:{action,stars:value,note:note.value.trim()})});
    if(epoch!==current)return;
    if(result.ok||result.status===409||result.status===404){closed.add(prompt.orderId);if(modal===d)dismiss();return}
    throw new Error('unavailable');
   }catch{if(action==='rate'&&modal===d&&epoch===current){saving=false;update();message.textContent='No se pudo guardar. Probá de nuevo o tocá Omitir.'}}
  }
  skip.addEventListener('click',()=>void record('skip'));send.addEventListener('click',()=>void record('rate'));
  d.addEventListener('cancel',event=>{event.preventDefault();void record('skip')});
  document.body.append(d);try{d.showModal()}catch{dismiss()}
 }
 async function check(headers,current){
  if(epoch!==current||modal)return;
  if(inFlight){recheck=true;return}
  inFlight=true;
  try{
   const response=await real(root+'/delivery-rating',{headers,cache:'no-store',credentials:'same-origin'});
   if(!response.ok||epoch!==current)return;
   const p=(await response.json()).prompt;
   if(p&&UUID.test(p.orderId||'')&&typeof p.orderNumber==='string'&&p.orderNumber.length<=64)
    {
     const later=(count=0)=>{if(epoch!==current||modal)return;
      if(document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]')){if(count<12)setTimeout(()=>later(count+1),250);return}
      display(p,headers,current);
     };setTimeout(later,300);
    }
  }catch{}finally{
   inFlight=false;
   if(recheck){recheck=false;if(fresh&&!modal)void check(fresh.headers,fresh.current)}
  }
 }
 window.fetch=function(input,init){
  let url,method,headers;
  try{
   url=new URL(input instanceof Request?input.url:input,location.href);
   if(url.origin!==location.origin)return real(input,init);
   if(url.pathname==='/api/v1/auth/logout'||url.pathname===root+'/revoke-sessions'){reset();return real(input,init)}
   method=String(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();
   if(!(url.pathname===list&&method==='GET'||role==='courier'&&delivery.test(url.pathname)&&method==='POST'))return real(input,init);
   const raw=new Headers(init?.headers||(input instanceof Request?input.headers:undefined));headers=new Headers({Accept:'application/json'});
   if(raw.has('Authorization'))headers.set('Authorization',raw.get('Authorization'));
   if(raw.has('X-Client-Account'))headers.set('X-Client-Account',raw.get('X-Client-Account'));
   if(!headers.has('Authorization')&&!headers.has('X-Client-Account'))return real(input,init);
   const key=(headers.get('Authorization')||'')+'\n'+(headers.get('X-Client-Account')||'');
   if(account!==key){reset();account=key}
  }catch{return real(input,init)}
  const current=epoch,id=++seq;fresh={headers,current};
  return real(input,init).then(response=>{
   if(epoch!==current)return response;
   if(response.status===401&&id===seq){reset();return response}
   if(!response.ok)return response;
   const initial=!lastInitial;if(initial||method==='POST'){lastInitial=true;void check(headers,current)}
   if(role==='customer')response.clone().json().then(({orders})=>{
    if(epoch!==current||!Array.isArray(orders))return;
    let next=false;for(const o of orders)if(o?.deliveryMethod==='delivery'&&o.status==='Entregado'&&UUID.test(o.id||'')&&!seen.has(o.id)){seen.add(o.id);next=true}
    if(next&&!initial&&!modal)void check(headers,current)
   }).catch(()=>{});
   return response;
  });
 };
})();