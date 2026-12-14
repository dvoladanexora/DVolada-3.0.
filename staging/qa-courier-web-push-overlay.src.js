var __dvCourierWebPush=(()=>{
const {qaPushAppId,qaPushAlias}=(()=>{
/** Authentication, CORS, validation and error responses for the Dvolada API. */
const uuidRE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const encoder=new TextEncoder();
class ApiError extends Error {
  constructor(status,code,message=code){super(message);this.name='ApiError';this.status=status;this.code=code}
}
function requireUuid(value,field='id'){
  if(typeof value!=='string'||!uuidRE.test(value))throw new ApiError(400,'INVALID_ID',`Invalid ${field}`);
  return value.toLowerCase();
}


const qaOrigin = 'https://dvolada-qa.dvoladanexora.workers.dev';
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;


function qaPushAppId(request, env) {
 const id = env.QA_ONESIGNAL_APP_ID;
 if (new URL(request.url).origin !== qaOrigin || env.QA_ONESIGNAL_ORIGIN !== qaOrigin ||
     env.QA_ONESIGNAL_IDENTITY_VERIFIED !== 'true' || !uuid.test(id || '') ||
     !env.QA_ONESIGNAL_SIGNING_KEY?.includes('-----BEGIN PRIVATE KEY-----')) return null;
 return id;
}

const base64url = bytes => btoa(String.fromCharCode(...bytes))
 .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encodeJson = value => base64url(encoder.encode(JSON.stringify(value)));

function qaPushAlias(role, id) {
 if (!['customer','restaurant','courier'].includes(role)) throw new Error('Invalid push audience');
 return 'dvolada-qa:' + role + ':' + requireUuid(id);
}


return {qaPushAppId,qaPushAlias};
})();
const sendOrderPush=(()=>{
// Server-only OneSignal sending helper. No user-controlled audience or public route.
// Call only from authenticated, validated order transitions AFTER linking subscriptions
// to the order's customer, restaurant staff, and courier on the trusted backend.
const DESTINATION='https://api.onesignal.com/notifications';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ALLOWED_KINDS=new Set(['order_created','order_accepted','order_preparing',
 'order_ready','courier_assigned','order_collected','order_on_the_way','order_arrived',
 'order_delivered','order_cancelled']);

const QA_WEB_ENTRY=Object.freeze({customer:'/cliente/cuenta/',restaurant:'/restaurantes/',courier:'/repartidores/'});

async function eventKey(orderId, kind, eventId){
 const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',
  new TextEncoder().encode('dvolada:push:'+orderId+':'+kind+':'+(eventId??''))));
 digest[6]=(digest[6]&0x0f)|0x40;
 digest[8]=(digest[8]&0x3f)|0x80;
 const hex=Array.from(digest.slice(0,16),byte=>byte.toString(16).padStart(2,'0')).join('');
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

async function sendOrderPush(env,{subscriptionIds,externalIds,role,eventId,kind,orderNumber,orderId,fetcher=fetch}={}){
 if(env.PUSH_NOTIFICATIONS_ENABLED!=='true')return {sent:false,reason:'disabled'};
 if(!env.ONESIGNAL_APP_ID||!env.ONESIGNAL_REST_API_KEY)return {sent:false,reason:'unconfigured'};
 if(!UUID.test(env.ONESIGNAL_APP_ID))throw new Error('Invalid OneSignal app configuration');
 if(!ALLOWED_KINDS.has(kind)||!UUID.test(orderId)||typeof orderNumber!=='string'||
   !/^[\p{L}\p{N} #_-]{1,32}$/u.test(orderNumber))throw new Error('Invalid event');
 const useAlias=externalIds!==undefined;
 if(useAlias&&subscriptionIds!==undefined)throw new Error('Exactly one audience is allowed');
 if(useAlias&&!Object.hasOwn(QA_WEB_ENTRY,role))throw new Error('Invalid push role');
 const prefix='dvolada-qa:'+role+':';
 const values=useAlias?externalIds:subscriptionIds;
 if(!Array.isArray(values)||!values.length||values.length>25||
   values.some(id=>typeof id!=='string'||!(useAlias?id.startsWith(prefix)&&UUID.test(id.slice(prefix.length)):UUID.test(id))))
  throw new Error('Invalid authorized subscriptions');
 if(useAlias&&(!Number.isSafeInteger(eventId)||eventId<1))throw new Error('Invalid event ID');
 const ids=[...new Set(values)];
 const audience=useAlias?{include_aliases:{external_id:ids}}:{include_subscription_ids:ids};
 const titles={
  order_created:'Nuevo pedido en Dvolada',
  order_accepted:'¡Tu pedido fue aceptado!',
  order_preparing:'Tu pedido está en preparación',
  order_ready:'Tu pedido está listo',
  courier_assigned:'Nueva solicitud de entrega',
  order_collected:'El pedido fue recogido',
  order_on_the_way:'¡Tu pedido va en camino!',
  order_arrived:'Tu repartidor llegó',
  order_delivered:'Pedido entregado',
  order_cancelled:'Actualización de pedido'
 };
 const response=await fetcher(DESTINATION,{
  method:'POST',headers:{Authorization:'Key '+env.ONESIGNAL_REST_API_KEY,
   'Content-Type':'application/json'},
  body:JSON.stringify({
   app_id:env.ONESIGNAL_APP_ID,
   ...audience,
   idempotency_key:await eventKey(orderId,kind,eventId),
   target_channel:'push',
   ...(env.QA_ANDROID_ORDER_PUSH==='true'?{isAndroid:true,existing_android_channel_id:'dvolada-orders-v1',android_visibility:0,priority:10}:{}),
   ...(env.QA_COURIER_WEB_PUSH==='true'&&env.QA_ANDROID_ORDER_PUSH==='true'&&useAlias&&role==='courier'&&kind==='courier_assigned'?{isAnyWeb:true}:{}),
   headings:{en:titles[kind],es:titles[kind]},
   contents:{en:'Open Dvolada to check your order.',es:useAlias?'Abrí Dvolada para consultar el estado.':'Pedido '+orderNumber+'. Consultá su estado en Dvolada.'},
   data:useAlias?{type:kind}:{type:kind,orderId},
   ...(useAlias?{web_url:'https://dvolada-qa.dvoladanexora.workers.dev'+QA_WEB_ENTRY[role]}:{}),
   ttl:3600
  })
 });
 if(!response.ok){
  // Do not log response bodies or authorization headers; avoid leaking provider details.
  return {sent:false,reason:'provider-error',status:response.status};
 }
 const result=await response.json().catch(()=>({}));
 return {sent:Boolean(result.id),reason:result.id?'accepted':'provider-rejected'};
}

return sendOrderPush;
})();
const {drainQaOrderPush,qaOrderPushConfigured}=(()=>{

const qaUrl = 'https://dvolada-qa.dvoladanexora.workers.dev/';
function qaOrderPushConfigured(env) {
 return !env.BETA_DB && !env.DVOLADA_BETA_HOST && env.DVOLADA_QA_HOST === new URL(qaUrl).hostname && env.QA_ORDER_PUSH_ENABLED === 'true' && Boolean(env.QA_ONESIGNAL_REST_API_KEY) &&
  Boolean(qaPushAppId(new Request(qaUrl), env));
}

async function qaPushAudience(db, job) {
 const order = await db.prepare(`SELECT o.customer_id,o.courier_id,o.courier_response,o.restaurant_id,
   o.order_number,o.id,o.status,e.created_at
   FROM online_order_events e JOIN online_orders o ON o.id=e.order_id WHERE e.id=?`)
  .bind(job.event_id).first();
 if (!order || order.created_at < Math.floor(Date.now()/1000)-3600) return null;
 let rows;
 if (job.audience === 'restaurant') {
  rows = await db.prepare(`SELECT DISTINCT u.id FROM restaurant_memberships m JOIN users u ON u.id=m.user_id
   JOIN restaurants r ON r.id=m.restaurant_id
   WHERE m.restaurant_id=? AND m.active=1 AND u.status='active' AND r.subscription_status='active'
   AND m.staff_role IN ('owner','manager','kitchen') ORDER BY u.id LIMIT 25`).bind(order.restaurant_id).all();
 } else if (job.audience === 'courier' && order.courier_response === 'offered' &&
   ['Aceptado','Preparando','Listo'].includes(order.status)) {
  rows = await db.prepare(`SELECT u.id FROM online_order_events e JOIN order_assignments a
   ON a.order_id=e.order_id AND a.expected_version+1=e.version
   JOIN courier_profiles c ON c.user_id=a.courier_id AND c.active=1
   JOIN users u ON u.id=c.user_id AND u.status='active'
   WHERE e.id=? AND a.courier_id=?`).bind(job.event_id,order.courier_id).all();
 } else if (job.audience === 'customer') {
  rows = await db.prepare("SELECT id FROM users WHERE id=? AND status='active'").bind(order.customer_id).all();
 }
 const externalIds = (rows?.results ?? []).map(row => qaPushAlias(job.audience, row.id));
 return externalIds.length ? {externalIds,role:job.audience,orderId:order.id,orderNumber:order.order_number} : null;
}

async function drainQaOrderPush(env, fetcher=fetch) {
 if (!qaOrderPushConfigured(env)) return;
 for (let i=0;i<8;i++) {
  const job = await env.DB.prepare(`UPDATE order_push_outbox
   SET available_at=unixepoch()+120,attempts=attempts+1
   WHERE event_id=(SELECT event_id FROM order_push_outbox WHERE finished_at IS NULL
    AND available_at<=unixepoch() ORDER BY event_id LIMIT 1)
   RETURNING event_id,kind,audience,attempts`).first();
  if (!job) return;
  const target = await qaPushAudience(env.DB, job);
  let outcome = target ? 'failed' : 'skipped';
  if (target) {
   try {
    const result = await sendOrderPush({
     PUSH_NOTIFICATIONS_ENABLED:'true', ONESIGNAL_APP_ID:env.QA_ONESIGNAL_APP_ID,
     ONESIGNAL_REST_API_KEY:env.QA_ONESIGNAL_REST_API_KEY, QA_ANDROID_ORDER_PUSH:env.QA_ANDROID_ORDER_PUSH,
     QA_COURIER_WEB_PUSH:env.QA_COURIER_WEB_PUSH,
    },{...target,eventId:job.event_id,kind:job.kind,fetcher});
    if (result.sent) outcome='sent';
    else if (result.reason==='provider-rejected') outcome='skipped';
   } catch {/* Retry the same event after the lease expires. */}
  }
  if (outcome!=='failed'||job.attempts>=3) {
   await env.DB.prepare('UPDATE order_push_outbox SET finished_at=unixepoch(),outcome=? WHERE event_id=? AND attempts=?')
    .bind(outcome,job.event_id,job.attempts).run();
  }
 }
}

return {drainQaOrderPush,qaOrderPushConfigured};
})();
const origin='https://dvolada-qa.dvoladanexora.workers.dev';
const webHookPath='/repartidores/qa-courier-web-push.js';
const webHook="(()=>{'use strict';const real=window.fetch; if(location.pathname!=='/repartidores/'||typeof real!=='function')return;\nwindow.fetch=function(input,init){\n const p=input instanceof Request?input.url:input instanceof URL?input.href:typeof input==='string'?input:null;\n if(!p)return real.call(this,input,init);\n let url;try{url=new URL(p,location.href)}catch{return real.call(this,input,init)}\n if(url.origin!==location.origin||url.search)return real.call(this,input,init);\n const method=String(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();\n if(!(url.pathname==='/push-config'&&method==='GET'||url.pathname==='/api/v1/push/identity'&&method==='POST'))return real.call(this,input,init);\n url.searchParams.set('portal','courier');\n return real.call(this,input instanceof Request?new Request(url,input):url,init);\n};\n})();";
const transitions=/^\/api\/v1\/(customer|restaurant|courier)\/orders(?:\/|$)/;
function wrapAndroidOrderPush(base){
 return {...base,async scheduled(event,env,ctx){
  if(env.DVOLADA_QA_HOST!==new URL(origin).hostname||env.BETA_DB||env.DVOLADA_BETA_HOST)return base.scheduled?.(event,env,ctx);
  // The preserved base also has an order drainer. Only this one may send.
  await base.scheduled?.(event,{...env,QA_ORDER_PUSH_ENABLED:'false'},ctx);
  await drainQaOrderPush({...env,QA_ANDROID_ORDER_PUSH:'true'});
 },async fetch(request,env,ctx){
  if(new URL(request.url).origin!==origin||env.DVOLADA_QA_HOST!==new URL(origin).hostname||env.BETA_DB||env.DVOLADA_BETA_HOST)return base.fetch(request,env,ctx);
  const url=new URL(request.url);
  if(env.QA_COURIER_WEB_PUSH==='true'&&qaOrderPushConfigured(env)){
   if(url.pathname===webHookPath&&['GET','HEAD'].includes(request.method))return new Response(request.method==='HEAD'?null:webHook,{headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
   if(url.pathname==='/push-config'&&url.searchParams.get('portal')==='courier'&&['GET','HEAD'].includes(request.method)){
    const appId=qaPushAppId(request,env);
    return new Response(request.method==='HEAD'?null:JSON.stringify({enabled:Boolean(appId),appId}),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
   }
   if(url.pathname==='/api/v1/push/identity'&&url.searchParams.get('portal')==='courier'&&request.method==='POST'&&!/DvoladaAndroid\//i.test(request.headers.get('User-Agent')||'')){
    // Only this existing auth-guarded endpoint receives the Web feature switch.
    // Keep QA_ORDER_PUSH_ENABLED false on ordinary base requests to avoid double sends.
    const identity=await base.fetch(request,{...env,QA_PUSH_ALLOWED:'true'},ctx);
    if(!identity.ok)return identity;
    const envelope=await identity.clone().json().catch(()=>null);
    if(!/^dvolada-qa:courier:[0-9a-f-]{36}$/i.test(envelope?.externalId||'')||typeof envelope?.jwt!=='string')
     return new Response(JSON.stringify({error:'ROLE_FORBIDDEN'}),{status:403,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
    return identity;
   }
  }
  let req=request;
  // Reuse the published native UI and authenticated identity adapter; Control
  // keeps its own version and behavior. No browser navigation or shared PWA.
  const ua=request.headers.get('User-Agent')||'';
  if(/(?:^| )DvoladaAndroid\/1\.0\.6 (customer|restaurant|courier)(?: |$)/.test(ua)){
   const headers=new Headers(request.headers);
   headers.set('User-Agent',ua.replace('DvoladaAndroid/1.0.6','DvoladaAndroid/1.0.5'));
   req=new Request(request,{headers});
  }
  const response=await base.fetch(req,{...env,QA_ORDER_PUSH_ENABLED:'false'},ctx);
  if(response.ok&&['POST','PATCH'].includes(request.method)&&transitions.test(new URL(request.url).pathname)&&qaOrderPushConfigured(env)){
   ctx?.waitUntil(drainQaOrderPush({...env,QA_ANDROID_ORDER_PUSH:'true'}).catch(()=>{}));
  }
  if(response.ok&&request.method==='GET'&&url.pathname==='/repartidores/'&&env.QA_COURIER_WEB_PUSH==='true'&&qaOrderPushConfigured(env)&&!/DvoladaAndroid\//i.test(ua)&&response.headers.get('Content-Type')?.includes('text/html')){
   return new HTMLRewriter().on('head',{element(e){e.prepend('<script src="'+webHookPath+'"></script>',{html:true})}}).transform(response);
  }
  return response;
 }};
}

return {wrap:wrapAndroidOrderPush};
})();