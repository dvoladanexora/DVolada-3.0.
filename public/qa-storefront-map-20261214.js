// Progressive enhancement for the published storefront GPS link. No GPS permission.
const host='https://tile.openstreetmap.org';
const selector='.dv-rp-inline-info a[href]';
export function restaurantMapPin(value){
 try{
  const link=new URL(value);
  if(link.origin!=='https://www.google.com'||link.username||link.password||link.pathname!=='/maps/search/'||link.searchParams.get('api')!=='1')return null;
  const parts=link.searchParams.get('query')?.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
  if(!parts)return null;
  const [lat,lon]=parts.slice(1).map(Number);
  return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=85.05112878&&Math.abs(lon)<=180?{lat,lon}:null;
 }catch{return null}
}
export function storefrontTiles(pin,zoom,width,height){
 const side=2**zoom,size=256*side,rad=pin.lat*Math.PI/180;
 const centerX=(pin.lon+180)/360*size,centerY=(1-Math.asinh(Math.tan(rad))/Math.PI)/2*size;
 const left=centerX-width/2,top=centerY-height/2,tiles=[];
 for(let y=Math.floor(top/256);y<Math.ceil((top+height)/256);y++){
  if(y<0||y>=side)continue;
  for(let x=Math.floor(left/256);x<Math.ceil((left+width)/256);x++){
   tiles.push({src:host+'/'+zoom+'/'+((x%side+side)%side)+'/'+y+'.png',x:x*256-left,y:y*256-top});
  }
 }
 return tiles;
}
function node(tag,className,string){
 const el=document.createElement(tag);
 if(className)el.className=className;
 if(string)el.textContent=string;
 return el;
}
function button(label,handler){
 const el=node('button','dv-store-map-button',label);el.type='button';el.addEventListener('click',handler);return el;
}
function show(origin,pin){
 const url='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(pin.lat+','+pin.lon);
 const dialog=node('dialog','dv-store-map');
 if(typeof dialog.showModal!=='function')return false;
 dialog.setAttribute('aria-label','Mapa del restaurante');
 const head=node('header','dv-store-map-head');
 head.append(node('h2','','Mapa del restaurante'),button('Cerrar',()=>dialog.close()));
 const viewport=node('div','dv-store-map-view');
 viewport.setAttribute('role','img');viewport.setAttribute('aria-label','Mapa centrado en el punto registrado por el restaurante');
 const mosaic=node('div','dv-store-map-tiles');mosaic.setAttribute('aria-hidden','true');
 const pinMark=node('div','dv-store-map-pin','●');pinMark.setAttribute('aria-hidden','true');
 viewport.append(mosaic,pinMark);
 const attribution=node('a','dv-store-map-attribution','© OpenStreetMap contributors');
 attribution.href='https://www.openstreetmap.org/copyright';attribution.target='_blank';attribution.rel='noopener noreferrer';
 const foot=node('div','dv-store-map-actions');
 const message=node('p','dv-store-map-message');message.setAttribute('role','status');
 const copyField=node('input','dv-store-map-url');copyField.hidden=true;copyField.value=url;copyField.readOnly=true;
 copyField.setAttribute('aria-label','Enlace de ubicación para copiar');
 let zoom=16,last='',sequence=0,pendingResize=null;
 function render(){
  const box=viewport.getBoundingClientRect(),w=Math.ceil(box.width),h=Math.ceil(box.height);
  if(!w||!h||last===[zoom,w,h].join(':'))return;
  last=[zoom,w,h].join(':');
  const request=++sequence,tiles=storefrontTiles(pin,zoom,w,h);
  mosaic.replaceChildren();message.textContent='Cargando mapa…';
  let left=tiles.length,any=false;
  if(!left)message.textContent='No se pudo cargar el mapa. Podés copiar el enlace.';
  for(const t of tiles){
   const img=node('img');img.alt='';img.width=256;img.height=256;img.draggable=false;img.referrerPolicy='origin';
   img.style.left=t.x+'px';img.style.top=t.y+'px';
   function done(ok){
    if(request!==sequence)return;
    any||=ok;
    if(--left===0)message.textContent=any?'':'No se pudo cargar el mapa. Podés copiar el enlace.';
   }
   img.onload=()=>done(true);img.onerror=()=>done(false);img.src=t.src;mosaic.append(img);
  }
 }
 const minus=button('−',()=>change(-1)),plus=button('+',()=>change(1));
 minus.setAttribute('aria-label','Alejar el mapa');plus.setAttribute('aria-label','Acercar el mapa');
 function change(by){zoom=Math.min(18,Math.max(13,zoom+by));minus.disabled=zoom===13;plus.disabled=zoom===18;render()}
 const copied=node('p','dv-store-map-message');copied.setAttribute('role','status');
 foot.append(minus,plus,button('Copiar enlace',async()=>{
  try{
   if(!navigator.clipboard?.writeText)throw new Error('no clipboard');
   await navigator.clipboard.writeText(url);
   if(dialog.open){copyField.hidden=true;copied.textContent='Enlace copiado.'}
  }catch{
   if(!dialog.open)return;
   copyField.hidden=false;copyField.focus();copyField.select();copied.textContent='Seleccioná el enlace y tocá Copiar.';
  }
 }));
 dialog.append(head,viewport,attribution,message,foot,copyField,copied);
 document.body.append(dialog);
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(()=>{clearTimeout(pendingResize);pendingResize=setTimeout(render,120)}):null;
 const dispose=()=>{++sequence;resize?.disconnect();clearTimeout(pendingResize);dialog.remove();if(origin.isConnected)origin.focus()};
 dialog.addEventListener('close',dispose,{once:true});
 dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()});
 try{dialog.showModal();resize?.observe(viewport);render();return true}
 catch{dispose();return false}
}
if(typeof document!=='undefined'){
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
  const origin=event.target.closest?.(selector);
  if(!origin||origin.textContent.trim()!=='Ver mapa')return;
  const pin=restaurantMapPin(origin.getAttribute('href'));
  if(pin&&show(origin,pin))event.preventDefault();
 },true);
}
