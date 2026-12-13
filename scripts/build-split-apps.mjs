import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { CUSTOMER_ACCOUNT, DVOLADA_APPS, appAt } from '../src/dvolada-apps.js';
if(process.env.VITE_DVOLADA_LIVE_MODE==='true'){
 const base=await readFile('dist/index.html','utf8');
 const sw=await readFile('dist/sw.js','utf8');
 const paths={bag:'M26 43h48l5 35H21zm12 0v-8a12 12 0 0 1 24 0v8',store:'M24 46h52l-6-17H30zm4 0v32h44V46M46 78V57h14v21',bike:'M36 74a11 11 0 1 0-22 0 11 11 0 1 0 22 0m50 0a11 11 0 1 0-22 0 11 11 0 1 0 22 0M25 74l13-24h24l13 24M40 74h13l12-36h10M32 50h13'};
 const allRoutes=[...DVOLADA_APPS.map(a=>a.path),CUSTOMER_ACCOUNT];
 for(const route of allRoutes){
  const {path,name,shortName,description,color,icon}=appAt(route);
  const dir='dist'+route;
  await mkdir(dir,{recursive:true});
  const html=base
   .replace(/<title>[^<]*<\/title>/,'<title>'+name+'</title>')
   .replace(/content="#f26732"/, 'content="'+color+'"')
   .replace(/content="Dvolada"/g,'content="'+name+'"')
   .replace(/(<meta name="description" content=")[^"]+/, '$1'+description)
   .replaceAll('/manifest-live.webmanifest',path+'manifest.webmanifest')
   .replaceAll('/icon-clean-192.png',path+'icon-192.png');
  await writeFile(dir+'index.html',html);
  if(route!==path)continue;
  const icons=[192,512].map(n=>({src:path+'icon-'+n+'.png',sizes:n+'x'+n,type:'image/png',purpose:'any'}));
  const manifest={id:path,start_url:path,scope:path,name,short_name:shortName,description,lang:'es-HN',display:'standalone',theme_color:color,background_color:'#faf9f6',icons};
  await writeFile(dir+'manifest.webmanifest',JSON.stringify(manifest)+'\n');
  for(const n of [192,512]){
   const image='<svg xmlns="http://www.w3.org/2000/svg" width="'+n+'" height="'+n+'" viewBox="0 0 100 100"><rect width="100" height="100" fill="'+color+'"/><path d="'+paths[icon]+'" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
   await sharp(Buffer.from(image)).png().toFile(dir+'icon-'+n+'.png');
  }
  const optional=allRoutes.filter(r=>r.startsWith(path)).concat([path+'manifest.webmanifest',...icons.map(i=>i.src)]);
  const content=sw
   .replace("const APP_SCOPE=null;",'const APP_SCOPE='+JSON.stringify(path)+';')
   .replace("const APP_FILES=[];",'const APP_FILES='+JSON.stringify(optional)+';')
   .replace("'dvolada-shell-", "'dvolada-app-"+path.slice(1,-1)+"-");
  await writeFile(dir+'sw.js',content);
 }
}
