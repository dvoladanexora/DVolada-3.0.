function __dvPin4Ui(base,rules){
 const origin='https://dvolada-qa.dvoladanexora.workers.dev', asset='/assets/index-C28-hW_W.js', native='/native/push-ui/v1.0.5'+asset, cache='pin-20261214-r1';
 let latest=new Map();
 return {...base,async fetch(req,env,ctx){
  const url=new URL(req.url), safe=url.origin===origin&&env.DVOLADA_QA_HOST===url.hostname&&!env.BETA_DB&&!env.DVOLADA_BETA_HOST;
  if(safe&&req.method==='GET'&&(url.pathname===asset||url.pathname===native)&&url.search==='?qa-pin='+cache){
   const key=url.pathname;
   if(!latest.has(key)){
    const read=new URL(req.url);read.search='';
    const headers=new Headers(req.headers);
    for(const name of ['If-None-Match','If-Modified-Since','Range','If-Range'])headers.delete(name);
    const result=await base.fetch(new Request(read,{method:'GET',headers}),env,ctx);
    if(result.status!==200||!result.headers.get('Content-Type')?.includes('javascript'))return result;
    const original=await result.text();
    let code=original;
    for(const [from,to] of rules){if(code.split(from).length!==2)return new Response(original,{headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});code=code.replace(from,to);}
    latest.set(key,code);
   }
   return new Response(latest.get(key),{headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'public, max-age=3600, immutable','X-Content-Type-Options':'nosniff'}});
  }
  const res=await base.fetch(req,env,ctx);
  if(!safe||req.method!=='GET'||!['/cliente/cuenta/','/cliente/','/repartidores/'].includes(url.pathname)||!res.ok||!res.headers.get('Content-Type')?.includes('text/html'))return res;
  return new HTMLRewriter().on('script[type="module"][src]',{element(el){
   const src=el.getAttribute('src');if(src===asset||src===native)el.setAttribute('src',src+'?qa-pin='+cache);
  }}).transform(res);
 }};
}