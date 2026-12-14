import {drainQaOrderPush,qaOrderPushConfigured} from '../backend/src/qa-order-push.js';
import {qaPushAppId} from '../backend/src/qa-push-identity.js';
const origin='https://dvolada-qa.dvoladanexora.workers.dev';
const transitions=/^\/api\/v1\/(customer|restaurant|courier)\/orders(?:\/|$)/;
export function wrapAndroidOrderPush(base){
 return {...base,async scheduled(event,env,ctx){
  if(env.DVOLADA_QA_HOST!==new URL(origin).hostname||env.BETA_DB||env.DVOLADA_BETA_HOST)return base.scheduled?.(event,env,ctx);
  // The preserved base also has an order drainer. Only this one may send.
  await base.scheduled?.(event,{...env,QA_ORDER_PUSH_ENABLED:'false'},ctx);
  await drainQaOrderPush({...env,QA_ANDROID_ORDER_PUSH:'true'});
 },async fetch(request,env,ctx){
  if(new URL(request.url).origin!==origin||env.DVOLADA_QA_HOST!==new URL(origin).hostname||env.BETA_DB||env.DVOLADA_BETA_HOST)return base.fetch(request,env,ctx);
  const url=new URL(request.url);
  if(env.QA_COURIER_WEB_PUSH==='true'&&qaOrderPushConfigured(env)){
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
  return response;
 }};
}
