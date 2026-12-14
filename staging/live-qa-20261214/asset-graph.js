function __dvAssetGraph(base){
 const host='dvolada-qa.dvoladanexora.workers.dev',prefix='/qa-app-assets-20261214-r1/';
 const pages=new Map([['/cliente/','c'],['/cliente/cuenta/','c'],['/repartidores/','d'],['/restaurantes/','r']]);
 const entry='index-C28-hW_W.js';
 const rawPath=/^\/(native\/push-ui\/v1\.0\.5\/)?assets\/([A-Za-z0-9_.-]+\.(?:m?js|css|woff2?|png|svg|webp|jpe?g))$/i;
 return {...base,async fetch(req,env,ctx){
  const u=new URL(req.url),safe=u.origin==='https://'+host&&env.DVOLADA_QA_HOST===host&&!env.BETA_DB&&!env.DVOLADA_BETA_HOST;
  if(!safe||!['GET','HEAD'].includes(req.method))return base.fetch(req,env,ctx);
  if(u.pathname.startsWith(prefix)){
   const m=/^([cdr])([wn])\/([A-Za-z0-9_.-]+\.(?:m?js|css|woff2?|png|svg|webp|jpe?g))$/i.exec(u.pathname.slice(prefix.length));
   if(!m||u.search)return new Response(null,{status:404});
   const [,role,mode,file]=m,target=new URL((mode==='n'?'/native/push-ui/v1.0.5':'')+'/assets/'+file,u);
   if(file===entry){
    if(role!=='r')target.searchParams.set('qa-pin','pin-20261214-r1');
    target.searchParams.set('qa-budget','budget-20261214-r1');
    if(role==='d')target.searchParams.set('dv-earnings','20261214-r1');
   }
   const h=new Headers(req.headers);for(const key of ['If-None-Match','If-Modified-Since','Range','If-Range','Authorization','Cookie','X-Client-Account','X-Dvolada-Admin'])h.delete(key);
   const result=await base.fetch(new Request(target,{method:'GET',headers:h}),env,ctx);
   if(!result.ok)return req.method==='HEAD'?new Response(null,{status:result.status,headers:result.headers}):result;
   const headers=new Headers(result.headers);headers.delete('Content-Length');
   if(file===entry)headers.set('Cache-Control','public, max-age=300');
   return new Response(req.method==='HEAD'?null:result.body,{status:result.status,headers});
  }
  const res=await base.fetch(req,env,ctx),role=pages.get(u.pathname);
  if(!role||req.method!=='GET'||!res.ok||!res.headers.get('content-type')?.includes('text/html'))return res;
  function link(el,attr){
   const value=el.getAttribute(attr);if(!value)return;const raw=new URL(value,u),m=rawPath.exec(raw.pathname);
   if(raw.origin===u.origin&&m)el.setAttribute(attr,prefix+role+(m[1]?'n':'w')+'/'+m[2]);
  }
  return new HTMLRewriter().on('script[type="module"][src]',{element(el){link(el,'src')}}).on('link[rel="modulepreload"][href]',{element(el){link(el,'href')}}).transform(res);
 }};
}