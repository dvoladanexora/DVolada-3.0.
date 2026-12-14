function __dvOrderPrefsWrap(base,js,css){
 const origin='https://dvolada-qa.dvoladanexora.workers.dev',path='/qa-order-prefs-20261214';
 return {...base,async fetch(req,env,ctx){
  const u=new URL(req.url),safe=u.origin===origin&&env.DVOLADA_QA_HOST===u.hostname&&!env.BETA_DB&&!env.DVOLADA_BETA_HOST;
  if(safe&&['GET','HEAD'].includes(req.method)&&[path+'.js',path+'.css'].includes(u.pathname)){
   const cs=u.pathname.endsWith('.css');return new Response(req.method==='HEAD'?null:cs?css:js,{headers:{'Content-Type':cs?'text/css; charset=utf-8':'application/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  const res=await base.fetch(req,env,ctx);
  if(!safe||req.method!=='GET'||!['/cliente/','/cliente/cuenta/'].includes(u.pathname)||!res.ok||!res.headers.get('Content-Type')?.includes('text/html'))return res;
  return new HTMLRewriter().on('head',{element(n){n.prepend('<link rel="stylesheet" href="'+path+'.css"><script src="'+path+'.js"><\/script>',{html:true});}}).transform(res);
 }};
}