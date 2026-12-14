import {createBuyerLocationUI} from './buyer-ui.mjs';
function __dvBuyerClientPatch(source){
 const r=(from,to)=>{const i=source.indexOf(from);if(i===-1||source.indexOf(from,i+from.length)!==-1)throw new Error('Buyer GPS asset incompatible: '+from.slice(0,90));source=source.slice(0,i)+to+source.slice(i+from.length)};
 r('signal:k,publicAffiliation:I=!1}={}){const R=S?', 'signal:k,keepalive:__dvBuyerKeepalive=!1,publicAffiliation:I=!1}={}){const R=S?');
 r('cache:"no-store",signal:k,...C===void 0?{}:{body:JSON.stringify(C)}})', 'cache:"no-store",signal:k,keepalive:__dvBuyerKeepalive,...C===void 0?{}:{body:JSON.stringify(C)}})');
 r('const g=u=>encodeURIComponent(u);return{submitAppReport:', 'const g=u=>encodeURIComponent(u);return{buyerLocation:(role,id,method,body,restaurantId,keepalive,signal)=>{if(!["customer","restaurant","courier"].includes(role))throw Error("Invalid buyer GPS role");return f("/api/v1/"+role+"/orders/"+g(id)+"/buyer-location",{method,body,restaurantId,keepalive,signal})},submitAppReport:');
 r('Ge={pinView:he=>e.createElement(jp,{api:ae,order:he,offline:te})', 'Ge={buyerLocationView:he=>e.createElement(__dvBuyerOwner,{api:ae,order:he,offline:te}),pinView:he=>e.createElement(jp,{api:ae,order:he,offline:te})');
 r('e.createElement(jp,{api:ae,order:b,offline:te})','e.createElement(jp,{api:ae,order:b,offline:te}),e.createElement(__dvBuyerOwner,{api:ae,order:b,offline:te})');
 r('(R=n.pinView)==null?void 0:R.call(n,S),','(R=n.pinView)==null?void 0:R.call(n,S),n.buyerLocationView?.(S),');
 r('Ot&&e.createElement(qe,{kind:"secondary",disabled:te,onClick:()=>me({id:b.id,mode:"restaurant"})},"Chat con cliente")','Ot&&e.createElement(__dvBuyerViewer,{api:ae,order:b,scope:"restaurant",restaurantId:Me,offline:te}),Ot&&e.createElement(qe,{kind:"secondary",disabled:te,onClick:()=>me({id:b.id,mode:"restaurant"})},"Chat con cliente")');
 r('f&&Ud(n)&&e.createElement(Sh,{api:i,orderId:n.id,offline:p}),e.createElement("details",null,e.createElement("summary",null,"Direcciones y contacto")','f&&Ud(n)&&e.createElement(Sh,{api:i,orderId:n.id,offline:p}),e.createElement(__dvBuyerViewer,{api:i,order:n,scope:"courier",offline:p}),e.createElement("details",null,e.createElement("summary",null,"Direcciones y contacto")');
 return __DV_BUYER_UI_PREFIX__+'\n'+source;
}
const __DV_BUYER_UI_PREFIX__=[
 'const __dvCreateBuyerUI='+createBuyerLocationUI.toString()+';',
 'let __dvBuyerUI;',
 'function __dvBuyerOwner(props){return (__dvBuyerUI??=__dvCreateBuyerUI(m)).Owner(props)}',
 'function __dvBuyerViewer(props){return (__dvBuyerUI??=__dvCreateBuyerUI(m)).Viewer(props)}',
].join('\n');
function __dvBuyerAssetOverlay(base){
 return {...base,async fetch(req,env,ctx){
  const result=await base.fetch.call(base,req,env,ctx);
  const u=new URL(req.url);
  if(u.hostname!=='dvolada-qa.dvoladanexora.workers.dev'||env.DVOLADA_QA_HOST!==u.hostname||env.BETA_DB||env.DVOLADA_BETA_HOST||
    req.method!=='GET'||!result.ok||!/^\/qa-app-assets-\d+-r\d+\/(?:c|d|r)[wn]\/index-[A-Za-z0-9_-]+\.js$/.test(u.pathname))return result;
  const text=await result.text();
  let next;try{next=__dvBuyerClientPatch(text)}catch(err){console.error(String(err));next=text}
  const headers=new Headers(result.headers);
  for(const key of ['content-length','content-encoding','etag','last-modified'])headers.delete(key);
  headers.set('Cache-Control','no-store');
  return new Response(next,{status:result.status,headers});
 }};
}
export function addBuyerClient(source){
 const tail=source.match(/^export default (.+);$/m);if(!tail)throw Error('Buyer GPS client: no export');
 return source.replace(tail[0],'const __DV_BUYER_UI_PREFIX__='+JSON.stringify(__DV_BUYER_UI_PREFIX__)+';\n'+[__dvBuyerClientPatch,__dvBuyerAssetOverlay].map(String).join('\n')+'\nexport default __dvBuyerAssetOverlay('+tail[1]+');');
}
export const buyerCandidateAsset=__dvBuyerClientPatch;
