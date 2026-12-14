const __dvMapPaths=new Set(['/cliente/','/cliente/cuenta/']);
const __dvMapAsset='/qa-storefront-map-20261214';
function __dvStorefrontMapShell(base,js,css){
 return {...base,async fetch(request,env,ctx){
  const url=new URL(request.url),path=url.pathname,method=request.method;
  if(url.origin!=='https://dvolada-qa.dvoladanexora.workers.dev'||!['GET','HEAD'].includes(method))return base.fetch(request,env,ctx);
  if(path===__dvMapAsset+'.js'||path===__dvMapAsset+'.css'){
   const script=path.endsWith('.js');
   return new Response(method==='HEAD'?null:script?js:css,{headers:{'Content-Type':(script?'application/javascript':'text/css')+'; charset=utf-8','Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}});
  }
  const response=await base.fetch(request,env,ctx);
  if(!__dvMapPaths.has(path)||method!=='GET'||response.status!==200||!response.headers.get('Content-Type')?.startsWith('text/html')||response.headers.has('Content-Encoding'))return response;
  try{
   const body=await response.clone().text();
   if(!body.includes('</head>')||body.length>65536||body.includes(__dvMapAsset))return response;
   const headers=new Headers(response.headers);
   const csp=headers.get('Content-Security-Policy');
   if(!csp?.includes("img-src 'self' data:"))return response;
   if(!csp.includes('https://tile.openstreetmap.org'))headers.set('Content-Security-Policy',csp.replace("img-src 'self' data:","img-src 'self' data: https://tile.openstreetmap.org"));
   for(const n of ['Content-Length','ETag','Content-MD5','Digest'])headers.delete(n);
   return new Response(body.replace('</head>','<link rel="stylesheet" href="'+__dvMapAsset+'.css"><script type="module" src="'+__dvMapAsset+'.js"></script></head>'),{status:200,headers});
  }catch{return response}
 }};
}
export {__dvStorefrontMapShell as wrapStorefrontMapShell};
