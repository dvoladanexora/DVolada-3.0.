var __dvRefreshBudget=(()=>{var p=Object.defineProperty;var b=Object.getOwnPropertyDescriptor;var O=Object.getOwnPropertyNames;var S=Object.prototype.hasOwnProperty;var E=(t,e)=>{for(var n in e)p(t,n,{get:e[n],enumerable:!0})},R=(t,e,n,i)=>{if(e&&typeof e=="object"||typeof e=="function")for(let r of O(e))!S.call(t,r)&&r!==n&&p(t,r,{get:()=>e[r],enumerable:!(i=b(e,r))||i.enumerable});return t};var k=t=>R(p({},"__esModule",{value:!0}),t);var x={};E(x,{applyAsset:()=>m,makeOrderBudgetOverlay:()=>P,read:()=>B,usesOrderBudget:()=>A});const A=[["await aB(t,e,Q,r)",'await __dvRefreshBudget.read(t,e,w,Q,"restaurant",()=>aB(t,e,Q,r),_,wr,Ne)'],["await gB(e,w)",'await __dvRefreshBudget.read(t,e,w,null,"courier",profile=>gB(e,w,profile),_,wr,Ne)'],["await yB(e,w)",'await __dvRefreshBudget.read(t,e,w,null,"customer",()=>yB(e,w),_,wr,Ne)'],["async function gB(t,e){let r=await wr(t,e),","async function gB(t,e,__dvValidatedCourier=null){let r=__dvValidatedCourier??await wr(t,e),"]],w="dvolada-qa.dvoladanexora.workers.dev",C=/^[a-f0-9]{64}$/;async function B(t,e,n,i,r,d,c,a,l){const o=new URL(t.url),s=o.searchParams.get("sync");if(s===null||e.DVOLADA_QA_HOST!==w||o.origin!=="https://"+w||e.BETA_DB||e.DVOLADA_BETA_HOST||s!=="full"&&!C.test(s))return d();const f=r==="courier"?await a(e,n):null;r==="customer"&&c(n,"customer");let u;r==="restaurant"?u=await e.DB.prepare("SELECT COALESCE(MAX(id),0) AS v FROM online_order_events WHERE restaurant_id=?").bind(i.restaurantId).first():r==="courier"?u=await e.DB.prepare("SELECT COALESCE(MAX(id),0) AS v FROM online_order_events").first():u=await e.DB.prepare(`SELECT GROUP_CONCAT(id||':'||version,'|') AS v
   FROM (SELECT id,version FROM online_orders WHERE customer_id=? ORDER BY created_at DESC,id DESC LIMIT 30)`).bind(n.userId).first();const g=JSON.stringify([r,n.userId,i?.restaurantId,o.searchParams.get("view"),o.searchParams.get("cursor"),u?.v]),v=await l(e.SESSION_PEPPER,"order-sync:qa:v1:"+g);return s===v?{unchanged:!0,revision:v}:{...await d(f),revision:v}}const T=`const __dvOrdersBudget=(()=>{const closed=new Set(['Entregado','Cancelado','Rechazado']);
const dispatchable=order=>order.deliveryMethod==='delivery'&&!order.courierId&&['Aceptado','Preparando','Listo'].includes(order.status);
function orderPollDelay({role,orders=[],profile,tab,staffRole,efficient=false}){
 if(role==='courier'){
  if(!efficient)return profile?.available||orders.length||!profile?15000:60000;
  if(profile?.available&&orders.length<(profile.capacity??2))return 10000;
  return orders.length||!profile?15000:60000;
 }
 if(role==='customer')return orders.some(o=>!closed.has(o.status))?(efficient?20000:15000):(efficient?75000:60000);
 if(role==='admin')return 45000;
 if(role==='restaurant'){
  if(staffRole==='cashier'||staffRole==='kitchen'||['active','cash','kitchen'].includes(tab))return efficient?20000:15000;
  return tab==='history'?(efficient?90000:60000):0;
 }
 return 0;
}
function visiblePoll({task,delay,visible=()=>!document.hidden&&navigator.onLine,events=document,focusEvents=null,now=Date.now,
 setTimer=setTimeout,clearTimer=clearTimeout}){
 let running=false,stopped=false,timer=null,lastRun=-Infinity;
 const cancel=()=>{if(timer!==null)clearTimer(timer);timer=null};
 const arm=()=>{
  cancel();
  if(stopped||running||!visible())return;
  const next=delay();
  if(next)timer=setTimer(()=>tick(),next);
 };
 const tick=async(force=false,ordersOnly=false)=>{
  cancel();
  if(stopped||running||!visible())return;
  if(!force&&!delay())return;
  running=true;lastRun=now();
  try{await task(ordersOnly||!force)}finally{
   running=false;
   arm();
  }
 };
 function resume(){if(visible()&&now()-lastRun>=1500)tick(true,true);}
 function onVisibility(){if(!visible())cancel();else if(focusEvents){if(now()-lastRun>=1500)resume();else arm();}else tick(true);}
 events.addEventListener('visibilitychange',onVisibility);
 for(const type of ['online','pageshow','focus'])focusEvents?.addEventListener(type,resume);
 tick(true);
 const stop=()=>{stopped=true;cancel();events.removeEventListener('visibilitychange',onVisibility);for(const type of ['online','pageshow','focus'])focusEvents?.removeEventListener(type,resume)};
 stop.rearm=arm;
 return stop;
}
// Per in-memory login + view. No browser storage and no caching of private payloads.
function orderSyncScope(sessions,session,key){
 let views=sessions.get(session);
 if(!views){views=new Map();sessions.set(session,views)}
 if(!views.has(key)&&views.size>=16)views.delete(views.keys().next().value);
 if(!views.has(key))views.set(key,{revision:null,fullAt:-Infinity,rosterAt:-Infinity});
 return views.get(key);
}
function orderSyncToken(state,poll,now){
 return poll&&state.revision&&now-state.fullAt<90000?state.revision:'full';
}
function acceptOrderSync(state,result,now){
 state.revision=/^[a-f0-9]{64}$/.test(result?.revision||'')?result.revision:null;
 if(!result?.unchanged)state.fullAt=now;
}
function shouldReadRoster(state,poll,now,canDispatch){
 return canDispatch&&(!poll||now-state.rosterAt>=60000);
}

const sessions=new WeakMap();return {
 delay:orderPollDelay,poll:visiblePoll,scope:(session,key)=>orderSyncScope(sessions,session,key),
 token:(state,checking)=>orderSyncToken(state,checking,performance.now()),
 accept:(state,result)=>acceptOrderSync(state,result,performance.now())
};})();
`,L=[['customerOrders:()=>f("/api/v1/customer/orders")','customerOrders:u=>f("/api/v1/customer/orders"+(u?"?"+new URLSearchParams({sync:u}):""))'],['courierOrders:()=>f("/api/v1/courier/orders")','courierOrders:u=>f("/api/v1/courier/orders"+(u?"?"+new URLSearchParams({sync:u}):""))'],['restaurantOrders:(u,y,C)=>f("/api/v1/restaurant/orders"+(y||C?"?"+new URLSearchParams({...y&&{cursor:y},...C&&{view:C}}):""),{restaurantId:u})','restaurantOrders:(u,y,C,S)=>f("/api/v1/restaurant/orders"+(y||C||S?"?"+new URLSearchParams({...y&&{cursor:y},...C&&{view:C},...S&&{sync:S}}):""),{restaurantId:u})'],['if(b==="customer"){const nt=await ae.customerOrders();We()&&He(nt.orders||[])}','const __dvS=k=>__dvOrdersBudget.scope(oe,k),__dvT=z=>__dvOrdersBudget.token(z,Z);if(b==="customer"){const st=__dvS("customer"),nt=await ae.customerOrders(__dvT(st));if(We()){__dvOrdersBudget.accept(st,nt);if(!nt.unchanged)He(nt.orders||[])}}'],['["active","cash","kitchen","history"].includes(xt),[bn,Vl,or]=await Promise.all([Rr?ae.restaurantOrders(G,al==="history"&&xt==="history"?ss:void 0,al):null','["active","cash","kitchen","history"].includes(xt),__dvCursor=al==="history"&&xt==="history"?ss:void 0,__dvR=__dvS(JSON.stringify(["restaurant",G,al,__dvCursor])),[bn,Vl,or]=await Promise.all([Rr?ae.restaurantOrders(G,__dvCursor,al,__dvT(__dvR)):null'],["bn&&(He(bn.orders||[]),is(bn.nextCursor||null))","bn&&(__dvOrdersBudget.accept(__dvR,bn),!bn.unchanged&&(__dvR.canDispatch=(bn.orders||[]).some(Pp),He(bn.orders||[]),is(bn.nextCursor||null)))"],["((Ht=bn==null?void 0:bn.orders)!=null&&Ht.some(Pp))&&We()){const ir=await ae.eligibleCouriers(G);","__dvR.canDispatch&&We()&&(!Z||performance.now()-__dvR.rosterAt>=6e4)){__dvR.rosterAt=performance.now();const ir=await ae.eligibleCouriers(G);"],['if(b==="courier"){const nt=await ae.courierOrders();We()&&(He(nt.orders||[]),Fa(nt.profile),Jr(nt.available||[]))}','if(b==="courier"){const st=__dvS("courier"),nt=await ae.courierOrders(__dvT(st));if(We()){__dvOrdersBudget.accept(st,nt);if(!nt.unchanged){He(nt.orders||[]),Fa(nt.profile),Jr(nt.available||[])}}}'],['function BE({role:n,orders:i=[],profile:o,tab:p,staffRole:c}){return n==="courier"?o!=null&&o.available||i.length||!o?15e3:6e4:n==="customer"?i.some(h=>!VE.has(h.status))?15e3:6e4:n==="admin"?45e3:n==="restaurant"?c==="cashier"||c==="kitchen"||["active","cash","kitchen"].includes(p)?15e3:p==="history"?6e4:0:0}',"function BE(o){return __dvOrdersBudget.delay({...o,efficient:true})}"],["const G=yi({delay:()=>Dl.current,task:async Z=>{","const G=__dvOrdersBudget.poll({focusEvents:window,delay:()=>Dl.current,task:async Z=>{"]],h=/^(?:\/native\/push-ui\/v1\.0\.5)?\/assets\/index-C28-hW_W\.js$/,D=/^\/(?:cliente\/(?:cuenta\/)?|restaurantes\/|repartidores\/)$/,y="dvolada-qa.dvoladanexora.workers.dev",_="budget-20261214-r1";function m(t){let e=t;for(const[n,i]of L){if(e.split(n).length!==2)throw new Error("Unexpected order budget asset anchor");e=e.replace(n,()=>i)}return T+e}function P(t,e){const n=new Set(e);return{...t,async fetch(i,r,d){const c=new URL(i.url);if(c.origin!=="https://"+y||r.DVOLADA_QA_HOST!==y||r.BETA_DB||r.DVOLADA_BETA_HOST||i.method!=="GET")return t.fetch(i,r,d);const a=await t.fetch(i,r,d);if(!a.ok)return a;if(h.test(c.pathname)&&c.searchParams.get("qa-budget")===_){const l=await a.clone().arrayBuffer(),o=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",l)),u=>u.toString(16).padStart(2,"0")).join("");if(!n.has(o))return a;let s;try{s=m(new TextDecoder().decode(l))}catch{return a}const f=new Headers(a.headers);for(const u of["ETag","Content-Length","Content-Encoding","Last-Modified"])f.delete(u);return f.set("Cache-Control","no-store"),new Response(s,{status:a.status,headers:f})}return!D.test(c.pathname)||!a.headers.get("Content-Type")?.includes("text/html")?a:new HTMLRewriter().on('script[type="module"][src]',{element(l){const o=l.getAttribute("src");if(!o)return;const s=new URL(o,c);s.origin!==c.origin||!h.test(s.pathname)||(s.searchParams.set("qa-budget",_),l.setAttribute("src",s.pathname+s.search))}}).transform(a)}}}return k(x);})();