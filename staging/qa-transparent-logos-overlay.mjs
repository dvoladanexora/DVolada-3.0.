// QA-only presentation fix on top of both the current web UI and the Android 1.0.5 HTML service.
// An external stylesheet is same-origin under existing CSP; the backend and bindings are unmodified.
const __dvTransparentStyle='/branding/v1.0.2/transparent-logos-20261214.css';
const __dvTransparentCss=`img.dvolada-role-logo[data-dvolada-brand-kind="logo"]{background:transparent!important;border-radius:0;filter:drop-shadow(0 0 .8px #fff8) drop-shadow(0 1px 1.5px #0006)!important}
[data-theme="dark"] img.dvolada-role-logo[data-dvolada-brand-kind="logo"],.dv-welcome-mode img.dvolada-role-logo[data-dvolada-brand-kind="logo"]{filter:drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fffc)!important}`;
const __dvTransparentRoutes=new Set(['/','/cliente/','/cliente/cuenta/','/restaurantes/','/repartidores/','/cuenta','/cuenta/']);
function __dvWithTransparentLogo(base){
 return {...base,async fetch(request,env,ctx){
  const url=new URL(request.url),method=request.method;
  if(url.origin!=='https://dvolada-qa.dvoladanexora.workers.dev'||!['GET','HEAD'].includes(method))return base.fetch(request,env,ctx);
  if(url.pathname===__dvTransparentStyle)return new Response(method==='HEAD'?null:__dvTransparentCss,{headers:{'Content-Type':'text/css; charset=utf-8','Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}});
  const res=await base.fetch(request,env,ctx);
  if(method!=='GET'||!__dvTransparentRoutes.has(url.pathname)||res.status!==200||!res.headers.get('Content-Type')?.startsWith('text/html'))return res;
  try{
   // Only known, small, static HTML entry points. The native UI Service returns manual gzip.
   const reader=res.clone().body?.getReader();if(!reader)return res;
   const chunks=[];let size=0;
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){void reader.cancel();return res}chunks.push(value)}
   let raw=new Uint8Array(size),i=0;for(const chunk of chunks){raw.set(chunk,i);i+=chunk.byteLength}
   if(raw[0]===31&&raw[1]===139)raw=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
   const html=new TextDecoder().decode(raw);
   if(!html.includes('</head>')||html.includes(__dvTransparentStyle))return res;
   const h=new Headers(res.headers);
   for(const k of ['Content-Encoding','Content-Length','ETag','Content-MD5','Digest'])h.delete(k);
   return new Response(html.replace('</head>','<link rel="stylesheet" href="'+__dvTransparentStyle+'"></head>'),{status:200,headers:h});
  }catch{return res}
 }};
}

export {__dvWithTransparentLogo as wrapTransparentDvoladaLogos};
