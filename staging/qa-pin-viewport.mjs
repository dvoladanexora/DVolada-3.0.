export function wrapPinViewport(base,css,js){
 const host='dvolada-qa.dvoladanexora.workers.dev';
 const style='/repartidores/qa-pin-viewport-20261214.css',script='/repartidores/qa-pin-viewport-20261214.js';
 return {...base,async fetch(req,env,ctx){
  const u=new URL(req.url),safe=u.origin==='https://'+host&&env.DVOLADA_QA_HOST===host&&!env.BETA_DB&&!env.DVOLADA_BETA_HOST;
  if(safe&&['GET','HEAD'].includes(req.method)&&(u.pathname===style||u.pathname===script)){
    const sheet=u.pathname===style;
    return new Response(req.method==='HEAD'?null:sheet?css:js,{headers:{'Content-Type':sheet?'text/css; charset=utf-8':'application/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  const res=await base.fetch(req,env,ctx);
  if(!safe||req.method!=='GET'||u.pathname!=='/repartidores/'||!res.ok||!res.headers.get('Content-Type')?.includes('text/html'))return res;
  return new HTMLRewriter().on('meta[name="viewport"]',{element(el){
    const c=el.getAttribute('content')||'';if(!/(?:^|,)\s*minimum-scale\s*=/i.test(c))el.setAttribute('content',c+',minimum-scale=1');
  }}).on('head',{element(el){el.append('<link rel="stylesheet" href="'+style+'"><script defer src="'+script+'"><\/script>',{html:true});}}).transform(res);
 }};
}
