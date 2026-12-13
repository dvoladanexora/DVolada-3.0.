import {readFile,writeFile,readdir} from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import sharp from 'sharp';

// Update static presentation in an exact downloaded deployment. Never rebuild or
// replace its API implementation from a potentially older local checkout.
const options=Object.fromEntries(process.argv.slice(2).reduce((pairs,arg,i,args)=>i%2?pairs:[...pairs,[arg,args[i+1]]],[]));
const input=options['--source'],output=options['--out'],version=options['--version'];
if(!input||!output||!/^[a-f0-9]{40}$/.test(version||''))throw Error('Provide --source, --out and a 40-character --version');
const source=await readFile(input,'utf8');
const marker=source.indexOf('={"/index.html":'),end=source.indexOf('}',marker);
if(marker<0||end<marker)throw Error('Unsupported deployed asset table');
const before=source.slice(0,marker+1),after=source.slice(end+1);
const assets=JSON.parse(source.slice(marker+1,end+1));
const decode=entry=>gunzipSync(Buffer.from(entry[1],'base64'));
const encode=(type,bytes)=>[type,gzipSync(bytes).toString('base64')];
const oldVersion=JSON.parse(decode(assets['/version.json']).toString()).version;
const root='/branding/v1.0.2/';
const changed=[];
const put=(path,type,bytes)=>{assets[path]=encode(type,bytes);changed.push(path)};
for(const file of await readdir('public'+root)){
 if(file.endsWith('.webp'))continue;
 if(file.endsWith('-logo.png')){
  put(root+file.replace(/\.png$/,'.webp'),'image/webp',await sharp('public'+root+file).webp({lossless:true,effort:6}).toBuffer());
 }else if(file==='control-icon.png'||file.endsWith('.json')){
  put(root+file,file.endsWith('.png')?'image/png':'application/json',await readFile('public'+root+file));
 }else if(!file.endsWith('-icon.png'))throw Error('Unexpected branding input '+file);
}
put(root+'role-branding.js','application/javascript; charset=utf-8',await readFile('src/role-branding.js'));
put(root+'role-branding.css','text/css; charset=utf-8',await readFile('src/role-branding.css'));
for(const [path,entry] of Object.entries(assets)){
 if(entry[0].startsWith('text/html')){
  let html=decode(entry).toString();
  if(!html.includes('</head>'))throw Error('Missing HTML head: '+path);
  if(html.includes('role-branding.js'))throw Error('Branding already present: inspect before updating');
  html=html.replace('</head>','<link rel="stylesheet" href="'+root+'role-branding.css"><script defer src="'+root+'role-branding.js"></script></head>');
  put(path,entry[0],Buffer.from(html));
 }
 if(path.endsWith('/sw.js')){
  const old=decode(entry).toString(),updated=old.replaceAll(oldVersion,version);
  if(updated===old)throw Error('Worker cache marker not found: '+path);
  put(path,entry[0],Buffer.from(updated));
 }
}
for(const [role,path] of [['customer','cliente'],['restaurant','restaurantes'],['courier','repartidores']]){
 const icon=await readFile('public'+root+role+'-icon.png');
 for(const size of [192,512])put('/'+path+'/icon-'+size+'.png','image/png',await sharp(icon).resize(size,size).png().toBuffer());
}
put('/version.json','application/json',Buffer.from(JSON.stringify({version:oldVersion,updatedAt:new Date().toISOString(),branding:'1.0.2',brandingCommit:version})+'\n'));
const rebuilt=before+JSON.stringify(assets)+after;
if(!rebuilt.startsWith(before)||!rebuilt.endsWith(after))throw Error('Code outside static asset table changed');
const compressedBytes=gzipSync(rebuilt).byteLength;
if(compressedBytes>3*1024*1024)throw Error('Branding exceeds the conservative 3 MiB Worker upload budget: '+compressedBytes);
await writeFile(output,rebuilt);
const digest=value=>createHash('sha256').update(value).digest('hex');
const evidence={baseVersion:oldVersion,version,inputSha256:digest(source),outputSha256:digest(rebuilt),apiCodePrefixSha256:digest(before),apiCodeSuffixSha256:digest(after),apiCodeUnchanged:true,compressedBytes,changedAssets:changed};
await writeFile(output+'.json',JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify({baseVersion:oldVersion,version,changedAssets:changed.length,compressedBytes,apiCodeUnchanged:true}));
