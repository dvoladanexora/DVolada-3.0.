import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
const base = new URL('.',import.meta.url);
const url = p => new URL(p,base);
let html = await readFile(url('../app/src/main/assets/index.html'),'utf8');
function patch(before,after){
  if(html.split(before).length!==2)throw new Error('Expected unique Android asset anchor: '+before.slice(0,90));
  html=html.replace(before,after);
}
patch('<title>Dvolada Pulpe Go | Tu negocio, de volada</title><link rel="manifest" href="manifest.webmanifest">','<title>NexPunto · Caja e inventario</title><link rel="manifest" href="./manifest.webmanifest"><link rel="icon" type="image/png" href="./icon-192.png">');
const lockup='<strong>Dvolada</strong><small>Pulpe Go · Nexora System</small>';
if (html.split(lockup).length!==4) throw new Error('Unexpected legacy label count');
html=html.replaceAll(lockup,'<strong>NexPunto</strong><small>Caja e inventario</small>')
 .replaceAll(' alt="Dvolada"',' alt=""').replaceAll('Dvolada Pulpe Go','NexPunto');
patch('</script></head><body><div class="shell">','</script><link rel="stylesheet" href="./web.css"><script type="module" src="./web.mjs"></script></head><body><aside class="pulpe-web-banner" aria-label="Modo demostración"><strong>NexPunto · Caja e inventario</strong><span>Demostración. Solo datos ficticios de este navegador. No usar para ventas reales.</span><a href="./nube.html">Respaldo en nube</a></aside><div class="shell">');
patch("const KEY='dvolada-v1',", "const KEY='pulpe-go-pwa-demo-v1',");
patch("db=(raw?JSON.parse(raw):null)||initial(true)", "db=(raw?JSON.parse(raw):null)||initial(true);if(db.demo!==true)db=initial(true)");
patch("function save(action){try{if(action)", "function save(action){try{if(db.demo!==true)throw Error('Solo demostración');if(action)");
patch("let localAccount={name:'',role:'admin'};", "let localAccount={name:'Operador de prueba',role:'admin'};");
patch("el.innerHTML=html+'<p>Instala la versión Android 1.5 o posterior.</p>';", "el.innerHTML=html+'<p>Esta edición usa datos ficticios que nunca se envían a Supabase.</p><p><a href=\"./nube.html\">Ver estado del respaldo en la nube</a></p>';");

const manifest={id:'./',name:'NexPunto',short_name:'NexPunto',description:'Caja e inventario. Demostración sin datos reales.',lang:'es-HN',start_url:'./',scope:'./',display:'standalone',theme_color:'#221101',background_color:'#f9f4ed',icons:[192,512].map(n=>({src:'./icon-'+n+'.png',sizes:n+'x'+n,type:'image/png',purpose:'any'}))};
const built=new Map([['index.html',html],['manifest.webmanifest',JSON.stringify(manifest,null,2)]]);
for(const f of ['nube.html','web.css','web.mjs','cloud-page.mjs','cloud-client.mjs','cloud-config.mjs','icon-192.png','icon-512.png']){
  built.set(f,await readFile(url('src/'+f)));
}
const hash = createHash('sha256');
for(const [f,data] of built)hash.update(f).update(data);
const files=['./',...Array.from(built.keys(),k=>'./'+k)].filter(f=>!['./nube.html','./cloud-page.mjs','./cloud-client.mjs','./cloud-config.mjs'].includes(f));
const sw=(await readFile(url('src/sw.js'),'utf8')).replace('__CACHE__',hash.digest('hex').slice(0,16)).replace('__STATIC__',JSON.stringify(files));
await mkdir(url('dist/'),{recursive:true});
for(const [f,data] of built)await writeFile(url('dist/'+f),data);
await writeFile(url('dist/sw.js'),sw);
await copyFile(url('src/_headers'),url('dist/_headers'));
console.log('NexPunto web assets ready in pwa/dist (synthetic local mode; cloud disabled).');
