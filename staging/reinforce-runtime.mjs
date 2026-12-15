export function installReadBudget(w){
 const raw=w.fetch,pending=new Map();let epoch=0;
 w.fetch=async function(input,init){
  const u=new URL(input instanceof Request?input.url:String(input),w.location.href),method=String(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();
  if(u.origin!==w.location.origin)return raw.call(this,input,init);
  const api=u.pathname.startsWith('/api/'),identity=u.pathname==='/api/v1/push/identity'&&method==='POST';
  if(api&&method!=='GET'&&!identity){epoch++;pending.clear()}
  const share=api&&(method==='GET'||identity)&&!init?.signal&&!(input instanceof Request)&&!new Headers(init?.headers).has('Range')&&!u.pathname.includes('/auth/');
  if(!share)return raw.call(this,input,init);
  const req={url:u.href,headers:new Headers(init?.headers),credentials:init?.credentials,cache:init?.cache};
  const key=JSON.stringify([epoch,method,req.url,[...req.headers],req.credentials,req.cache,identity?init?.body:null]);
  let task=pending.get(key);
  if(!task){const generation=epoch;task=Promise.resolve().then(async()=>{if(identity&&(w.document.hidden||!w.navigator.onLine))await new Promise(resolve=>{const wake=()=>{if(!w.document.hidden&&w.navigator.onLine){w.document.removeEventListener('visibilitychange',wake);w.removeEventListener('online',wake);resolve()}};w.document.addEventListener('visibilitychange',wake);w.addEventListener('online',wake)});if(generation!==epoch)throw new DOMException('Session changed','AbortError');return raw.call(this,input,init)});pending.set(key,task);const clean=()=>{if(pending.get(key)===task)pending.delete(key)};task.then(clean,clean)}
  return (await task).clone();
 };
}
export function installPermissionReminder(w){
 const d=w.document,raw=w.fetch;let user=null,banner=null,dismissed=false,last=0,native=null,permission=null,id=1900000000;
 const text=(tag,s)=>{const e=d.createElement(tag);e.textContent=s;return e};
 function remove(){banner?.remove();banner=null}
 function control(){return [...d.querySelectorAll('button')].find(b=>!b.closest('.dv-permission-reminder')&&/^Activar (notificaciones|avisos)/i.test(b.textContent.trim()))}
 function show(blocked=false){
  if(!user||dismissed||d.hidden||banner?.isConnected)return;
  const host=d.querySelector('main')||d.querySelector('#root');if(!host)return;
  banner=text('aside','');banner.className='dv-permission-reminder';banner.setAttribute('aria-label','Permiso de notificaciones');
  banner.append(text('strong','Recibí los avisos de Dvolada'),text('p',blocked?'Los avisos están desactivados. Revisá los permisos de esta app en Ajustes.':'Activá las notificaciones para recibir avisos de tu cuenta.'));
  const row=text('div',''),yes=text('button',blocked?'Revisar permisos':'Activar avisos'),later=text('button','Ahora no');yes.type=later.type='button';
  yes.onclick=()=>{if(blocked&&native){w.location.href='dvolada-native:notification-settings';return}const b=control();if(b&&!b.disabled){b.click();remove();return}const ios=/iPhone|iPad|iPod/.test(w.navigator.userAgent);banner.querySelector('p').textContent=ios?'En iPhone, agregá Dvolada a la pantalla de inicio y abrila desde su ícono. Luego activá los avisos desde tu perfil.':'Abrí Mi acceso, Perfil o Configuración y elegí Activar notificaciones. Si el permiso está bloqueado, habilitalo en los ajustes de la app o del sitio.';};
  later.onclick=()=>{dismissed=true;remove()};row.append(yes,later);banner.append(row);host.prepend(banner);
 }
 function check(){
  if(!user||d.hidden||Date.now()-last<1000)return;last=Date.now();
  const bridge=w.DvoladaPush;
  if(bridge?.addEventListener&&bridge?.postMessage){
   if(native!==bridge){native=bridge;bridge.addEventListener('message',event=>{try{const s=JSON.parse(event.data);if(s.id<1900000001)return;if(permission===true&&!s.permission)dismissed=false;permission=s.permission;if(s.permission&&s.optedIn&&s.registered){remove();dismissed=false}else show(!s.permission)}catch{}})}
   bridge.postMessage(JSON.stringify({id:++id,action:'status'}));return;
  }
  if(permission===true&&w.Notification?.permission!=='granted')dismissed=false;permission=w.Notification?.permission==='granted';if(permission){remove();dismissed=false;return}
  show(w.Notification?.permission==='denied');
 }
 w.fetch=async function(input,init){const r=await raw.call(this,input,init);try{const u=new URL(input instanceof Request?input.url:String(input),w.location.href);if(u.origin!==w.location.origin)return r;const p=u.pathname;
  if(p==='/api/v1/auth/me'&&r.ok){const data=await r.clone().json();const next=data.user?.id;if(next!==user){dismissed=false;user=next;last=0}check();w.setTimeout(()=>{last=0;check()},1000)}
  if(p==='/api/v1/auth/logout'||p==='/api/v1/auth/me'&&r.status===401){user=null;dismissed=false;remove()}
 }catch{}return r};
 w.addEventListener('focus',check);d.addEventListener('visibilitychange',check);w.addEventListener('online',check);
 d.addEventListener('click',e=>{if(e.target.closest?.('button')&&/Activar (avisos|notificaciones)/i.test(e.target.textContent)){last=0;w.setTimeout(check,1500)}});
}
if(typeof window!=='undefined'&&!window.__dvReinforce){window.__dvReinforce=true;installReadBudget(window);installPermissionReminder(window)}
