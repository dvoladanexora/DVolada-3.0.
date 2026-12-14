import {makeBuyerLiveBackend} from './buyer-backend.mjs';
// Edits must apply with the ordinary authentication + role code still around them.
export function addBuyerRoutes(source,{enableCleanup=true}={}){
 const auth='let L=/^\\/api\\/v1\\/(customer|restaurant|courier)\\/app-reports$/.exec(n);';
 const rest='let Q=await qc(t,e,w);if(we(Q.staff_role,["owner","manager","kitchen","cashier"]),h)';
 const replace=(search,value)=>{
  const i=source.indexOf(search);
  if(i<0||source.indexOf(search,i+search.length)>=0)throw Error('Buyer GPS: incompatible deployment, target '+search);
  source=source.slice(0,i)+value+source.slice(i+search.length);
 };
 replace(auth,`if(n.endsWith('/buyer-location')&&!n.startsWith('/api/v1/restaurant/')){
  const __buyerGPS=await __dvBuyerLive.route(t,e,w,n,n.startsWith('/api/v1/courier/')?'courier':'customer');
  if(__buyerGPS)return __buyerGPS;
 }`+auth);
 replace(rest,`let Q=await qc(t,e,w);if(n.endsWith('/buyer-location')){
  const __buyerGPS=await __dvBuyerLive.route(t,e,w,n,'restaurant',Q);if(__buyerGPS)return __buyerGPS;
 }if(we(Q.staff_role,["owner","manager","kitchen","cashier"]),h)`);
 const tail=source.match(/^export default (.+);$/m);
 if(!tail)throw Error('Buyer GPS: no unique module export');
 const head='const __dvBuyerLive = ('+makeBuyerLiveBackend.toString()+')({readJson:P,ApiError:f,requireRole:_});\n';
 const wrap=enableCleanup?`function __dvBuyerLiveRuntime(base){return {...base,
  async scheduled(controller,env,ctx){
    if(env.DVOLADA_QA_HOST==='dvolada-qa.dvoladanexora.workers.dev'&&!env.BETA_DB&&!env.DVOLADA_BETA_HOST)
     ctx.waitUntil(__dvBuyerLive.cleanup(env).catch(()=>console.error(JSON.stringify({service:'dvolada-online',event:'buyer_live_cleanup_failed'}))));
    if(typeof base.scheduled==='function')return base.scheduled.call(base,controller,env,ctx);
  }
 };}\n`:'';
 replace(tail[0],head+wrap+'export default '+(enableCleanup?'__dvBuyerLiveRuntime('+tail[1]+')':tail[1])+';');
 return source;
}
