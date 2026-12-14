function patchRestaurantProfile(source){
 const once=(needle,change)=>{
  const idx=source.indexOf(needle);
  if(idx<0||source.indexOf(needle,idx+needle.length)>=0)throw Error('Restaurant profile anchor missing/ambiguous: '+needle.slice(0,75));
  source=source.slice(0,idx)+change+source.slice(idx+needle.length);
 };
 const api='restaurantProfile:u=>f("/api/v1/restaurant/profile",{restaurantId:u}),';
 once(api,api+'restaurantReputation:u=>f("/api/v1/restaurant/profile-reputation",{restaurantId:u}),');
 const begin='function Ey({api:n,id:i,run:o,busy:p,offline:c}){';
 if(source.split(begin).length!==2)throw Error('Restaurant profile component is not the audited build');
 const state='[_,w]=m.useState(!1),P=m.useRef(!1),k=p||c||C;';
 once(state,state+'const[dvEditing,dvSetEditing]=m.useState(false),[dvOpen,dvSetOpen]=m.useState(false),[dvProfile,dvSetProfile]=m.useState(null),[dvRating,dvSetRating]=m.useState(null),[dvRatingError,dvSetRatingError]=m.useState(false),[dvRatingTry,dvRetryRating]=m.useState(0);const dvToggle=m.useRef(null),dvTitle=m.useRef(null);m.useEffect(()=>{if(c||!dvOpen)return;let live=true;dvSetRatingError(false);return n.restaurantReputation(i).then(D=>{if(live)dvSetRating(D)}).catch(()=>{if(live)dvSetRatingError(true)}),()=>{live=false}},[n,i,c,dvOpen,dvRatingTry]);');
 const load='L&&(v(x.profile),g(""))';
 once(load,'L&&(v(x.profile),dvSetProfile(x.profile),g(""))');
 const saved='v(F.profile),y(new Set),w(!0)';
 once(saved,'v(F.profile),dvSetProfile(F.profile),y(new Set),w(!0),dvSetEditing(false),requestAnimationFrame(()=>dvTitle.current?.focus())');
 const initial='return e.createElement("section",{className:"dvl-panel"},e.createElement("h2",null,"Perfil del restaurante"),f&&e.createElement("p",{role:"alert"},f),e.createElement(vy,{api:n,id:i,run:o,busy:p,offline:c}),h&&e.createElement("form",{className:"dvl-stack",onSubmit:j},';
 const view=`const dvLabel=dvRating?.name||"Tu restaurante",dvWhen=(day,index)=>{const times=dvProfile.hours?.[index];return e.createElement("li",{key:day},e.createElement("strong",null,day),e.createElement("span",null,times?times.join(" a "):"Cerrado"))},dvReady=!!dvProfile,dvCount=Number(dvRating?.ratingCount)||0,dvAverage=Number(dvRating?.averageStars),dvScore=dvCount&&Number.isFinite(dvAverage)?("★ "+dvAverage.toLocaleString("es-HN",{minimumFractionDigits:1,maximumFractionDigits:1})+" de 5 · "+dvCount+(dvCount===1?" calificación":" calificaciones")):"Sin calificaciones todavía";
 return e.createElement("section",{className:"dvl-panel dv-rp-settings",id:"dvolada-settings-profile"},
 e.createElement("button",{type:"button",className:"dvl-action secondary dv-rp-opening","aria-expanded":dvOpen,"aria-controls":"dvolada-settings-profile-body",ref:dvToggle,disabled:C,onClick:()=>{dvSetOpen(!dvOpen);if(!dvOpen)requestAnimationFrame(()=>dvTitle.current?.focus())}}, "Perfil",e.createElement("span",{"aria-hidden":true},dvOpen?"−":"+")),
 e.createElement("div",{className:"dv-rp-settings-body",id:"dvolada-settings-profile-body",style:dvOpen?undefined:{display:"none"}},
 e.createElement("h2",{ref:dvTitle,tabIndex:-1},dvLabel),
 f&&e.createElement("p",{role:"alert"},f),
 dvOpen&&!dvEditing&&e.createElement(e.Fragment,null,
 _&&e.createElement("p",{role:"status"},"Perfil guardado."),
 dvReady&&e.createElement("dl",{className:"dv-rp-settings-info"},
  e.createElement("div",null,e.createElement("dt",null,"Descripción"),e.createElement("dd",null,dvProfile.description||"No registrada")),
  e.createElement("div",null,e.createElement("dt",null,"Dirección"),e.createElement("dd",null,dvProfile.address||"No registrada")),
  e.createElement("div",null,e.createElement("dt",null,"Ubicación en el mapa"),e.createElement("dd",null,Number.isFinite(dvProfile.latitude)&&Number.isFinite(dvProfile.longitude)?"Configurada":"No registrada")),
  e.createElement("div",null,e.createElement("dt",null,"Métodos que registra Caja"),e.createElement("dd",null,(dvProfile.paymentMethods||[]).map(code=>fy[code]||code).join(", ")||"No registrados"))),
 dvReady&&e.createElement("details",{className:"dv-rp-summary-detail"},e.createElement("summary",null,"Horarios publicados"),e.createElement("ul",{className:"dv-rp-summary-hours"},py.map(dvWhen))),
 !dvReady&&!f&&e.createElement("p",{role:"status"},c?"Perfil no disponible sin conexión.":"Cargando perfil…"),
 e.createElement("section",{className:"dv-rp-private-reputation", "aria-label":"Calificaciones del restaurante"},
  e.createElement("h3",null,"Calificaciones"),
  dvRating?e.createElement(e.Fragment,null,e.createElement("strong",null,dvScore),e.createElement("details",{className:"dv-rp-summary-detail"},e.createElement("summary",null,"Comentarios recibidos · Privados"), (Array.isArray(dvRating.comments)&&dvRating.comments.length)?dvRating.comments.slice(0,20).map((D,index)=>e.createElement("blockquote",{key:index},String(D?.text||"").slice(0,300))):e.createElement("p",null,"Todavía no hay comentarios."))):dvRatingError?e.createElement("p",null,"No se pudieron consultar las calificaciones. ",e.createElement("button",{type:"button",className:"dvl-action secondary",onClick:()=>dvRetryRating(dvRatingTry+1)},"Reintentar")):e.createElement("p",{role:"status"},c?"No disponibles sin conexión.":"Consultando calificaciones…")),
 dvReady&&e.createElement("button",{type:"button",className:"dvl-action dv-rp-edit",disabled:k,onClick:()=>{v(dvProfile),w(false),g(""),dvSetEditing(true)}},"Editar perfil")),
 dvOpen&&dvEditing&&e.createElement(vy,{api:n,id:i,run:o,busy:p,offline:c}),
 h&&dvOpen&&dvEditing&&e.createElement("form",{className:"dvl-stack dv-rp-settings-form",onSubmit:j},`;
 once(initial,view);
 once('rows:3,maxLength:500,...R("description")','rows:3,maxLength:500,autoFocus:true,...R("description")');
 const tail='C?"Guardando…":"Guardar perfil"),_&&e.createElement("p",{role:"status"},"Perfil guardado.")))}function gy';
 once(tail,'C?"Guardando…":"Guardar perfil"),e.createElement("button",{type:"button",disabled:C,className:"dvl-action secondary",onClick:()=>{v(dvProfile),g(""),y(new Set),w(false),dvSetEditing(false),requestAnimationFrame(()=>dvTitle.current?.focus())}},"Volver sin guardar"))))}function gy');
 return source;
}
function __dvRestaurantProfileView(base){ const css=".dv-rp-settings{--dv-profile-fill:color-mix(in srgb,currentColor 5%,transparent);min-width:0}\n.dv-rp-opening{width:100%;justify-content:space-between!important;min-height:48px;text-align:left;font-weight:750!important}\n.dv-rp-settings-body{display:grid;gap:.8rem;padding-top:1rem}\n.dv-rp-settings-body>h2{overflow-wrap:anywhere;margin:0}\n.dv-rp-settings-body>h2:focus-visible{outline:2px solid #b96e4f;outline-offset:3px}\n.dv-rp-settings-info{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(13rem,100%),1fr));gap:.55rem;margin:0}\n.dv-rp-settings-info>div,.dv-rp-private-reputation,.dv-rp-summary-detail{padding:.75rem;background:var(--dv-profile-fill);border:1px solid;color:inherit;border-color:color-mix(in srgb,currentColor 18%,transparent);border-radius:.9rem}\n.dv-rp-settings-info dt{font-weight:750;margin:0 0 .25rem}\n.dv-rp-settings-info dd,.dv-rp-private-reputation blockquote{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}\n.dv-rp-private-reputation h3{margin:0 0 .5rem}\n.dv-rp-private-reputation>strong{display:block;margin-bottom:.65rem}\n.dv-rp-private-reputation blockquote{margin:.5rem 0;padding:.4rem .65rem;border-inline-start:2px solid #bf714e}\n.dv-rp-summary-detail summary{cursor:pointer;min-height:32px;font-weight:650}\n.dv-rp-summary-hours{margin:.55rem 0 0;padding:0;list-style:none}\n.dv-rp-summary-hours li{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:.75rem;padding:.28rem 0}\n.dv-rp-edit{justify-self:start;min-height:44px}\n";
 const prefix='/restaurantes/qa-confirmed-profile-20261214.css', host='dvolada-qa.dvoladanexora.workers.dev';
 const entry=/^\/qa-app-assets-20261214-r[23]\/r[wn]\/index-C28-hW_W\.js$/;
 return {...base,async fetch(req,env,ctx){
  const url=new URL(req.url),qa=url.origin==='https://'+host&&env.DVOLADA_QA_HOST===host&&!env.DVOLADA_BETA_HOST&&!env.BETA_DB;
  if(!qa||!['GET','HEAD'].includes(req.method))return base.fetch(req,env,ctx);
  if(url.pathname===prefix)return new Response(req.method==='HEAD'?null:css,{headers:{'Content-Type':'text/css; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  const res=await base.fetch(req,env,ctx);
  if(req.method!=='GET'||!res.ok)return res;
  const type=res.headers.get('Content-Type')||'';
  if(url.pathname==='/restaurantes/'&&type.includes('text/html'))return new HTMLRewriter().on('head',{element(el){el.append('<link rel="stylesheet" href="'+prefix+'">',{html:true})}}).transform(res);
  if(!entry.test(url.pathname)||!type.includes('javascript'))return res;
  const raw=await res.text();let next;
  try{next=patchRestaurantProfile(raw)}catch(error){console.error(String(error));next=raw}
  const h=new Headers(res.headers);for(const k of ['Content-Length','Content-Encoding','ETag','Last-Modified'])h.delete(k);
  h.set('Cache-Control','no-store');return new Response(next,{status:res.status,headers:h});
 }};
}
