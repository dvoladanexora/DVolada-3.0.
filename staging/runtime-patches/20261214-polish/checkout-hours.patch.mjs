const MESSAGE='Este restaurante está cerrado o en pausa. Tu carrito sigue guardado.';
const HOURS_MESSAGE='Este restaurante está fuera de su horario de atención. Tu carrito sigue guardado.';
function __dvHoursLocal(at=new Date()){return new Date(at.getTime()-21600000)}
function __dvHoursAllows(hours,at=new Date()){
 if(hours==null)return true;
 const clock=__dvHoursLocal(at);
 if(!Number.isFinite(clock.getTime()))return false;
 let s=hours;try{if(typeof s==='string')s=JSON.parse(s)}catch{return false}
 if(!Array.isArray(s)||s.length!==7)return false;
 const d=(clock.getUTCDay()+6)%7,m=clock.getUTCHours()*60+clock.getUTCMinutes();
 const re=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
 const min=x=>Number(x.slice(0,2))*60+Number(x.slice(3));
 const pair=x=>Array.isArray(x)&&x.length===2&&x.every(v=>typeof v==='string'&&re.test(v))&&x[0]!==x[1]?x.map(min):null;
 const now=pair(s[d]),prior=pair(s[(d+6)%7]);
 return Boolean((now&&m>=now[0]&&(now[0]>now[1]||m<now[1]))||(prior&&prior[0]>prior[1]&&m<prior[1]));
}
const helper=[__dvHoursLocal,__dvHoursAllows].map(String).join('\n');
function __dvHoursBlockReason(place){if(!place)return '';if(place.online_state!=='open')return 'Este restaurante está cerrado o en pausa. Tu carrito sigue guardado.';if(!__dvHoursAllows(place.hours))return 'Este restaurante está fuera de su horario de atención. Tu carrito sigue guardado.';return '';}
function __dvHoursReplace(source,from,to){ const i=source.indexOf(from); if(i===-1||source.indexOf(from,i+from.length)!==-1)throw new Error('Dvolada horario: cambio incompatible '+from.slice(0,120));return source.slice(0,i)+to+source.slice(i+from.length); }
function __dvHoursPatchClient(source){
 const r=(from,to)=>{source=__dvHoursReplace(source,from,to)};
 r('b.online_state==="open"?"Aceptando pedidos":"En pausa"', 'b.online_state==="paused"?"En pausa":__dvHoursBlockReason(b)?"Cerrado":"Aceptando pedidos"');
 r('disabled:te||b.online_state!=="open",kind:"secondary",onClick:()=>Ml(b.id)','disabled:te,kind:"secondary",onClick:()=>Ml(b.id)');
 r('function Ar(){if(!ca||!pt.length||!lt||y.current||ve||te||!sr)return;', 'function Ar(){if(!ca||!pt.length||!lt||y.current||ve||te||!sr)return;const __dvHoursWhy=!Ze&&__dvHoursBlockReason(sr);if(__dvHoursWhy){Ye(__dvHoursWhy);return false;}');
 r('e.createElement(am,{disabled:n.busy||n.offline||!n.restaurant||!!n.replaceCart,onConfirm:j', '(!n.pendingKey&&__dvHoursBlockReason(n.restaurant))&&e.createElement("p",{className:"dvl-notice warn",role:"status"},__dvHoursBlockReason(n.restaurant)),e.createElement(am,{disabled:n.busy||n.offline||!n.restaurant||!!n.replaceCart||(!n.pendingKey&&!!__dvHoursBlockReason(n.restaurant)),onConfirm:j');
 r('e.createElement(am,{disabled:ve||te||!sr||!!Ta,onConfirm:Ar', '(!Ze&&__dvHoursBlockReason(sr))&&e.createElement("p",{className:"dvl-notice warn",role:"status"},__dvHoursBlockReason(sr)),e.createElement(am,{disabled:ve||te||!sr||!!Ta||(!Ze&&!!__dvHoursBlockReason(sr)),onConfirm:Ar');
 r('RESTAURANT_NOT_ACCEPTING:"Este restaurante no acepta pedidos en este momento.",','RESTAURANT_NOT_ACCEPTING:"Este restaurante está cerrado o en pausa. Tu carrito sigue guardado.",RESTAURANT_HOURS_CLOSED:"Este restaurante está fuera de su horario de atención. Tu carrito sigue guardado.",');
 r('throw!Ze&&oe instanceof hl&&([400,403,422].includes(oe.status)||["RESTAURANT_NOT_ACCEPTING"','throw oe instanceof hl&&(oe.code==="RESTAURANT_HOURS_CLOSED"||(!Ze&&([400,403,422].includes(oe.status)||["RESTAURANT_NOT_ACCEPTING"');
 r('"COUPON_UNAVAILABLE","FLASH_UNAVAILABLE"].includes(oe.code))&&Oa(null),oe','"COUPON_UNAVAILABLE","FLASH_UNAVAILABLE"].includes(oe.code))))&&Oa(null),oe');
 // Browser must use the store timezone, including when viewed while travelling.
 r('f=p.getHours()*60+p.getMinutes(),g=v(o[p.getDay()]),u=v(o[(p.getDay()+6)%7])','__dvHoursClock=__dvHoursLocal(p),f=__dvHoursClock.getUTCHours()*60+__dvHoursClock.getUTCMinutes(),g=v(o[__dvHoursClock.getUTCDay()]),u=v(o[(__dvHoursClock.getUTCDay()+6)%7])');
 r('const i=new Date,o=i.getDay(),p=(o+6)%7','const i=new Date,o=__dvHoursLocal(i).getUTCDay(),p=(o+6)%7');
 // Minute-boundary repaint only for the visible cart or storefront; no extra fetch or background polling.
 r('sr=yr.find(b=>b.id===ca),Fn=', 'sr=yr.find(b=>b.id===ca),[__dvHoursTick,__dvHoursTickSet]=m.useState(0),__dvHoursEffect=m.useEffect(()=>{if(!sr||!pt.length)return;let timer;const wake=()=>{clearTimeout(timer);if(document.hidden)return;__dvHoursTickSet(x=>x+1);timer=setTimeout(wake,60000-Date.now()%60000+25)};wake();document.addEventListener("visibilitychange",wake);return()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",wake)}},[sr?.id,!!pt.length]),Fn=');
 return __DV_HOURS_CLIENT_PREFIX__+'\n'+source;
}
function __dvHoursAssetOverlay(base){
 return {...base,async fetch(req,env,ctx){
  const res=await base.fetch.call(base,req,env,ctx);
  const {pathname}=new URL(req.url);
  if(req.method!=='GET'||res.status!==200||!/^\/qa-app-assets-\d+-r\d+\/c[wn]\/index-[A-Za-z0-9_-]+\.js$/.test(pathname))return res;
  const original=await res.text();
  let next;try{next=__dvHoursPatchClient(original)}catch(error){console.error(String(error));next=original}
  const headers=new Headers(res.headers);
  for(const h of ['content-length','content-encoding','etag','last-modified'])headers.delete(h);
  headers.set('cache-control','no-store');
  return new Response(next,{status:res.status,headers});
 }};
}
export function applyClosedStore(source,{baseTail='export default __dvAssetGraph(__dvAssetGraphBefore);'}={}){
 const r=(from,to)=>{source=__dvHoursReplace(source,from,to)};
 r("SELECT delivery_fee_minor FROM restaurants WHERE id=?\n   AND plan IN ('ONLINE','PLUS') AND subscription_status='active' AND online_state='open'",
   "SELECT delivery_fee_minor,(SELECT hours FROM restaurant_profiles WHERE restaurant_id=restaurants.id) AS hours FROM restaurants WHERE id=?\n   AND plan IN ('ONLINE','PLUS') AND subscription_status='active' AND online_state='open'");
 r('if(!w)throw new f(409,"RESTAURANT_NOT_ACCEPTING");let{results:L=[]}', 'if(!w)throw new f(409,"RESTAURANT_NOT_ACCEPTING",'+JSON.stringify(MESSAGE)+');if(!__dvHoursAllows(w.hours))throw new f(409,"RESTAURANT_HOURS_CLOSED",'+JSON.stringify(HOURS_MESSAGE)+');let{results:L=[]  }');
 r('/RESTAURANT_CLOSED/.test(e)?new f(409,"RESTAURANT_NOT_ACCEPTING")', '/RESTAURANT_HOURS_CLOSED/.test(e)?new f(409,"RESTAURANT_HOURS_CLOSED",'+JSON.stringify(HOURS_MESSAGE)+'):/RESTAURANT_CLOSED/.test(e)?new f(409,"RESTAURANT_NOT_ACCEPTING",'+JSON.stringify(MESSAGE)+')');
 r('SELECT id,name,online_state,delivery_fee_minor\n   FROM restaurants WHERE plan', 'SELECT id,name,online_state,delivery_fee_minor,(SELECT hours FROM restaurant_profiles WHERE restaurant_id=restaurants.id) AS hours\n   FROM restaurants WHERE plan');
 const browserPrefix=helper+'\n'+String(__dvHoursBlockReason);
 const module=helper+'\nconst __DV_HOURS_CLIENT_PREFIX__='+JSON.stringify(browserPrefix)+';\n'+[__dvHoursReplace,__dvHoursPatchClient,__dvHoursAssetOverlay].map(String).join('\n');
 const exportName=baseTail.match(/^export default (.*);$/)?.[1];if(!exportName)throw new Error('Invalid expected tail');
 r(baseTail,module+'\nexport default __dvHoursAssetOverlay('+exportName+');');
 return source;
}
export const hoursAllow=__dvHoursAllows;
export function patchClientForTests(source){return __dvHoursPatchClient(source)}
const __DV_HOURS_CLIENT_PREFIX__=helper+'\n'+String(__dvHoursBlockReason);
