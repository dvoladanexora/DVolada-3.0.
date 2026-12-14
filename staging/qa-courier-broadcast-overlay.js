import {offerToAvailableCourier,qaCourierBroadcast} from '../backend/src/restaurant-auto-offer.js';
import {drainCourierBroadcast,qaOrderPushConfigured} from '../backend/src/qa-order-push.js';
const route=/^\/api\/v1\/restaurant\/orders\/[0-9a-f-]+\/assign-available$/i;
const origin='https://dvolada-qa.dvoladanexora.workers.dev';
const jsPath='/qa-restaurant-broadcast-20261214.js';
const js=`(()=>{const find=()=>{for(const b of document.querySelectorAll('button.dvl-action')){if(!['Ofrecer a disponibles','Ofrecer a todos los disponibles'].includes(b.textContent.trim()))continue;if(b.textContent.trim()==='Ofrecer a disponibles')b.textContent='Ofrecer a todos los disponibles';const h=b.nextElementSibling;if(h&&h.tagName==='SMALL'&&h.textContent.startsWith('Se ofrece a un repartidor'))h.textContent='El pedido queda abierto. El primero que lo tome se queda con la entrega.'}};const start=()=>{find();let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;find()})}).observe(document.body,{childList:true,subtree:true})};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();const original=window.fetch.bind(window);window.fetch=async function(input,init){const response=await original(input,init);try{const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);if(url.origin===location.origin&&/^\\/api\\/v1\\/restaurant\\/orders\\/[0-9a-f-]+\\/assign-available$/i.test(url.pathname)&&response.ok){response.clone().json().then(r=>{if(!r.broadcast)return;const n=document.createElement('div');n.setAttribute('role','status');n.className='dvl-panel dvl-stack';n.textContent=r.eligibleCount?'Pedido abierto: se avisará a los repartidores disponibles.':'Pedido abierto: no había repartidores disponibles para avisar.';const root=document.querySelector('.dvl-app');if(root){root.querySelector('[data-qa-broadcast-status]')?.remove();n.setAttribute('data-qa-broadcast-status','');root.prepend(n)}setTimeout(()=>n.remove(),7000)}).catch(()=>{})}}catch{}return response};})();`;
function enabled(env){return env.DVOLADA_QA_HOST===new URL(origin).hostname&&!env.BETA_DB&&!env.DVOLADA_BETA_HOST}
function settings(env){return {...env,QA_COURIER_BROADCAST:'true',QA_ANDROID_ORDER_PUSH:'true',QA_COURIER_WEB_PUSH:'true'}}
function start(env){return qaOrderPushConfigured(env)?drainCourierBroadcast(env,fetch).catch(()=>{}):Promise.resolve()}
export const run=offerToAvailableCourier;
export const gate=qaCourierBroadcast;
export function wrap(base){return {...base,async scheduled(event,env,ctx){
 if(!enabled(env))return base.scheduled?.(event,env,ctx);
 const result=await base.scheduled?.(event,env,ctx);
 await start(settings(env));
 return result;
},async fetch(req,env,ctx){
 const url=new URL(req.url);
 if(url.origin!==origin||!enabled(env))return base.fetch(req,env,ctx);
 if(url.pathname===jsPath&&['GET','HEAD'].includes(req.method))
 return new Response(req.method==='HEAD'?null:js,{headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 const response=await base.fetch(req,{...env,QA_COURIER_BROADCAST:'true'},ctx);
 if(req.method==='PATCH'&&route.test(url.pathname)&&response.ok)ctx?.waitUntil(start(settings(env)));
 if(req.method==='GET'&&url.pathname==='/restaurantes/'&&response.ok&&response.headers.get('Content-Type')?.includes('text/html'))
  return new HTMLRewriter().on('head',{element(e){e.prepend('<script src="'+jsPath+'"><\/script>',{html:true})}}).transform(response);
 return response;
}}}
