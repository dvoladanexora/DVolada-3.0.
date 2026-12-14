import {drainQaOrderPush,qaOrderPushConfigured} from '../backend/src/qa-order-push.js';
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
