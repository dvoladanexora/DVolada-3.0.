const __dvProfileReputation=(()=>{
 const ORIGIN='https://dvolada-qa.dvoladanexora.workers.dev', HOST=new URL(ORIGIN).hostname;
 const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 const bound=(req,env)=>!env.BETA_DB&&!env.DVOLADA_BETA_HOST&&env.DVOLADA_QA_HOST===HOST&&new URL(req.url).origin===ORIGIN;
 const targets={customer:{participant:'customer_id',kinds:['courier','restaurant']},courier:{participant:'courier_id',kinds:['customer']}};
 const columns={customer:'customer_id',courier:'courier_id',restaurant:'restaurant_id'};
 const roles=new Set(Object.keys(columns));
 const recent=`o.status='Entregado' AND o.updated_at>=(SELECT starts_at FROM dv_profile_reputation_pilot WHERE id=1)
  AND o.updated_at>=unixepoch()-86400 AND EXISTS(
  SELECT 1 FROM online_order_events e WHERE e.order_id=o.id AND e.event_kind='status' AND e.to_status='Entregado'
  AND e.created_at>=(SELECT starts_at FROM dv_profile_reputation_pilot WHERE id=1) AND e.created_at>=unixepoch()-86400)`;
 function eligible(subject){
  const review=subject==='restaurant'?'1=1':"o.delivery_method='delivery' AND o.courier_response='accepted' AND o.courier_id IS NOT NULL AND o.courier_id<>o.customer_id";
  return `${review} AND ${recent}
   AND NOT EXISTS(SELECT 1 FROM dv_delivery_ratings_private old WHERE old.order_id=o.id AND old.stars IS NOT NULL AND old.role='${subject==='courier'?'customer':'courier'}' AND '${subject}'<>'restaurant')
   AND NOT EXISTS(SELECT 1 FROM courier_ratings old WHERE old.order_id=o.id AND old.customer_id=o.customer_id AND '${subject}'='courier')`;
 }
 const no=(status,error)=>({status,data:{error}});
 const yes=(data)=>({status:200,data});
 const summary=row=>{
  const count=Number(row?.rating_count)||0;
  return {ratingCount:count,averageStars:count===0?null:Number((Number(row.rating_sum)/count).toFixed(1))};
 };
 async function getScore(db,role,id){
  return summary(await db.prepare('SELECT rating_count,rating_sum FROM dv_profile_reputation_totals WHERE subject_role=? AND subject_id=?').bind(role,id).first());
 }
 async function readJson(req){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return null;
  const reader=req.body?.getReader();if(!reader)return null;
  const dec=new TextDecoder('utf-8',{fatal:true});let length=0,s='';
  try{
   while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>2048){void reader.cancel().catch(()=>{});return null} s+=dec.decode(value,{stream:true})}
   const data=JSON.parse(s+dec.decode());
   return data&&typeof data==='object'&&!Array.isArray(data)?data:null;
  }catch{return null}
 }
 async function readNote(req){
  const data=await readJson(req);
  if(!data||Object.keys(data).some(k=>!['action','note','stars'].includes(k)))return null;
   if(data.action==='skip'&&Object.keys(data).length===1)return {stars:null,note:''};
   if(data.action==='rate'&&Number.isInteger(data.stars)&&data.stars>=1&&data.stars<=5&&(data.note===undefined||typeof data.note==='string'&&data.note.length<=300))
    return {stars:data.stars,note:(data.note||'').trim()};
  return null;
 }
 async function nearestPrompt(db,rater,actor,blocked){
  let found=null;
  const {participant,kinds}=targets[rater];
  for(const subject of kinds){
   const row=await db.prepare(`SELECT o.id,o.order_number,o.updated_at FROM online_orders o
    WHERE o.${participant}=? AND ${eligible(subject)}
    AND NOT EXISTS(SELECT 1 FROM dv_profile_reputation n WHERE n.order_id=o.id AND n.subject_role=?)
    AND NOT(o.id=? AND ?=?) ORDER BY o.updated_at DESC,o.id DESC LIMIT 1`)
    .bind(actor.userId,subject,blocked?.order||'',subject,blocked?.subject||'').first();
   if(row&&(!found||row.updated_at>found.updated_at))found={orderId:row.id,orderNumber:row.order_number,subject,updated_at:row.updated_at};
  }
  if(found)delete found.updated_at;
  return yes({prompt:found});
 }
 async function save(req,db,actor,role,subject,id){
  if(req.headers.get('origin')!==ORIGIN)return no(403,'ORIGIN_FORBIDDEN');
  if(!targets[role].kinds.includes(subject))return no(403,'ROLE_FORBIDDEN');
  const value=await readNote(req);if(!value)return no(400,'INVALID_INPUT');
  const col=targets[role].participant,subjectCol=columns[subject];
  const result=await db.prepare(`INSERT INTO dv_profile_reputation(order_id,subject_role,subject_id,reviewer_id,stars,note)
   SELECT o.id,?,o.${subjectCol},?,?,? FROM online_orders o
   WHERE o.id=? AND o.${col}=? AND ${eligible(subject)}
   ON CONFLICT(order_id,subject_role) DO NOTHING`)
   .bind(subject,actor.userId,value.stars,value.note,id,actor.userId).run();
  if(Number(result.meta.changes)>0)return yes({saved:true});
  const previous=await db.prepare(`SELECT n.stars,n.note FROM dv_profile_reputation n JOIN online_orders o ON o.id=n.order_id
   WHERE n.order_id=? AND n.subject_role=? AND n.reviewer_id=? AND o.${col}=?`).bind(id,subject,actor.userId,actor.userId).first();
  if(previous&&value.stars===previous.stars&&value.note===previous.note)return yes({saved:true,replayed:true});
  return previous?no(409,'RATING_ALREADY_CLOSED'):no(404,'RATING_NOT_AVAILABLE');
 }
 async function ownerContext(req,db,role,actor){
  if(!actor||!UUID.test(actor.userId||'')||actor.googleAdmin)return null;
  if(role!=='restaurant')return role===actor.role&&!actor.staffRestaurantId?{id:actor.userId,name:actor.displayName||''}:null;
  const id=req.headers.get('x-restaurant-id');
  if(!UUID.test(id||'')||actor.role!=='customer'||(actor.staffRestaurantId&&actor.staffRestaurantId!==id))return null;
  const record=await db.prepare(`SELECT r.id,r.name FROM restaurant_memberships m JOIN restaurants r ON r.id=m.restaurant_id
   WHERE m.user_id=? AND m.restaurant_id=? AND m.active=1 AND m.staff_role IN ('owner','manager')`).bind(actor.userId,id).first();
  return record||null;
 }
 async function own(db,role,owner){
  const score=await getScore(db,role,owner.id);
  const {results=[]}=await db.prepare(`SELECT note,created_at FROM dv_profile_reputation WHERE subject_role=? AND subject_id=?
   AND stars IS NOT NULL AND note<>'' ORDER BY created_at DESC,order_id LIMIT 20`).bind(role,owner.id).all();
  return yes({name:owner.name,...score,comments:results.map(({note})=>({text:note}))});
 }
 async function counterpart(db,role,owner,id){
  const col=columns[role];
  const order=await db.prepare(`SELECT customer_id,CASE WHEN courier_response='accepted' THEN courier_id END AS courier_id,restaurant_id FROM online_orders
   WHERE id=? AND ${col}=? AND status NOT IN ('Cancelado','Rechazado')
   AND (?<>'courier' OR courier_response='accepted')`).bind(id,owner.id,role).first();
  if(!order)return no(404,'ORDER_NOT_AVAILABLE');
  const items=await Promise.all(Object.entries(columns).filter(([k,v])=>k!==role&&order[v]).map(async ([k,v])=>[k,await getScore(db,k,order[v])]));
  return yes({ratings:Object.fromEntries(items)});
 }
 async function response(req,env,actor,path,method,respond){
  if(!bound(req,env))return null;
  const m=/^\/api\/v1\/(customer|courier|restaurant)\/(?:profile-reputation(?:\/order\/([0-9a-fA-F-]+))?|(visible-rating)(?:\/(customer|courier|restaurant)\/([0-9a-fA-F-]+))?)$/.exec(path);
  if(!m)return null;
  const [,role,order,rating,subject,id]=m;
  const owner=await ownerContext(req,env.DB,role,actor);
  let r;
  if(!owner)r=no(403,'ROLE_FORBIDDEN');
  else if((id&&!UUID.test(id))||(order&&!UUID.test(order)))r=no(404,'NOT_FOUND');
  else if(rating){
   if(!targets[role])r=no(403,'ROLE_FORBIDDEN');
   else if(method==='GET'&&!subject){
    const url=new URL(req.url);
    const last=url.searchParams.get('last')?.split(':');
    r=await nearestPrompt(env.DB,role,actor,last?.length===2&&roles.has(last[0])&&UUID.test(last[1])?{subject:last[0],order:last[1]}:null);
   } else if(method==='POST'&&subject&&id)r=await save(req,env.DB,actor,role,subject,id.toLowerCase());
   else r=no(405,'METHOD_NOT_ALLOWED');
  }else if(method==='POST'&&role==='courier'&&!order){
   if(req.headers.get('origin')!==ORIGIN)r=no(403,'ORIGIN_FORBIDDEN');
   else {
    const entry=await readJson(req), name=typeof entry?.name==='string'?entry.name.trim().normalize('NFC'):'';
    if(!entry||Object.keys(entry).length!==1||name.length<2||name.length>80||/[\p{Cc}\p{Cf}]/u.test(name))r=no(400,'INVALID_INPUT');
    else {
     const result=await env.DB.prepare("UPDATE users SET display_name=? WHERE id=? AND account_role='courier' AND status='active'").bind(name,owner.id).run();
     r=result.meta.changes===1?yes({name}):no(409,'PROFILE_NOT_AVAILABLE');
    }
   }
  }else r=method!=='GET'?no(405,'METHOD_NOT_ALLOWED'):order?await counterpart(env.DB,role,owner,order.toLowerCase()):await own(env.DB,role,owner);
  const upstream=await respond(req,env,r.status,r.data);
  const safe=new Response(upstream.body,upstream);safe.headers.set('Cache-Control','private, no-store');
  return safe;
 }
 async function publicRestaurant(req,env){
  if(!bound(req,env))return null;
  const m=/^\/api\/v1\/catalog\/restaurants\/([0-9a-fA-F-]+)\/reputation$/.exec(new URL(req.url).pathname);
  if(!m)return null;
  const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(req.method!=='GET')return json({error:'METHOD_NOT_ALLOWED'},405);
  if(!UUID.test(m[1]))return json({error:'NOT_FOUND'},404);
  const row=await env.DB.prepare(`SELECT t.rating_count,t.rating_sum FROM restaurants r LEFT JOIN dv_profile_reputation_totals t
   ON t.subject_role='restaurant' AND t.subject_id=r.id WHERE r.id=?
   AND r.plan IN ('ONLINE','PLUS') AND r.subscription_status='active'`).bind(m[1].toLowerCase()).first();
  return row?json(summary(row)):json({error:'NOT_FOUND'},404);
 }
 return {response,publicRestaurant,bound,nearestPrompt,save,own,counterpart,ownerContext};
})();

