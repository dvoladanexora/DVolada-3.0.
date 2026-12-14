
function __dvRestaurantNavLast(base){
 const host='dvolada-qa.dvoladanexora.workers.dev';
 const route=/^\/qa-app-assets-20261214-r[23]\/r[wn]\/index-C28-hW_W\.js$/;
 const before="Object.entries({active:[\"Pedidos\",Ei],menu:[\"Menú\",YE],cash:[\"Caja\",vg],settings:[\"Configuración\",cv],kitchen:[\"Cocina\",Zd],history:[\"Historial\",Rp],...k?{settlements:[\"Liquidaciones\",Ao]}:{}}).map(",after="Object.entries({active:[\"Pedidos\",Ei],menu:[\"Menú\",YE],cash:[\"Caja\",vg],kitchen:[\"Cocina\",Zd],history:[\"Historial\",Rp],...k?{settlements:[\"Liquidaciones\",Ao]}:{},settings:[\"Configuración\",cv]}).map(";
 return {...base,async fetch(req,env,ctx){
  const u=new URL(req.url);
  const result=await base.fetch(req,env,ctx);
  if(req.method!=='GET'||u.origin!=='https://'+host||env.DVOLADA_QA_HOST!==host||env.BETA_DB||env.DVOLADA_BETA_HOST||!route.test(u.pathname)||u.search||result.status!==200||!/javascript/.test(result.headers.get('content-type')||''))return result;
  const js=await result.text(), first=js.indexOf(before), next=first>=0&&first===js.lastIndexOf(before)?js.replace(before,after):js;
  const headers=new Headers(result.headers);
  for(const h of ['Content-Length','Content-Encoding','ETag','Last-Modified'])headers.delete(h);
  headers.set('Cache-Control','no-store');
  return new Response(next,{status:result.status,headers});
 }};
}