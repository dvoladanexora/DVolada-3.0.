import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
(async()=>{const browser=await chromium.launch({args:['--no-sandbox']});
const page=await browser.newPage(); let cases=0;
const baseline=fs.readFileSync('src/live/live.css','utf8')+'\n'+JSON.parse(fs.readFileSync('staging/runtime-patches/20261214-layout-checkout/restaurant-viewport.overlay.mjs','utf8').match(/const css=("(?:\\.|[^"\\])*");/s)[1]);
const fix=fs.readFileSync('staging/live-overlays/restaurant-nav-fit-20261220-r3.css','utf8');
const labels=['Pedidos','Menú','Caja','Cocina','Más','Historial','Configuración'];
for(const dark of [false,true])for(const width of [320,360,390,480,600,768,1024,1440])for(const count of [2,3,4,5,6,7]){
 await page.setViewportSize({width,height:740});
 const buttons=labels.map((label,i)=>'<button class="dvl-action '+(i?'secondary':'')+'"'+(i>=count?' hidden':'')+'><svg viewBox="0 0 24 24" width="19" height="19"><rect x="4" y="4" width="16" height="16" rx="3"/></svg><span>'+label+'</span></button>').join('');
 await page.setContent('<html data-dv-restaurant-fit data-dv-restaurant-nav-fit '+(dark?'data-theme="dark"':'')+'><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+baseline+'\n'+fix+'</style></head><body><div class="dvl-app dvl-restaurant-shell"><main class="dvl-main"><section class="dvl-restaurant-workspace"><h2>Restaurantes</h2><nav class="dvl-restaurant-nav">'+buttons+'<dialog>Más opciones</dialog></nav></section></main></div></body></html>');
 const m=await page.evaluate(()=>{const n=document.querySelector('.dvl-restaurant-nav'), r=n.getBoundingClientRect(),s=getComputedStyle(n);return {left:r.left,right:r.right,insideLeft:r.left+parseFloat(s.borderLeftWidth)+parseFloat(s.paddingLeft),insideRight:r.right-parseFloat(s.borderRightWidth)-parseFloat(s.paddingRight),buttons:[...n.querySelectorAll('button')].filter(x=>getComputedStyle(x).display!=='none').map(x=>{const r=x.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height,end:r.right,text:x.textContent,scroll:x.scrollWidth,client:x.clientWidth}}),overflow:document.documentElement.scrollWidth>innerWidth}});
 assert.equal(m.buttons.length,count,JSON.stringify({width,count,m}));assert(m.left>=0&&m.right<=width+1&&!m.overflow,JSON.stringify({width,count,m}));
 const rows=new Map();for(const b of m.buttons){assert(b.h>=47.5&&b.w>40&&b.scroll<=b.client+1,JSON.stringify({width,count,b}));const k=Math.round(b.y);if(!rows.has(k))rows.set(k,[]);rows.get(k).push(b)}
 for(const bs of rows.values()){assert(Math.abs(bs[0].x-m.insideLeft)<1.5&&Math.abs(bs.at(-1).end-m.insideRight)<1.5,JSON.stringify({width,count,bs,m}));const widths=bs.map(b=>b.w);assert(Math.max(...widths)-Math.min(...widths)<1.5);for(let i=1;i<bs.length;i++)assert(Math.abs(bs[i].x-bs[i-1].end-4)<1.5)}
 if(count===5&&(width===360||width===1024)&&!dark){fs.mkdirSync('visual-checks',{recursive:true});await page.screenshot({path:'visual-checks/restaurant-taskbar-'+width+'.png'});}cases++;
}
console.log('Passed '+cases+' responsive restaurant navigation cases (visible options only, equal widths, no gaps/overflow, 48px targets, light and dark).');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
