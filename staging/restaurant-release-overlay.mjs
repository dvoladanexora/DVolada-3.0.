import {restaurantBranding} from '../backend/src/restaurant-operations.js';
import {ApiError,requireUuid,restaurantAccess,respond} from '../backend/src/security.js';
const origin='https://dvolada-qa.dvoladanexora.workers.dev',prefix='/qa-restaurants-108';
export function wrapRestaurantRelease(base,{js,css}){
 return {...base,async fetch(req,env,ctx){
  const u=new URL(req.url);
  if(u.origin!==origin||env.DVOLADA_QA_HOST!==u.hostname||env.BETA_DB||env.DVOLADA_BETA_HOST)return base.fetch(req,env,ctx);
  if(u.pathname.startsWith(prefix+'/assets/')&&['GET','HEAD'].includes(req.method))return env.DVOLADA_QA_RESTAURANT_108.fetch(new Request('https://assets.invalid'+u.pathname.slice(prefix.length),{method:req.method}));
  const image=/^\/api\/v1\/restaurant\/branding\/(logo|cover)$/.exec(u.pathname);
  if(image&&req.method==='DELETE'){
   try{
    if(req.headers.get('Origin')!==origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
    const h=new Headers(req.headers);h.delete('Content-Type');h.delete('Content-Length');
    const auth=await base.fetch(new Request(origin+'/api/v1/auth/me',{headers:h}),env,ctx);
    if(!auth.ok)throw new ApiError(auth.status===401?401:403,'SESSION_REQUIRED');
    const me=await auth.json(),restaurantId=requireUuid(req.headers.get('X-Restaurant-ID'));
    const proof=await base.fetch(new Request(origin+'/api/v1/restaurant/branding',{headers:h}),env,ctx);
    if(!proof.ok)throw new ApiError(proof.status===401?401:403,'ROLE_FORBIDDEN');
    await proof.body?.cancel();
    if(env.DVOLADA_PUBLIC_APPLICATION_LIMIT&&!((await env.DVOLADA_PUBLIC_APPLICATION_LIMIT.limit({key:'branding:'+me.user.id})).success))throw new ApiError(429,'RATE_LIMITED');
    const actor={userId:requireUuid(me.user.id)},access=await restaurantAccess(req,env,actor);
    return respond(req,env,200,await restaurantBranding(req,env,actor,access,image[1]));
   }catch(e){return respond(req,env,e instanceof ApiError?e.status:503,{error:e instanceof ApiError?e.code:'IMAGE_CHANGE_NOT_CONFIRMED'});}
  }
  const r=await base.fetch(req,env,ctx);
  if(req.method!=='GET'||!r.ok||!r.headers.get('Content-Type')?.startsWith('text/html'))return r;
  let body=r.body;if(r.headers.get('Content-Encoding')==='gzip')body=body.pipeThrough(new DecompressionStream('gzip'));
  let html=await new Response(body).text();
  if(['/restaurantes','/restaurantes/'].includes(u.pathname)){
   html=html.replace(/(<script\b[^>]*type="module"[^>]*src=")[^"]+("[^>]*>)/i,'$1'+prefix+js+'$2');
   html=html.replace(/(<link\b[^>]*rel="stylesheet"[^>]*href=")[^"]*(?:\/assets\/|\/qa-app-assets[^/]*\/)[^"]+\.css("[^>]*>)/i,'$1'+prefix+css+'$2');
  }
  html=html.replace('</head>','<meta name="dvolada-online-release" content="1.0.8-pruebas"></head>');
  const h=new Headers(r.headers);for(const k of ['Content-Encoding','Content-Length','ETag','Content-MD5','Digest'])h.delete(k);h.set('Cache-Control','no-store');
  return new Response(html,{status:r.status,headers:h});
 }};
}
