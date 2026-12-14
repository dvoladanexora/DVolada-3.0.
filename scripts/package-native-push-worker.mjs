import {readFile,readdir,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
const args=Object.fromEntries(process.argv.slice(2).reduce((a,v,i,all)=>i%2?a:[...a,[v,all[i+1]]],[]));
if(!args['--source']||!args['--out'])throw Error('Provide --source and --out');
const base=await readFile(args['--source'],'utf8');
const expected='export default __dvoladaNativeEntry.wrap(__dvoladaNativeBase);';
if(base.split(expected).length!==2)throw Error('Unexpected deployed worker; review before adapting');
const assets={};
const prefix='/native/push-ui/v1.0.5/';
for(const name of await readdir('dist/assets')){
 if(!/\.(js|css)$/.test(name))continue;
 const type=name.endsWith('.js')?'application/javascript; charset=utf-8':'text/css; charset=utf-8';
 assets[prefix+'assets/'+name]=[type,gzipSync(await readFile('dist/assets/'+name)).toString('base64')];
}
const pages={};
for(const path of ['/cliente/','/cliente/cuenta/','/restaurantes/','/repartidores/']){
 pages[path]=gzipSync((await readFile('dist'+path+'index.html','utf8')).replaceAll('"/assets/','"'+prefix+'assets/')).toString('base64');
}
const wrapped=await build({stdin:{resolveDir:process.cwd(),contents:`
import {nativePushIdentity} from './backend/src/native-push-identity.js';
const pages=${JSON.stringify(Object.keys(pages))};
export function wrap(base){return {...base,async fetch(req,env,ctx){const u=new URL(req.url);if(u.origin!=='https://dvolada-qa.dvoladanexora.workers.dev')return base.fetch(req,env,ctx);const native=(req.headers.get('User-Agent')||'').split(' ').includes('DvoladaAndroid/1.0.5');if(native&&u.pathname==='/api/v1/push/identity'&&req.method==='POST')return nativePushIdentity(req,env,base,ctx);if(['GET','HEAD'].includes(req.method)&&(u.pathname.startsWith(${JSON.stringify(prefix)})||native&&pages.includes(u.pathname))){if(!env.DVOLADA_QA_NATIVE_UI)return new Response('QA UI pending',{status:503});return env.DVOLADA_QA_NATIVE_UI.fetch(req)}return base.fetch(req,env,ctx)}}}
`},bundle:true,minify:true,format:'iife',globalName:'__dvoladaPushEntry',write:false});
const ui=await build({stdin:{contents:`const assets=${JSON.stringify(assets)},pages=${JSON.stringify(pages)};export default {fetch(request){const path=new URL(request.url).pathname;if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});const resource=assets[path]||(pages[path]?['text/html; charset=utf-8',pages[path]]:null);if(!resource)return new Response(null,{status:404});const bytes=Uint8Array.from(atob(resource[1]),c=>c.charCodeAt(0));return new Response(request.method==='HEAD'?null:bytes,{encodeBody:'manual',headers:{'Content-Type':resource[0],'Content-Encoding':'gzip','Cache-Control':pages[path]?'no-store':'public, max-age=31536000, immutable','Vary':'User-Agent','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:"+(!['/restaurantes/'].includes(path)?'':' https://tile.openstreetmap.org')+"; connect-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}})}}`},minify:true,format:'esm',write:false});
const output=base.replace(expected,'const __dvoladaPushBase=__dvoladaNativeEntry.wrap(__dvoladaNativeBase);')+'\n'+wrapped.outputFiles[0].text+'\nexport default __dvoladaPushEntry.wrap(__dvoladaPushBase);\n';
const compressedBytes=gzipSync(output).byteLength;
if(compressedBytes>3*1024*1024)throw Error('Worker exceeds conservative budget: '+compressedBytes);
await writeFile(args['--out'],output);
await writeFile(args['--out']+'.adapter.mjs',wrapped.outputFiles[0].text);
await writeFile(args['--out']+'.ui.mjs',ui.outputFiles[0].text);
await writeFile(args['--out']+'.json',JSON.stringify({baseSha256:createHash('sha256').update(base.trimEnd()).digest('hex'),outputSha256:createHash('sha256').update(output).digest('hex'),compressedBytes,existingApiPreserved:true,existingWebUiPreserved:true,nativeVersion:'1.0.5'},null,2)+'\n');
console.log('Native push QA overlay packaged:',compressedBytes,'compressed bytes');
