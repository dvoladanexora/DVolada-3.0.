import {
 controlPushIdentityPath,controlReportPushConfigured,
 controlReportPushIdentity,drainQaControlReportPush,newReportRequest
} from '../backend/src/qa-control-report-push.js';

const origin='https://dvolada-qa.dvoladanexora.workers.dev';
export function wrapControlReportPush(base,{pairingUi,notificationUi}={}){
 const assets={
  '/native/v1.0.6/control-access.js':pairingUi,
  '/native/v1.0.6/control-report-push.js':notificationUi,
 };
 return {...base,async scheduled(event,env,ctx){
  await Promise.all([base.scheduled?.(event,env,ctx),drainQaControlReportPush(env)]);
 },async fetch(req,env,ctx){
  const u=new URL(req.url),ua=req.headers.get('User-Agent')||'';
  const currentApp=/(?:^| )DvoladaAndroid\/1\.0\.6 control(?: |$)/.test(ua);
  if(u.origin!==origin||env.DVOLADA_QA_HOST!==u.hostname)return base.fetch(req,env,ctx);
  if(u.pathname===controlPushIdentityPath)return controlReportPushIdentity(req,env);
  if(typeof assets[u.pathname]==='string'&&['GET','HEAD'].includes(req.method))
   return new Response(req.method==='HEAD'?null:assets[u.pathname],{headers:{
    'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'public, max-age=31536000, immutable',
    'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'
   }});
  const response=await base.fetch(req,env,ctx);
  if(req.method==='POST'&&response.status===201&&newReportRequest.test(u.pathname)&&controlReportPushConfigured(env))
   ctx?.waitUntil(drainQaControlReportPush(env).catch(()=>{}));
  if(currentApp&&pairingUi&&notificationUi&&req.method==='GET'&&/^\/cuenta\/?$/.test(u.pathname)&&
      u.searchParams.get('panel')==='control'&&response.headers.get('Content-Type')?.startsWith('text/html')){
   let body=response.body;
   if(response.headers.get('Content-Encoding')==='gzip')body=body.pipeThrough(new DecompressionStream('gzip'));
   const html=(await new Response(body).text()).replace('<script defer src="/native/v1.0.3/control-access.js"></script>','');
   const headers=new Headers(response.headers);
   for(const name of ['Content-Encoding','Content-Length','ETag'])headers.delete(name);
   headers.set('Cache-Control','no-store');
   headers.append('Vary','User-Agent');
   return new Response(html.replace('</head>','<script defer src="/native/v1.0.6/control-access.js"></script><script defer src="/native/v1.0.6/control-report-push.js"></script></head>'),
    {status:response.status,headers});
  }
  return response;
 }};
}