const __dvProfileReputationAssets={"rating":"(()=>{\n 'use strict';\n const path=location.pathname;\n const role=path==='/repartidores/'?'courier':path==='/cliente/'||path==='/cliente/cuenta/'?'customer':null;\n if(!role||typeof window.fetch!=='function'||typeof HTMLDialogElement==='undefined')return;\n const real=window.fetch.bind(window), root='/api/v1/'+role, UUID=/^[0-9a-f-]{36}$/i;\n const list=root+'/orders', delivery=/^\\/api\\/v1\\/courier\\/orders\\/[0-9a-f-]{36}\\/deliver$/i;\n const seen=new Set(),closed=new Set();\n let account='',epoch=0,seq=0,inFlight=false,recheck=false,lastInitial=false,modal=null,fresh=null;\n const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x};\n const dismiss=()=>{if(modal){if(modal.open)modal.close();modal.remove();modal=null}};\n function reset(){epoch++;account='';seq=0;lastInitial=false;fresh=null;seen.clear();closed.clear();dismiss()}\n addEventListener('pagehide',reset);\n function display(prompt,headers,current){\n  if(epoch!==current||modal||closed.has(prompt.subject+':'+prompt.orderId))return;\n  const target=({customer:'cliente',courier:'repartidor',restaurant:'restaurante'})[prompt.subject];\n  const d=el('dialog');modal=d;d.className='dv-delivery-rating';d.setAttribute('aria-labelledby','dv-rating-title');\n  const title=el('h2','Calificar '+target);title.id='dv-rating-title';d.append(title);\n  const desc=el('p','Pedido '+prompt.orderNumber+'. La calificación es opcional.');d.append(desc);\n  const group=el('fieldset'),legend=el('legend','Estrellas (1 a 5)');group.append(legend);d.append(group);\n  const radios=el('div');radios.className='dv-rating-stars';group.append(radios);\n  let value=0,saving=false;\n  function update(){\n   send.disabled=saving||!value; skip.disabled=saving; note.disabled=saving;\n   for(const x of radios.querySelectorAll('label'))x.classList.toggle('selected',Number(x.dataset.value)<=value);\n  }\n  for(let i=1;i<=5;i++){\n   const label=el('label');label.dataset.value=i;\n   const r=el('input');r.type='radio';r.name='dv-delivery-rating-stars';r.value=i;r.setAttribute('aria-label',i+' de 5 estrellas');\n   const span=el('span','★');span.setAttribute('aria-hidden','true');label.append(r,span);radios.append(label);\n   label.addEventListener('change',()=>{value=i;update()});\n  }\n  const comment=el('label',role==='customer'?'Comentario (opcional)':'Observación (opcional)');\n  const note=el('textarea');note.maxLength=300;note.rows=3;note.setAttribute('autocomplete','off');comment.append(note);d.append(comment);\n  const hint=el('small','Las estrellas se reflejan en el promedio visible. Solo quien recibe el comentario puede leerlo. No incluyás datos personales.');d.append(hint);\n  const message=el('p');message.setAttribute('role','status');d.append(message);\n  const buttons=el('div');buttons.className='dv-rating-actions';d.append(buttons);\n  const skip=el('button','Omitir'),send=el('button','Enviar calificación');skip.type=send.type='button';buttons.append(skip,send);update();\n  async function record(action){\n   if(saving||epoch!==current)return;\n   if(action==='skip'){closed.add(prompt.subject+':'+prompt.orderId);dismiss()}else{saving=true;update()}\n   try{\n    const requestHeaders=new Headers(headers);requestHeaders.set('Content-Type','application/json');\n    const result=await real(root+'/visible-rating/'+prompt.subject+'/'+encodeURIComponent(prompt.orderId),{method:'POST',credentials:'same-origin',cache:'no-store',headers:requestHeaders,keepalive:true,body:JSON.stringify(action==='skip'?{action}:{action,stars:value,note:note.value.trim()})});\n    if(epoch!==current)return;\n    if(result.ok||result.status===409||result.status===404){closed.add(prompt.subject+':'+prompt.orderId);if(modal===d)dismiss();void check(headers,current,prompt.subject+':'+prompt.orderId);return}\n    throw new Error('unavailable');\n   }catch{if(action==='rate'&&modal===d&&epoch===current){saving=false;update();message.textContent='No se pudo guardar. Probá de nuevo o tocá Omitir.'}}\n  }\n  skip.addEventListener('click',()=>void record('skip'));send.addEventListener('click',()=>void record('rate'));\n  d.addEventListener('cancel',event=>{event.preventDefault();void record('skip')});\n  document.body.append(d);try{d.showModal()}catch{dismiss()}\n }\n async function check(headers,current,last=''){\n  if(epoch!==current||modal)return;\n  if(inFlight){recheck=true;return}\n  inFlight=true;\n  try{\n   const response=await real(root+'/visible-rating'+(last?'?last='+encodeURIComponent(last):''),{headers,cache:'no-store',credentials:'same-origin'});\n   if(!response.ok||epoch!==current)return;\n   const p=(await response.json()).prompt;\n   if(p&&(role==='customer'?['courier','restaurant']:['customer']).includes(p.subject)&&UUID.test(p.orderId||'')&&typeof p.orderNumber==='string'&&p.orderNumber.length<=64)\n    {\n     const later=(count=0)=>{if(epoch!==current||modal)return;\n      if(document.querySelector('dialog[open],[role=\"dialog\"][aria-modal=\"true\"]')){if(count<12)setTimeout(()=>later(count+1),250);return}\n      display(p,headers,current);\n     };setTimeout(later,300);\n    }\n  }catch{}finally{\n   inFlight=false;\n   if(recheck){recheck=false;if(fresh&&!modal)void check(fresh.headers,fresh.current)}\n  }\n }\n window.fetch=function(input,init){\n  let url,method,headers;\n  try{\n   url=new URL(input instanceof Request?input.url:input,location.href);\n   if(url.origin!==location.origin)return real(input,init);\n   if(url.pathname==='/api/v1/auth/logout'||url.pathname===root+'/revoke-sessions'){reset();return real(input,init)}\n   method=String(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();\n   if(!(url.pathname===list&&method==='GET'||role==='courier'&&delivery.test(url.pathname)&&method==='POST'))return real(input,init);\n   const raw=new Headers(init?.headers||(input instanceof Request?input.headers:undefined));headers=new Headers({Accept:'application/json'});\n   if(raw.has('Authorization'))headers.set('Authorization',raw.get('Authorization'));\n   if(raw.has('X-Client-Account'))headers.set('X-Client-Account',raw.get('X-Client-Account'));\n   if(!headers.has('Authorization')&&!headers.has('X-Client-Account'))return real(input,init);\n   const key=(headers.get('Authorization')||'')+'\\n'+(headers.get('X-Client-Account')||'');\n   if(account!==key){reset();account=key}\n  }catch{return real(input,init)}\n  const current=epoch,id=++seq;fresh={headers,current};\n  return real(input,init).then(response=>{\n   if(epoch!==current)return response;\n   if(response.status===401&&id===seq){reset();return response}\n   if(!response.ok)return response;\n   const initial=!lastInitial;if(initial||method==='POST'){lastInitial=true;void check(headers,current)}\n   if(role==='customer')response.clone().json().then(({orders})=>{\n    if(epoch!==current||!Array.isArray(orders))return;\n    let next=false;for(const o of orders)if(o?.status==='Entregado'&&UUID.test(o.id||'')&&!seen.has(o.id)){seen.add(o.id);next=true}\n    if(next&&!initial&&!modal)void check(headers,current)\n   }).catch(()=>{});\n   return response;\n  });\n };\n})();\n","profile":"(()=>{\n 'use strict';\n const path=location.pathname;\n const role=path==='/repartidores/'?'courier':path==='/restaurantes/'?'restaurant':path==='/cliente/'||path==='/cliente/cuenta/'?'customer':null;\n if(!role||!window.fetch)return;\n const root='/api/v1/'+role,real=window.fetch.bind(window);\n const UUID=/^[0-9a-f-]{36}$/i;\n let epoch=0,auth,sequence=0,ownData=null,pending=false,failed=false,selectedOrders=[],restaurantTitles=new Map(),publicScores=new Map(),job=0;\n const el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n};\n const button=(label,action,cls)=>{const b=el('button',label);b.type='button';b.className=cls||'dv-rep-button';b.addEventListener('click',action);return b};\n const next=()=>{if(!job)job=requestAnimationFrame(()=>{job=0;mount()})};\n function reset(){\n  epoch++;auth=undefined;ownData=null;pending=false;failed=false;selectedOrders=[];\n  for(const n of document.querySelectorAll('.dv-reputation'))n.remove();\n  for(const n of document.querySelectorAll('.dv-rep-collapsed'))n.classList.remove('dv-rep-collapsed');\n }\n addEventListener('pagehide',reset);\n function credentials(input,init,url){\n  const h=new Headers(init?.headers||(input instanceof Request?input.headers:undefined));\n  const allowed=new Headers({Accept:'application/json'});\n  for(const k of ['Authorization','X-Client-Account','X-Restaurant-ID'])if(h.has(k))allowed.set(k,h.get(k));\n  if(role==='restaurant'&&!allowed.has('X-Restaurant-ID'))return;\n  if(!allowed.has('Authorization')&&!allowed.has('X-Client-Account')&&!(role==='restaurant'&&allowed.has('X-Restaurant-ID')))return;\n  const signature=['Authorization','X-Client-Account','X-Restaurant-ID'].map(k=>allowed.get(k)||'').join('\\n');\n  if(auth?.signature!==signature){reset();auth={signature,headers:allowed};next()}\n  return allowed;\n }\n window.fetch=function(input,init){\n  let url,method,capture=false,headers;\n  try{\n   url=new URL(input instanceof Request?input.url:input,location.href);\n   if(url.origin!==location.origin)return real(input,init);\n   method=String(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();\n   if(/\\/auth\\/(logout|revoke-sessions)$/.test(url.pathname)){reset();return real(input,init)}\n   if(url.pathname.startsWith(root+'/')){\n    capture=method==='GET'&&url.pathname===root+'/orders';\n    headers=credentials(input,init,url);\n   }\n  }catch{return real(input,init)}\n  const current=epoch,id=headers?++sequence:0;\n  const response=real(input,init);\n  if(headers)response.then(r=>{\n   if(current!==epoch)return;\n   if(r.status===401&&id===sequence){reset();return}\n   if(!r.ok)return;\n   if(method==='PATCH'&&/\\/(profile|account)$/.test(url.pathname)){ownData=null;failed=false;document.querySelectorAll('.dv-reputation-owner').forEach(n=>delete n.dataset.loaded);next()}\n   if(!capture)return;\n   r.clone().json().then(({orders})=>{\n    if(current!==epoch||!Array.isArray(orders))return;\n    const valid=orders.filter(o=>UUID.test(o?.id||'')&&typeof o.orderNumber==='string'&&o.orderNumber.length<=64).slice(0,20);\n    if(JSON.stringify(valid.map(o=>o.id))!==JSON.stringify(selectedOrders.map(o=>o.id))){\n     selectedOrders=valid;\n     const view=document.querySelector('.dv-reputation-owner');if(view&&ownData)refreshPicker(view);\n    }\n   }).catch(()=>{});\n  }).catch(()=>{});\n  if(role==='customer'&&method==='GET'&&url.pathname==='/api/v1/catalog/restaurants')response.then(r=>{\n   if(!r.ok)return;\n   r.clone().json().then(data=>{\n    for(const item of Array.isArray(data?.restaurants)?data.restaurants:[]){if(UUID.test(item?.id||'')&&typeof item.name==='string'){\n     const name=item.name.trim();if(restaurantTitles.has(name)&&restaurantTitles.get(name)!==item.id)restaurantTitles.set(name,null);\n     else restaurantTitles.set(name,item.id);\n    }}\n    next();\n   }).catch(()=>{});\n  }).catch(()=>{});\n  return response;\n };\n function read(suffix=''){\n  if(!auth)return Promise.reject();\n  return real(root+'/profile-reputation'+suffix,{credentials:'same-origin',cache:'no-store',headers:auth.headers}).then(async r=>{if(!r.ok)throw new Error('unavailable');return r.json()});\n }\n function showStars(x){\n  if(!x||!Number.isInteger(x.ratingCount)||x.ratingCount<1||!Number.isFinite(x.averageStars)||x.averageStars<1||x.averageStars>5)return 'Sin calificaciones todavía';\n  return '★ '+x.averageStars.toLocaleString('es-HN',{minimumFractionDigits:1,maximumFractionDigits:1})+' de 5 · '+x.ratingCount+(x.ratingCount===1?' calificación':' calificaciones');\n }\n async function refreshPicker(view){\n  view.querySelector('.dv-rep-picker')?.remove();\n  if(!selectedOrders.length)return;\n  const panel=el('details');panel.className='dv-rep-picker';\n  panel.append(el('summary','Estrellas de las personas de mi pedido'));\n  const select=el('select');select.setAttribute('aria-label','Pedido');\n  for(const order of selectedOrders){const option=el('option',order.orderNumber);option.value=order.id;select.append(option)}\n  const reply=el('p');reply.setAttribute('role','status');\n  const names={customer:'Cliente',courier:'Repartidor',restaurant:'Restaurante'};\n  panel.append(select,button('Ver estrellas',async()=>{\n   if(!UUID.test(select.value))return;\n   const value=select.value,current=epoch;\n   reply.textContent='Consultando…';\n   try{\n    const data=await read('/order/'+value);\n    if(current!==epoch||!view.isConnected||select.value!==value)return;\n    reply.replaceChildren();\n    for(const name of Object.keys(names))if(data.ratings?.[name])reply.append(el('span',names[name]+': '+showStars(data.ratings[name])));\n    if(!reply.childElementCount)reply.textContent='Todavía no hay otra persona asignada a este pedido.';\n   }catch{if(current===epoch&&view.isConnected&&select.value===value)reply.textContent='No hay calificaciones disponibles para este pedido.'}\n  }),reply);\n  view.insertBefore(panel,view.querySelector('.dv-rep-edit'));\n }\n function ownerView(container,type,editing){\n  if(!auth)return;\n  let view=container.querySelector('.dv-reputation-owner');\n  if(!view){view=el('section');view.className='dv-reputation dv-reputation-owner';view.dataset.pending='1';type==='customer'?container.prepend(view):container.append(view)}\n  if(ownData&&!view.dataset.loaded){\n   view.dataset.loaded='1';delete view.dataset.pending;\n   const title=el('h3','Mi perfil');title.tabIndex=-1;\n   view.replaceChildren(title,el('p',ownData.name||'Tu cuenta'));\n   const badge=el('strong',showStars(ownData));badge.className='dv-rep-rating';view.append(badge);\n   const comments=el('details');comments.append(el('summary','Comentarios recibidos · Solo vos'));\n   if(!Array.isArray(ownData.comments)||!ownData.comments.length)comments.append(el('p','Todavía no recibiste comentarios.'));\n   else for(const item of ownData.comments.slice(0,20)){const row=el('blockquote',String(item?.text||'').slice(0,300));comments.append(row)}\n   view.append(comments);\n   if(type==='courier'){\n    const form=el('form');form.className='dv-rep-collapsed';\n    const label=el('label','Nombre visible');\n    const input=el('input');input.value=ownData.name||'';input.maxLength=80;input.minLength=2;input.required=true;label.append(input);\n    const saveButton=el('button','Guardar cambios');saveButton.type='submit';saveButton.className='dv-rep-button';\n    const message=el('p');message.setAttribute('role','status');\n    form.append(label,saveButton,message);view.append(form);\n    form.addEventListener('submit',async e=>{\n     e.preventDefault();\n     const name=input.value.trim(), current=epoch;\n     if(name.length<2||name.length>80||!auth||saveButton.disabled)return;\n     saveButton.disabled=true;message.textContent='Guardando…';\n     try{\n      const h=new Headers(auth.headers);h.set('Content-Type','application/json');\n      const r=await real(root+'/profile-reputation',{method:'POST',credentials:'same-origin',cache:'no-store',headers:h,body:JSON.stringify({name})});\n      if(!r.ok)throw new Error('unavailable');\n      const saved=await r.json();\n      if(current===epoch&&view.isConnected&&typeof saved.name==='string'){\n       ownData.name=saved.name;view.querySelector(':scope > p').textContent=saved.name;message.textContent='Guardado.';\n      }\n     }catch{if(current===epoch&&view.isConnected)message.textContent='No se pudo guardar. Volvé a intentar.'}\n     finally{saveButton.disabled=false}\n    });\n    editing=[form];\n   }\n   if(editing?.length){\n    const edit=button('Editar perfil',()=>{\n     const expanded=edit.getAttribute('aria-expanded')==='true';\n     edit.setAttribute('aria-expanded',String(!expanded));edit.textContent=!expanded?'Cerrar edición':'Editar perfil';\n     for(const item of editing)item.classList.toggle('dv-rep-collapsed',expanded);\n     if(!expanded)editing[0].querySelector('input,select,textarea')?.focus();\n    });\n    edit.classList.add('dv-rep-edit');edit.setAttribute('aria-expanded','false');view.append(edit);\n    for(const item of editing)item.classList.add('dv-rep-collapsed');\n   }\n   refreshPicker(view);\n  }else if(failed&&!view.dataset.failed){\n   view.dataset.failed='1';view.replaceChildren(el('p','No pudimos cargar las calificaciones.'),button('Reintentar',()=>{failed=false;delete view.dataset.failed;next()}));\n  }else if(!ownData&&!pending&&!failed){\n   pending=true;view.textContent='Cargando perfil…';\n   const current=epoch;\n   read().then(data=>{if(current===epoch){ownData=data;next()}}).catch(()=>{if(current===epoch){failed=true;next()}}).finally(()=>{if(current===epoch)pending=false});\n  }\n }\n function publicView(){\n  const card=document.querySelector('.dv-restaurant-profile');\n  const title=card?.querySelector('.dv-rp-name-inline');\n  const id=title&&restaurantTitles.get(title.textContent.trim());\n  if(!id){card?.querySelector('.dv-reputation-public')?.remove();return}\n  let badge=card.querySelector('.dv-reputation-public');\n  if(badge?.dataset.for!==id){badge?.remove();badge=el('p');badge.className='dv-reputation dv-reputation-public';badge.dataset.for=id;title.after(badge)}\n  const stored=publicScores.get(id);\n  if(stored){if(stored.status==='ready'&&badge.dataset.loaded!=='1'){badge.dataset.loaded='1';badge.textContent=showStars(stored.score)}return}\n  if(publicScores.size>=100)publicScores.delete(publicScores.keys().next().value);\n  publicScores.set(id,{status:'pending'});\n  real('/api/v1/catalog/restaurants/'+encodeURIComponent(id)+'/reputation',{cache:'no-store'}).then(async r=>{\n   if(!r.ok)throw new Error('unavailable');publicScores.set(id,{status:'ready',score:await r.json()});next();\n  }).catch(()=>publicScores.set(id,{status:'failed'}));\n }\n function mount(){\n  if(role==='customer'){\n   publicView();\n   const section=document.querySelector('.dv-account-modern .dv-profile-card')||document.querySelector('.dv-profile .dv-profile-card');\n   if(section){\n    const editable=[...section.children].filter(n=>n.matches('.dv-profile-field')&&!n.querySelector('input[type=checkbox]')||n.tagName==='BUTTON'&&/^guardar cambios$/i.test(n.textContent.trim()));\n    ownerView(section,'customer',editable);\n   }\n  }else if(role==='courier'){\n   const settings=document.querySelector('.dv-cs-overlay .dv-cs-panel');if(settings)ownerView(settings,'courier');\n  }else{\n   const heading=[...document.querySelectorAll('h2')].find(n=>n.textContent.trim()==='Perfil del restaurante');\n   const form=heading?.parentElement.querySelector(':scope > form');\n   if(form)ownerView(heading.parentElement,'restaurant',[form,...[...heading.parentElement.children].filter(n=>n!==heading&&n!==form&&!n.classList.contains('dv-reputation')&&n.getAttribute('role')!=='alert')]);\n  }\n }\n function start(){\n  new MutationObserver(next).observe(document.body,{childList:true,subtree:true});\n  next();\n }\n if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});\n})();\n","css":".dv-reputation{box-sizing:border-box;overflow-wrap:anywhere}.dv-reputation-owner{display:grid;gap:.65rem;padding:1rem 1.15rem;margin:.75rem 0;border-radius:1rem;border:1px solid #c187d15e;background:color-mix(in srgb,currentColor 4%,transparent);min-width:0}.dv-reputation h3,.dv-reputation p{margin:0}.dv-reputation .dv-rep-rating,.dv-reputation-public{color:var(--brand-accent,#a854c6);font-weight:750}.dv-reputation details{padding:.45rem 0}.dv-reputation summary{cursor:pointer;min-height:32px}.dv-reputation blockquote{border-inline-start:3px solid #b878ce;margin:.45rem 0;padding:.35rem .65rem;white-space:pre-wrap}.dv-rep-button{border:1px solid #b979d0;background:#803fa0;color:#fff;min-height:44px;padding:.5rem .95rem;border-radius:12px;justify-self:start;font:inherit;font-weight:650;cursor:pointer}.dv-rep-button:focus-visible,.dv-reputation summary:focus-visible{outline:2px solid #ae72cf;outline-offset:3px}.dv-rep-collapsed{display:none!important}.dv-rep-picker select{font-size:16px;min-height:44px;max-width:100%;margin:.25rem .25rem .25rem 0}.dv-rep-picker [role=status]>span{display:block}\n"};

