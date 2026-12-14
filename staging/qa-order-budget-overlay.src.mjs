export const usesOrderBudget=[
 ['await aB(t,e,Q,r)','await __dvRefreshBudget.read(t,e,w,Q,"restaurant",()=>aB(t,e,Q,r),_,wr,Ne)'],
 ['await gB(e,w)','await __dvRefreshBudget.read(t,e,w,null,"courier",profile=>gB(e,w,profile),_,wr,Ne)'],
 ['await yB(e,w)','await __dvRefreshBudget.read(t,e,w,null,"customer",()=>yB(e,w),_,wr,Ne)'],
 ['async function gB(t,e){let r=await wr(t,e),','async function gB(t,e,__dvValidatedCourier=null){let r=__dvValidatedCourier??await wr(t,e),']
];



const host='dvolada-qa.dvoladanexora.workers.dev';
const revisionPattern=/^[a-f0-9]{64}$/;

export async function read(req,env,actor,access,role,read,requireRole,courierProfile,hmacHex){
 const url=new URL(req.url),rev=url.searchParams.get('sync');
 if(rev===null||env.DVOLADA_QA_HOST!==host||url.origin!=='https://'+host||env.BETA_DB||env.DVOLADA_BETA_HOST)return read();
 if(rev!=='full'&&!revisionPattern.test(rev))return read();
 const profile=role==='courier'?await courierProfile(env,actor):null;
 if(role==='customer')requireRole(actor,'customer');
 // Sample first; if the order changes during the snapshot, the next probe detects it.
 let marker;
 if(role==='restaurant'){
  marker=await env.DB.prepare('SELECT COALESCE(MAX(id),0) AS v FROM online_order_events WHERE restaurant_id=?').bind(access.restaurantId).first();
 }else if(role==='courier'){
  // An open order can be offered to anybody available; global indexed last event is conservative.
  // Do not expose the event ID or increment count to clients.
  marker=await env.DB.prepare('SELECT COALESCE(MAX(id),0) AS v FROM online_order_events').first();
 }else{
  marker=await env.DB.prepare(`SELECT GROUP_CONCAT(id||':'||version,'|') AS v
   FROM (SELECT id,version FROM online_orders WHERE customer_id=? ORDER BY created_at DESC,id DESC LIMIT 30)`).bind(actor.userId).first();
 }
 const key=JSON.stringify([role,actor.userId,access?.restaurantId,url.searchParams.get('view'),url.searchParams.get('cursor'),marker?.v]);
 const revision=await hmacHex(env.SESSION_PEPPER,'order-sync:qa:v1:'+key);
 if(rev===revision)return {unchanged:true,revision};
 return {...await read(profile),revision};
}

