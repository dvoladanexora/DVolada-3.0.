import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { CUSTOMER_ACCOUNT, DVOLADA_APPS, appAt } from '../src/dvolada-apps.js';
if(process.env.VITE_DVOLADA_LIVE_MODE==='true'){
 const base=await readFile('dist/index.html','utf8');
 const sw=await readFile('dist/sw.js','utf8');

 const allRoutes=[...DVOLADA_APPS.map(a=>a.path),CUSTOMER_ACCOUNT];
 for(const route of allRoutes){
  const {path,name,shortName,description,color}=appAt(route);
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
   await sharp('public/branding/v1.0.2/'+appAt(route).audience+'-icon.png').resize(n,n).png().toFile(dir+'icon-'+n+'.png');
  }
  const optional=allRoutes.filter(r=>r.startsWith(path)).concat([path+'manifest.webmanifest',...icons.map(i=>i.src)]);
  const content=sw
   .replace("const APP_SCOPE=null;",'const APP_SCOPE='+JSON.stringify(path)+';')
   .replace("const APP_FILES=[];",'const APP_FILES='+JSON.stringify(optional)+';')
   .replace("'dvolada-shell-", "'dvolada-app-"+path.slice(1,-1)+"-");
  await writeFile(dir+'sw.js',content);
 }
}
