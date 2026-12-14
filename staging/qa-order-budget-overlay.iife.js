var __dvRefreshBudget=(()=>{var h=Object.defineProperty;var O=Object.getOwnPropertyDescriptor;var S=Object.getOwnPropertyNames;var R=Object.prototype.hasOwnProperty;var E=(t,e)=>{for(var s in e)h(t,s,{get:e[s],enumerable:!0})},k=(t,e,s,a)=>{if(e&&typeof e=="object"||typeof e=="function")for(let r of S(e))!R.call(t,r)&&r!==s&&h(t,r,{get:()=>e[r],enumerable:!(a=O(e,r))||a.enumerable});return t};var A=t=>k(h({},"__esModule",{value:!0}),t);var H={};E(H,{applyAsset:()=>b,makeOrderBudgetOverlay:()=>x,read:()=>T,usesOrderBudget:()=>C});const C=[["await aB(t,e,Q,r)",'await __dvRefreshBudget.read(t,e,w,Q,"restaurant",()=>aB(t,e,Q,r),_,wr,Ne)'],["await gB(e,w)",'await __dvRefreshBudget.read(t,e,w,null,"courier",profile=>gB(e,w,profile),_,wr,Ne)'],["await yB(e,w)",'await __dvRefreshBudget.read(t,e,w,null,"customer",()=>yB(e,w),_,wr,Ne)'],["async function gB(t,e){let r=await wr(t,e),","async function gB(t,e,__dvValidatedCourier=null){let r=__dvValidatedCourier??await wr(t,e),"]],y="dvolada-qa.dvoladanexora.workers.dev",B=/^[a-f0-9]{64}$/;async function T(t,e,s,a,r,d,c,f,v){const n=new URL(t.url),o=n.searchParams.get("sync");if(o===null||e.DVOLADA_QA_HOST!==y||n.origin!=="https://"+y||e.BETA_DB||e.DVOLADA_BETA_HOST||o!=="full"&&!B.test(o))return d();const u=r==="courier"?await f(e,s):null;r==="customer"&&c(s,"customer");let i;r==="restaurant"?i=await e.DB.prepare("SELECT COALESCE(MAX(id),0) AS v FROM online_order_events WHERE restaurant_id=?").bind(a.restaurantId).first():r==="courier"?i=await e.DB.prepare("SELECT COALESCE(MAX(id),0) AS v FROM online_order_events").first():i=await e.DB.prepare(`SELECT GROUP_CONCAT(id||':'||version,'|') AS v
   FROM (SELECT id,version FROM online_orders WHERE customer_id=? ORDER BY created_at DESC,id DESC LIMIT 30)`).bind(s.userId).first();const p=JSON.stringify([r,s.userId,a?.restaurantId,n.searchParams.get("view"),n.searchParams.get("cursor"),i?.v]),l=await v(e.SESSION_PEPPER,"order-sync:qa:v1:"+p);return o===l?{unchanged:!0,revision:l}:{...await d(u),revision:l}}const P=`const __dvOrdersBudget=(()=>{const closed=new Set(['Entregado','Cancelado','Rechazado']);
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
`,L=[['customerOrders:()=>f("/api/v1/customer/orders")','customerOrders:u=>f("/api/v1/customer/orders"+(u?"?"+new URLSearchParams({sync:u}):""))'],['courierOrders:()=>f("/api/v1/courier/orders")','courierOrders:u=>f("/api/v1/courier/orders"+(u?"?"+new URLSearchParams({sync:u}):""))'],['restaurantOrders:(u,y,C)=>f("/api/v1/restaurant/orders"+(y||C?"?"+new URLSearchParams({...y&&{cursor:y},...C&&{view:C}}):""),{restaurantId:u})','restaurantOrders:(u,y,C,S)=>f("/api/v1/restaurant/orders"+(y||C||S?"?"+new URLSearchParams({...y&&{cursor:y},...C&&{view:C},...S&&{sync:S}}):""),{restaurantId:u})'],['if(b==="customer"){const nt=await ae.customerOrders();We()&&He(nt.orders||[])}','const __dvS=k=>__dvOrdersBudget.scope(oe,k),__dvT=z=>__dvOrdersBudget.token(z,Z);if(b==="customer"){const st=__dvS("customer"),nt=await ae.customerOrders(__dvT(st));if(We()){__dvOrdersBudget.accept(st,nt);if(!nt.unchanged)He(nt.orders||[])}}'],['["active","cash","kitchen","history"].includes(xt),[bn,Vl,or]=await Promise.all([Rr?ae.restaurantOrders(G,al==="history"&&xt==="history"?ss:void 0,al):null','["active","cash","kitchen","history"].includes(xt),__dvCursor=al==="history"&&xt==="history"?ss:void 0,__dvR=__dvS(JSON.stringify(["restaurant",G,al,__dvCursor])),[bn,Vl,or]=await Promise.all([Rr?ae.restaurantOrders(G,__dvCursor,al,__dvT(__dvR)):null'],["bn&&(He(bn.orders||[]),is(bn.nextCursor||null))","bn&&(__dvOrdersBudget.accept(__dvR,bn),!bn.unchanged&&(__dvR.canDispatch=(bn.orders||[]).some(Pp),He(bn.orders||[]),is(bn.nextCursor||null)))"],["((Ht=bn==null?void 0:bn.orders)!=null&&Ht.some(Pp))&&We()){const ir=await ae.eligibleCouriers(G);","__dvR.canDispatch&&We()&&(!Z||performance.now()-__dvR.rosterAt>=6e4)){__dvR.rosterAt=performance.now();const ir=await ae.eligibleCouriers(G);"],['if(b==="courier"){const nt=await ae.courierOrders();We()&&(He(nt.orders||[]),Fa(nt.profile),Jr(nt.available||[]))}','if(b==="courier"){const st=__dvS("courier"),nt=await ae.courierOrders(__dvT(st));if(We()){__dvOrdersBudget.accept(st,nt);if(!nt.unchanged){He(nt.orders||[]),Fa(nt.profile),Jr(nt.available||[])}}}'],['function BE({role:n,orders:i=[],profile:o,tab:p,staffRole:c}){return n==="courier"?o!=null&&o.available||i.length||!o?15e3:6e4:n==="customer"?i.some(h=>!VE.has(h.status))?15e3:6e4:n==="admin"?45e3:n==="restaurant"?c==="cashier"||c==="kitchen"||["active","cash","kitchen"].includes(p)?15e3:p==="history"?6e4:0:0}',"function BE(o){return __dvOrdersBudget.delay({...o,efficient:true})}"],["const G=yi({delay:()=>Dl.current,task:async Z=>{","const G=__dvOrdersBudget.poll({focusEvents:window,delay:()=>Dl.current,task:async Z=>{"]],_=/^(?:\/native\/push-ui\/v1\.0\.5)?\/assets\/index-C28-hW_W\.js$/,D=/^\/(?:cliente\/(?:cuenta\/)?|restaurantes\/|repartidores\/)$/,m="dvolada-qa.dvoladanexora.workers.dev",g="budget-20261214-r1";function b(t){let e=t;for(const[s,a]of L){if(e.split(s).length!==2)throw new Error("Unexpected order budget asset anchor");e=e.replace(s,()=>a)}return P+e}function x(t,e){const s=new Set(e);return{...t,async fetch(a,r,d){const c=new URL(a.url);if(c.origin!=="https://"+m||r.DVOLADA_QA_HOST!==m||r.BETA_DB||r.DVOLADA_BETA_HOST||a.method!=="GET")return t.fetch(a,r,d);const f=_.test(c.pathname)&&c.searchParams.get("qa-budget")===g,v=new URL(c);f&&v.searchParams.delete("qa-budget");const n=await t.fetch(f?new Request(v,a):a,r,d);if(!n.ok)return n;if(f){const o=await n.clone().arrayBuffer(),u=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",o)),w=>w.toString(16).padStart(2,"0")).join(""),i=v.searchParams.get("qa-pin")==="pin-20261214-r1";if(!s.has(u)||u!==e[i?1:0])return n;let p;try{p=b(new TextDecoder().decode(o))}catch{return n}const l=new Headers(n.headers);for(const w of["ETag","Content-Length","Content-Encoding","Last-Modified"])l.delete(w);return l.set("Cache-Control","no-store"),new Response(p,{status:n.status,headers:l})}return!D.test(c.pathname)||!n.headers.get("Content-Type")?.includes("text/html")?n:new HTMLRewriter().on('script[type="module"][src]',{element(o){const u=o.getAttribute("src");if(!u)return;const i=new URL(u,c);i.origin!==c.origin||!_.test(i.pathname)||(i.searchParams.set("qa-budget",g),o.setAttribute("src",i.pathname+i.search))}}).transform(n)}}}return A(H);})();