const dose="const __dvOrdersBudget=(()=>{const closed=new Set(['Entregado','Cancelado','Rechazado']);\nconst dispatchable=order=>order.deliveryMethod==='delivery'&&!order.courierId&&['Aceptado','Preparando','Listo'].includes(order.status);\nfunction orderPollDelay({role,orders=[],profile,tab,staffRole,efficient=false}){\n if(role==='courier'){\n  if(!efficient)return profile?.available||orders.length||!profile?15000:60000;\n  if(profile?.available&&orders.length<(profile.capacity??2))return 10000;\n  return orders.length||!profile?15000:60000;\n }\n if(role==='customer')return orders.some(o=>!closed.has(o.status))?(efficient?20000:15000):(efficient?75000:60000);\n if(role==='admin')return 45000;\n if(role==='restaurant'){\n  if(staffRole==='cashier'||staffRole==='kitchen'||['active','cash','kitchen'].includes(tab))return efficient?20000:15000;\n  return tab==='history'?(efficient?90000:60000):0;\n }\n return 0;\n}\nfunction visiblePoll({task,delay,visible=()=>!document.hidden&&navigator.onLine,events=document,focusEvents=null,now=Date.now,\n setTimer=setTimeout,clearTimer=clearTimeout}){\n let running=false,stopped=false,timer=null,lastRun=-Infinity;\n const cancel=()=>{if(timer!==null)clearTimer(timer);timer=null};\n const arm=()=>{\n  cancel();\n  if(stopped||running||!visible())return;\n  const next=delay();\n  if(next)timer=setTimer(()=>tick(),next);\n };\n const tick=async(force=false,ordersOnly=false)=>{\n  cancel();\n  if(stopped||running||!visible())return;\n  if(!force&&!delay())return;\n  running=true;lastRun=now();\n  try{await task(ordersOnly||!force)}finally{\n   running=false;\n   arm();\n  }\n };\n function resume(){if(visible()&&now()-lastRun>=1500)tick(true,true);}\n function onVisibility(){if(!visible())cancel();else if(focusEvents){if(now()-lastRun>=1500)resume();else arm();}else tick(true);}\n events.addEventListener('visibilitychange',onVisibility);\n for(const type of ['online','pageshow','focus'])focusEvents?.addEventListener(type,resume);\n tick(true);\n const stop=()=>{stopped=true;cancel();events.removeEventListener('visibilitychange',onVisibility);for(const type of ['online','pageshow','focus'])focusEvents?.removeEventListener(type,resume)};\n stop.rearm=arm;\n return stop;\n}\n// Per in-memory login + view. No browser storage and no caching of private payloads.\nfunction orderSyncScope(sessions,session,key){\n let views=sessions.get(session);\n if(!views){views=new Map();sessions.set(session,views)}\n if(!views.has(key)&&views.size>=16)views.delete(views.keys().next().value);\n if(!views.has(key))views.set(key,{revision:null,fullAt:-Infinity,rosterAt:-Infinity});\n return views.get(key);\n}\nfunction orderSyncToken(state,poll,now){\n return poll&&state.revision&&now-state.fullAt<90000?state.revision:'full';\n}\nfunction acceptOrderSync(state,result,now){\n state.revision=/^[a-f0-9]{64}$/.test(result?.revision||'')?result.revision:null;\n if(!result?.unchanged)state.fullAt=now;\n}\nfunction shouldReadRoster(state,poll,now,canDispatch){\n return canDispatch&&(!poll||now-state.rosterAt>=60000);\n}\n\nconst sessions=new WeakMap();return {\n delay:orderPollDelay,poll:visiblePoll,scope:(session,key)=>orderSyncScope(sessions,session,key),\n token:(state,checking)=>orderSyncToken(state,checking,performance.now()),\n accept:(state,result)=>acceptOrderSync(state,result,performance.now())\n};})();\n";
const rules=[["customerOrders:()=>f(\"/api/v1/customer/orders\")","customerOrders:u=>f(\"/api/v1/customer/orders\"+(u?\"?\"+new URLSearchParams({sync:u}):\"\"))"],["courierOrders:()=>f(\"/api/v1/courier/orders\")","courierOrders:u=>f(\"/api/v1/courier/orders\"+(u?\"?\"+new URLSearchParams({sync:u}):\"\"))"],["restaurantOrders:(u,y,C)=>f(\"/api/v1/restaurant/orders\"+(y||C?\"?\"+new URLSearchParams({...y&&{cursor:y},...C&&{view:C}}):\"\"),{restaurantId:u})","restaurantOrders:(u,y,C,S)=>f(\"/api/v1/restaurant/orders\"+(y||C||S?\"?\"+new URLSearchParams({...y&&{cursor:y},...C&&{view:C},...S&&{sync:S}}):\"\"),{restaurantId:u})"],["if(b===\"customer\"){const nt=await ae.customerOrders();We()&&He(nt.orders||[])}","const __dvS=k=>__dvOrdersBudget.scope(oe,k),__dvT=z=>__dvOrdersBudget.token(z,Z);if(b===\"customer\"){const st=__dvS(\"customer\"),nt=await ae.customerOrders(__dvT(st));if(We()){__dvOrdersBudget.accept(st,nt);if(!nt.unchanged)He(nt.orders||[])}}"],["[\"active\",\"cash\",\"kitchen\",\"history\"].includes(xt),[bn,Vl,or]=await Promise.all([Rr?ae.restaurantOrders(G,al===\"history\"&&xt===\"history\"?ss:void 0,al):null","[\"active\",\"cash\",\"kitchen\",\"history\"].includes(xt),__dvCursor=al===\"history\"&&xt===\"history\"?ss:void 0,__dvR=__dvS(JSON.stringify([\"restaurant\",G,al,__dvCursor])),[bn,Vl,or]=await Promise.all([Rr?ae.restaurantOrders(G,__dvCursor,al,__dvT(__dvR)):null"],["bn&&(He(bn.orders||[]),is(bn.nextCursor||null))","bn&&(__dvOrdersBudget.accept(__dvR,bn),!bn.unchanged&&(__dvR.canDispatch=(bn.orders||[]).some(Pp),He(bn.orders||[]),is(bn.nextCursor||null)))"],["((Ht=bn==null?void 0:bn.orders)!=null&&Ht.some(Pp))&&We()){const ir=await ae.eligibleCouriers(G);","__dvR.canDispatch&&We()&&(!Z||performance.now()-__dvR.rosterAt>=6e4)){__dvR.rosterAt=performance.now();const ir=await ae.eligibleCouriers(G);"],["if(b===\"courier\"){const nt=await ae.courierOrders();We()&&(He(nt.orders||[]),Fa(nt.profile),Jr(nt.available||[]))}","if(b===\"courier\"){const st=__dvS(\"courier\"),nt=await ae.courierOrders(__dvT(st));if(We()){__dvOrdersBudget.accept(st,nt);if(!nt.unchanged){He(nt.orders||[]),Fa(nt.profile),Jr(nt.available||[])}}}"],["function BE({role:n,orders:i=[],profile:o,tab:p,staffRole:c}){return n===\"courier\"?o!=null&&o.available||i.length||!o?15e3:6e4:n===\"customer\"?i.some(h=>!VE.has(h.status))?15e3:6e4:n===\"admin\"?45e3:n===\"restaurant\"?c===\"cashier\"||c===\"kitchen\"||[\"active\",\"cash\",\"kitchen\"].includes(p)?15e3:p===\"history\"?6e4:0:0}","function BE(o){return __dvOrdersBudget.delay({...o,efficient:true})}"],["const G=yi({delay:()=>Dl.current,task:async Z=>{","const G=__dvOrdersBudget.poll({focusEvents:window,delay:()=>Dl.current,task:async Z=>{"]];
const assetPattern=/^(?:\/native\/push-ui\/v1\.0\.5)?\/assets\/index-C28-hW_W\.js$/;
const rolePath=/^\/(?:cliente\/(?:cuenta\/)?|restaurantes\/|repartidores\/)$/;
const qaHost='dvolada-qa.dvoladanexora.workers.dev', version='budget-20261214-r1';
export function applyAsset(input){
 let out=input;
 for(const [before,after] of rules){
  if(out.split(before).length!==2)throw new Error('Unexpected order budget asset anchor');
  out=out.replace(before,()=>after);
 }
 return dose+out;
}
export function makeOrderBudgetOverlay(base,allowedHashes){
 const hashes=new Set(allowedHashes);
 return {...base,async fetch(req,env,ctx){
  const url=new URL(req.url);
  if(url.origin!=='https://'+qaHost||env.DVOLADA_QA_HOST!==qaHost||env.BETA_DB||env.DVOLADA_BETA_HOST||req.method!=='GET')return base.fetch(req,env,ctx);
  const changesAsset=assetPattern.test(url.pathname)&&url.searchParams.get('qa-budget')===version;
  // Inner PIN routing guards exact query shape. The budget flag is never passed inward.
  const inner=new URL(url);if(changesAsset)inner.searchParams.delete('qa-budget');
  const res=await base.fetch(changesAsset?new Request(inner,req):req,env,ctx);
  if(!res.ok)return res;
  if(changesAsset){
   const bytes=await res.clone().arrayBuffer();
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
   const wantsPin=inner.searchParams.get('qa-pin')==='pin-20261214-r1';
   if(!hashes.has(digest)||digest!==allowedHashes[wantsPin?1:0])return res;
   let out;try{out=applyAsset(new TextDecoder().decode(bytes))}catch{return res}
   const headers=new Headers(res.headers);for(const x of ['ETag','Content-Length','Content-Encoding','Last-Modified'])headers.delete(x);headers.set('Cache-Control','no-store');
   return new Response(out,{status:res.status,headers});
  }
  if(!rolePath.test(url.pathname)||!res.headers.get('Content-Type')?.includes('text/html'))return res;
  return new HTMLRewriter().on('script[type="module"][src]',{element(e){
   const raw=e.getAttribute('src');if(!raw)return;
   const src=new URL(raw,url);
   if(src.origin!==url.origin||!assetPattern.test(src.pathname))return;
   src.searchParams.set('qa-budget',version);e.setAttribute('src',src.pathname+src.search);
  }}).transform(res);
 }};
}