const __dvProfileReputationOverlay=(base)=>({...base, async fetch(req,env,ctx){
 if(!__dvProfileReputation.bound(req,env))return base.fetch(req,env,ctx);
 const p=new URL(req.url).pathname;
 const publicResult=await __dvProfileReputation.publicRestaurant(req,env);
 if(publicResult)return publicResult;
 const files={'/qa-delivery-ratings-20261214.js':'rating','/qa-profile-reputation-20261214.js':'profile','/qa-profile-reputation-20261214.css':'css'};
 const key=Object.hasOwn(files,p)?files[p]:null;
 if(key&&['GET','HEAD'].includes(req.method))return new Response(req.method==='HEAD'?null:__dvProfileReputationAssets[key],{headers:{
   'Content-Type':key==='css'?'text/css; charset=utf-8':'application/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
 }});
 const out=await base.fetch(req,env,ctx);
 if(req.method!=='GET'||!out.ok||!out.headers.get('Content-Type')?.includes('text/html')||
    !['/cliente/','/cliente/cuenta/','/restaurantes/','/repartidores/'].includes(p))return out;
 return new HTMLRewriter().on('head',{element(h){h.prepend('<link rel="stylesheet" href="/qa-profile-reputation-20261214.css"><script src="/qa-profile-reputation-20261214.js"></script>',{html:true})}}).transform(out);
}});
