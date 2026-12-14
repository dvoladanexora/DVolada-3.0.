
function __dvDeliveryGlass(base) {
 const ratingsPath='/qa-delivery-ratings-20261214.css';
 const settingsPath='/repartidores/qa-courier-settings-20261214';
 const common = '.dv-delivery-rating,.dv-cs-panel{--dv-glass-text:#fff7f0;--dv-glass-sub:#e6d8d3;--dv-glass-edge:#ffcea85c;--dv-glass-cut:#ffceb427;--dv-glass-accent:#ffc193;--dv-glass-wash:#20182b;isolation:isolate;color-scheme:dark;background:#21182a;background:radial-gradient(ellipse at 96% 0%,#97503365,transparent 54%),linear-gradient(157deg,#322342,#20182b 56%,#201829);color:var(--dv-glass-text);border:1px solid var(--dv-glass-edge);border-radius:25px;box-shadow:0 22px 70px #100817a0,inset 0 1px 0 #fff2e046;scrollbar-color:#a77872 #2d2139}'+
 '.dv-delivery-rating::backdrop,.dv-cs-overlay{background:#130c23b3}'+
 '@supports((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.dv-delivery-rating::backdrop,.dv-cs-overlay{-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px)}.dv-delivery-rating,.dv-cs-panel{background:radial-gradient(ellipse at 96% 0%,#97503368,transparent 52%),linear-gradient(157deg,#322342ec,#20182bed 57%,#201829f2)}}'+
 '.dv-delivery-rating h2,.dv-cs-head h2{letter-spacing:-.026em;font-size:clamp(1.3rem,5vw,1.65rem);line-height:1.13;color:var(--dv-glass-text)}'+
 '.dv-delivery-rating h2:before,.dv-cs-head h2:before{display:block;width:max-content;margin:0 0 .5rem;padding:.22rem .6rem;border:1px solid var(--dv-glass-cut);border-radius:99px;background:#ffbe8a13;color:var(--dv-glass-accent);font-size:.71rem;letter-spacing:.045em;line-height:1.2;content:"Dvolada"}'+
 '.dv-delivery-rating :is(button,textarea):focus-visible,.dv-cs-panel :is(button,select,a):focus-visible{outline:2px solid #ffca9f;outline-offset:2px}'+
 '@media(prefers-reduced-transparency:reduce){.dv-delivery-rating::backdrop,.dv-cs-overlay{-webkit-backdrop-filter:none;backdrop-filter:none}.dv-delivery-rating,.dv-cs-panel{background:#21182a}}'+
 '@media(forced-colors:active){.dv-delivery-rating,.dv-cs-panel,.dv-rating-stars label,.dv-cs-card{border:1px solid CanvasText}.dv-rating-stars label.selected{color:Highlight}}';
 const ratings = '.dv-delivery-rating{padding:clamp(15px,5vw,24px);overscroll-behavior:contain}.dv-delivery-rating p,.dv-delivery-rating small{color:var(--dv-glass-sub)}.dv-delivery-rating small{display:block;margin:.35rem 0}.dv-rating-stars{gap:clamp(5px,2vw,9px)}.dv-rating-stars label{min-height:46px;border-radius:13px;border-color:var(--dv-glass-cut);background:#170f2268;color:#decad3}.dv-rating-stars label.selected{border-color:#ffc193a8;background:#ffc19323;color:#ffd0a3;box-shadow:inset 0 1px 0 #ffdfb449}.dv-delivery-rating textarea{min-height:68px;border-color:#f0b59162;border-radius:12px;background:#190f2566;color:var(--dv-glass-text);padding:10px;resize:vertical}.dv-rating-actions button{border-radius:12px;border-color:#ffc19367;background:#37263fad;color:var(--dv-glass-text)}.dv-rating-actions button:last-child{background:#ffc193;color:#251527}.dv-rating-actions button:disabled{opacity:.58}';
 const settings = '.dv-cs-overlay{overscroll-behavior:contain}.dv-cs-panel{padding:clamp(14px,4vw,21px);max-height:100%;min-height:0}.dv-cs-head{align-items:flex-end;gap:12px;margin-bottom:14px}.dv-cs-head button{flex-shrink:0}.dv-cs-card{border:1px solid var(--dv-glass-cut);border-radius:16px;padding:12px;margin-top:9px;gap:9px;background:#f9c59d0d}.dv-cs-card h3{color:#ffd5ba;line-height:1.23;font-size:1rem}.dv-cs-card label,.dv-cs-card p{color:var(--dv-glass-sub)}.dv-cs-overlay button,.dv-cs-overlay select{border-radius:12px;border-color:#f2c3ab66;color:var(--dv-glass-text);background:#352842}.dv-cs-card button:first-of-type[hidden]+button{font-weight:600}.dv-cs-card:nth-of-type(1) button:first-of-type{background:#ffc193;color:#251527;font-weight:700}.dv-cs-panel button,.dv-cs-panel select{touch-action:manipulation}.dv-cs-panel button[disabled]{opacity:.58}';
 function guidance(body) {
  const pattern=/^ const help=iosLegacy\?[^\r\n]*;$/m;
  if (!pattern.test(body)) return body;
  return body.replace(pattern,[
   " const capable=typeof window.PushManager!=='undefined'&&typeof window.Notification!=='undefined'&&'serviceWorker' in navigator;",
   " const appleDenied=apple&&installed()&&window.Notification?.permission==='denied';",
   " const help=iosLegacy?'Tu versión de iOS no admite avisos con el iPhone bloqueado. Podés ver pedidos con Repartidores abierto; para avisos push necesitás iOS 16.4 o posterior.':apple&&!installed()?'Los avisos no se activan dentro de la pestaña. En iOS 16.4 o posterior, abrí Safari → Compartir → Agregar a inicio. Luego abrí Repartidores desde su icono y tocá Activar notificaciones.':appleDenied?'El permiso está bloqueado. Revisá Ajustes → Notificaciones → Repartidores y habilitá los avisos si aparece la opción. Podés seguir viendo pedidos dentro de la app.':apple&&(!capable||!src.notify)?'Esta sesión no ofrece notificaciones push. Confirmá que el iPhone use iOS 16.4 o posterior y que abriste Repartidores desde el icono de Inicio. Mientras tanto, mantené la app abierta para ver pedidos.':src.notify?'Tocá Activar notificaciones para habilitar los avisos de pedidos.':native?'Los avisos usan el permiso de Android. Si no aparecen, revisá la versión de la app y los permisos del teléfono.':'Podés ver pedidos mientras Repartidores está abierto. Los avisos externos dependen del navegador y sus permisos.';"
  ].join('\n'));
 }
 return {...base,async fetch(req,env,ctx){
  const {hostname,pathname}=new URL(req.url);
  const which=pathname===ratingsPath?'rating':pathname===settingsPath+'.css'?'settings':pathname===settingsPath+'.js'?'help':'';
  const out=await base.fetch(req,env,ctx);
  if (hostname!=='dvolada-qa.dvoladanexora.workers.dev'||req.method!=='GET'||!which||!out.ok) return out;
  const type=out.headers.get('Content-Type')||'';
  if (!(which==='help'?type.includes('javascript'):type.includes('text/css'))) return out;
  const body=await out.text();
  const next=which==='help'?guidance(body):body+'\n'+common+(which==='rating'?ratings:settings);
  const headers=new Headers(out.headers);
  for (const h of ['Content-Length','Content-Encoding','ETag','Last-Modified']) headers.delete(h);
  headers.set('Cache-Control','no-store');
  return new Response(next,{status:out.status,headers});
 }};
}