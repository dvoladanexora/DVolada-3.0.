import {ApiError,respond,requireUuid} from '../backend/src/security.js';
import {publishRequestedSpot} from '../backend/src/commercial-control.js';
const origin='https://dvolada-qa.dvoladanexora.workers.dev';
export function wrapFourAppOperations(base,{css,script}){
 return {...base,async fetch(req,env,ctx){
  const u=new URL(req.url);
  if(u.origin!==origin||env.DVOLADA_QA_HOST!==u.hostname||env.BETA_DB||env.DVOLADA_BETA_HOST)return base.fetch(req,env,ctx);
  const assets={'/qa/four-app-operations/v1/polish.css':['text/css; charset=utf-8',css],'/qa/four-app-operations/v1/control.js':['application/javascript; charset=utf-8',script]};
  if(assets[u.pathname]&&['GET','HEAD'].includes(req.method)){
   const [type,body]=assets[u.pathname];return new Response(req.method==='HEAD'?null:body,{headers:{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
  }
  const publish=/^\/api\/v1\/admin\/control\/spot-requests\/([0-9a-f-]{36})\/publish$/.exec(u.pathname);
  if(publish){
   try{
    if(req.method!=='POST')throw new ApiError(405,'METHOD_NOT_ALLOWED');
    if(req.headers.get('Origin')!==origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
    if(req.headers.get('X-Dvolada-Admin')!=='1')throw new ApiError(401,'SESSION_REQUIRED');
    const headers=new Headers(req.headers);headers.delete('Content-Type');headers.delete('Content-Length');
    const auth=await base.fetch(new Request(origin+'/api/v1/auth/me',{headers}),env,ctx);
    if(!auth.ok)throw new ApiError(auth.status===401?401:403,'SESSION_REQUIRED');
    const me=await auth.json();if(me?.user?.role!=='platform_admin'||(!me.user.googleAdmin&&!me.user.privilegedPasskey))throw new ApiError(403,'ROLE_FORBIDDEN');
    const result=await publishRequestedSpot(req,env,{userId:requireUuid(me.user.id),role:'platform_admin',googleAdmin:me.user.googleAdmin,privilegedPasskey:me.user.privilegedPasskey},publish[1]);
    return respond(req,env,200,result);
   }catch(e){return respond(req,env,e instanceof ApiError?e.status:503,{error:e instanceof ApiError?e.code:'PUBLICATION_NOT_CONFIRMED'});}
  }
  const r=await base.fetch(req,env,ctx);
  if(req.method==='GET'&&u.pathname==='/api/v1/admin/control/spots/requests'&&r.ok){
   const data=await r.json(),ids=(data.requests||[]).filter(row=>row.status==='accepted').map(row=>requireUuid(row.id));
   if(ids.length){
    const {results=[]}=await env.DB.prepare('SELECT id,active FROM commercial_spots WHERE id IN ('+ids.map(()=>'?').join(',')+')').bind(...ids).all();
    const published=new Map(results.map(row=>[row.id,row.active]));
    for(const row of data.requests)if(published.has(row.id)){row.published_spot_id=row.id;row.published_spot_active=published.get(row.id)}
   }
   return respond(req,env,200,data);
  }
  if(req.method!=='GET'||!r.ok||!r.headers.get('Content-Type')?.startsWith('text/html')||!['/','/cliente/','/cliente/cuenta/','/restaurantes/','/repartidores/','/cuenta','/cuenta/','/pruebas','/pruebas/'].includes(u.pathname))return r;
  let body=r.body;if(r.headers.get('Content-Encoding')==='gzip')body=body.pipeThrough(new DecompressionStream('gzip'));
  const html=await new Response(body).text();
  const h=new Headers(r.headers);for(const k of ['Content-Encoding','Content-Length','ETag','Content-MD5','Digest'])h.delete(k);h.set('Cache-Control','no-store');
  if(html.includes('/qa/four-app-operations/v1/control.js'))return new Response(html,{status:r.status,headers:h});
  const polished=html.replace(/<head(?:\s[^>]*)?>/i,m=>m+'<script src="/qa/four-app-operations/v1/control.js"></script>').replace(/<\/head>/i,'<link rel="stylesheet" href="/qa/four-app-operations/v1/polish.css"></head>');
  return new Response(polished,{status:r.status,headers:h});
 }};
}
