import {stageElapsedMinutes} from './restaurant-order-flow.js';
import React,{memo,useEffect,useMemo,useRef,useState} from 'react';
import {AlertTriangle,ArrowRight,ChefHat,CheckCheck,CheckCircle2,Clock3,Columns3,List,Maximize,Minimize,Monitor,Printer,RotateCw,ShoppingBag,UtensilsCrossed} from 'lucide-react';
import {elapsedMinutes,kitchenLineExtras,kitchenQueues,kitchenVisibleBatch,matchesRestaurantOrder} from './kitchen-operations.js';
import './restaurant-kitchen-display.css';

const stages=[
 {key:'accepted',title:'Por comenzar',subtitle:'Pedidos que Caja ya aceptó',Icon:ShoppingBag,action:'Comenzar preparación',next:'Preparando'},
 {key:'preparing',title:'Preparando',subtitle:'Cocinando en este momento',Icon:ChefHat,action:'Marcar como listo',next:'Listo'},
 {key:'ready',title:'Listos',subtitle:'Para entrega o retiro',Icon:CheckCircle2,action:null,next:null},
];

const KitchenOrderCard=memo(function KitchenOrderCard({order,stage,now,alertMinutes,connected,busy,onChange,onPrint,onDetail}){
 const minutes=stageElapsedMinutes(order,stage.key,now),totalMinutes=elapsedMinutes(order,now),delayed=minutes!==null&&minutes>=alertMinutes&&stage.key!=='ready';
 const items=Array.isArray(order.items)?order.items:[];
 return <article className={'dv-kitchen-order '+(delayed?'is-delayed ':'')+'is-'+stage.key} aria-label={'Orden '+(order.orderNo||order.id)}>
  <div className="dv-kitchen-order-top"><div><span className="dv-kitchen-order-label">ORDEN</span><h3>{order.orderNo||order.id}</h3></div><div className={'dv-kitchen-timer '+(delayed?'late':'')}><Clock3 size={16}/>{minutes===null?'Sin hora':minutes+' min en etapa'}</div></div>
  <div className="dv-kitchen-service"><span>{order.delivery==='delivery'?'🛵 A domicilio':'🏪 Para retirar'}</span><span>{order.status}{totalMinutes!==null&&' · '+totalMinutes+' min desde pedido'}</span></div>
  <ul className="dv-kitchen-products">{items.map((item,i)=>{
   const extra=kitchenLineExtras(item),notes=item.instructions||item.note||'';
   return <li key={item.id||i}><span className="dv-kitchen-qty">{Math.max(1,Number(item.qty)||1)}×</span><div><strong>{item.name||'Producto'}</strong>{extra&&<small>Extras: {extra}</small>}{notes&&<small className="dv-kitchen-item-note">Indicaciones: {notes}</small>}</div></li>;
  })}</ul>
  {(order.notes||order.comment)&&<div className="dv-kitchen-order-note"><AlertTriangle size={16}/><span>{order.notes||order.comment}</span></div>}
  <div className="dv-kitchen-order-actions"><button type="button" className="dv-kitchen-print" onClick={()=>onPrint(order)} aria-label={'Imprimir comanda de '+(order.orderNo||order.id)}><Printer size={17}/> Comanda</button><button type="button" className="dv-kitchen-details" onClick={()=>onDetail(order)}><UtensilsCrossed size={16}/> Detalle</button></div>
  {stage.next&&<button type="button" className={'dv-kitchen-progress dv-kitchen-'+stage.key} disabled={!connected||busy} onClick={()=>onChange(order,stage.next)}>{stage.key==='accepted'?<ChefHat size={19}/>:<CheckCheck size={19}/>} {stage.action} <ArrowRight size={17}/></button>}
  {!connected&&stage.next&&<small className="dv-kitchen-offline">Sin conexión: no se pueden cambiar estados.</small>}
  {stage.key==='ready'&&<div className="dv-kitchen-ready-message"><CheckCircle2 size={16}/> Esperando retiro o gestión del repartidor</div>}
 </article>;
});

function RestaurantKitchenDisplay({
 orders=[],restaurantId,restaurantName='Restaurante',now:explicitNow,alertMinutes=20,connected=true,serverBacked=false,busy=false,query='',layoutControls=false,detail=null,
 onChange=()=>{},onPrint=()=>{},onDetail=()=>{},onGoCashier=()=>{},
}){
 const [clock,setClock]=useState(Date.now);
 const now=explicitNow??clock;
 useEffect(()=>{
  if(explicitNow!=null)return;
  const tick=()=>{if(!document.hidden)setClock(Date.now())};
  const timer=setInterval(tick,30000);
  document.addEventListener('visibilitychange',tick);
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)};
 },[explicitNow]);
 const [visibleLimits,setVisibleLimits]=useState({accepted:20,preparing:20,ready:20});
 useEffect(()=>setVisibleLimits({accepted:20,preparing:20,ready:20}),[restaurantId,query]);
 const [layout,setLayout]=useState(()=>{try{return localStorage.getItem('dv_rest_kitchen_layout')||'auto'}catch{return 'auto'}});
 const [expanded,setExpanded]=useState(false),[landscape,setLandscape]=useState(false),[hint,setHint]=useState('');
 const screen=useRef(null),rotation=useRef(false),isNative=layoutControls&&/DvoladaAndroid\/[^ ]+ restaurant(?: |$)/.test(navigator.userAgent);
 const orientation=mode=>{if(isNative)location.assign('dvolada-native:kitchen-orientation/'+mode)};
 useEffect(()=>()=>{if(rotation.current){if(isNative)location.assign('dvolada-native:kitchen-orientation/auto');else window.screen.orientation?.unlock?.()}},[isNative]);
 useEffect(()=>{
  if(!expanded)return;
  const old=document.body.style.overflow;document.body.style.overflow='hidden';
  const leave=e=>{if(e.key==='Escape'&&!document.fullscreenElement)setExpanded(false)};
  const sync=()=>{if(!document.fullscreenElement){setExpanded(false);if(!isNative&&rotation.current){rotation.current=false;window.screen.orientation?.unlock?.();setLandscape(false)}}};
  document.addEventListener('keydown',leave);document.addEventListener('fullscreenchange',sync);
  return()=>{document.body.style.overflow=old;document.removeEventListener('keydown',leave);document.removeEventListener('fullscreenchange',sync)};
 },[expanded,isNative]);
 const changeLayout=mode=>{setLayout(mode);try{localStorage.setItem('dv_rest_kitchen_layout',mode)}catch{}};
 const toggleScreen=()=>{
  if(expanded){if(document.fullscreenElement===screen.current)document.exitFullscreen?.().catch(()=>{});setExpanded(false);return}
  setExpanded(true);
  screen.current?.requestFullscreen?.().catch(()=>{}); // WebView fallback uses an expanded in-app layout.
 };
 const toggleOrientation=async()=>{
  if(landscape){rotation.current=false;setLandscape(false);setHint('');if(isNative)orientation('auto');else window.screen.orientation?.unlock?.();return}
  changeLayout('columns');
  if(isNative){rotation.current=true;setLandscape(true);setHint('');orientation('landscape');return}
  try{
   if(!window.screen.orientation?.lock)throw Error();
   if(!document.fullscreenElement&&screen.current?.requestFullscreen){await screen.current.requestFullscreen();setExpanded(true)}
   await window.screen.orientation.lock('landscape');rotation.current=true;setLandscape(true);setHint('');
  }catch{setHint('Girá el teléfono para ver las tres columnas. Si no gira, revisá la rotación automática.')}
 };
 const q=useMemo(()=>kitchenQueues(orders,restaurantId,now),[orders,restaurantId,now]);
 const active=q.accepted.length+q.preparing.length;
 const delayed=q.accepted.filter(o=>{const m=stageElapsedMinutes(o,'accepted',now);return m!==null&&m>=alertMinutes}).length+q.preparing.filter(o=>{const m=stageElapsedMinutes(o,'preparing',now);return m!==null&&m>=alertMinutes}).length;
 return <div ref={screen} className={'dv-kitchen-screen'+(layoutControls?' dv-kitchen-adaptive dv-kitchen-view-'+layout:'')+(expanded?' dv-kitchen-expanded':'')}>
  {layoutControls&&<div className="dv-kitchen-view-tools" role="group" aria-label="Ajustes de pantalla de Cocina">
   <button type="button" aria-pressed={layout==='list'} aria-label="Cocina en lista" title="Lista" onClick={()=>changeLayout('list')}><List size={18}/></button>
   <button type="button" aria-pressed={layout==='columns'} aria-label="Cocina en columnas" title="Columnas" onClick={()=>changeLayout('columns')}><Columns3 size={18}/></button>
   <button type="button" aria-pressed={expanded} aria-label={expanded?'Restaurar pantalla de Cocina':'Ampliar pantalla de Cocina'} title={expanded?'Restaurar pantalla':'Ampliar pantalla'} onClick={toggleScreen}>{expanded?<Minimize size={18}/>:<Maximize size={18}/>}</button>
   <button type="button" aria-pressed={landscape} aria-label={landscape?'Restaurar rotación automática':'Girar Cocina a horizontal'} title={landscape?'Rotación automática':'Horizontal'} onClick={toggleOrientation}><RotateCw size={18}/></button>
  </div>}
  {hint&&<p className="dv-kitchen-filter-notice" role="status">{hint}</p>}
  <header className="dv-kitchen-overview">
   <div className="dv-kitchen-heading"><span className="dv-kitchen-eyebrow"><Monitor size={16}/> MODO COCINA · {restaurantName}</span><h2>Prepará cada orden, sin distracciones.</h2><p>Solo aparecen pedidos aceptados en Caja. Las nuevas solicitudes se revisan exclusivamente allí.</p></div>
   <div className="dv-kitchen-metrics"><div><small>Por comenzar</small><strong>{q.accepted.length}</strong></div><div><small>Preparando</small><strong>{q.preparing.length}</strong></div><div><small>Listos</small><strong>{q.ready.length}</strong></div></div>
  </header>
  <div className="dv-kitchen-status-strip">
   <span><span className={'dv-kitchen-live-dot '+(connected?'':'inactive')}/>{connected?'Vista operativa en este dispositivo':'Dispositivo sin conexión'}</span>
   <span><Clock3 size={16}/> {active} órdenes en trabajo</span>
   {delayed>0&&<span className="dv-kitchen-warning"><AlertTriangle size={16}/> {delayed} con demora</span>}
   {q.pending.length>0&&<button type="button" className="dv-kitchen-pending" onClick={onGoCashier}><ShoppingBag size={16}/> {q.pending.length} esperando en Caja <ArrowRight size={16}/></button>}
  </div>
  {query.trim()&&<p className="dv-kitchen-filter-notice" role="status">Mostrando coincidencias para «{query.trim()}». Los contadores de arriba muestran el total de pedidos.</p>}
  <div className="dv-kitchen-lanes">
   {stages.map(stage=>{
    const Icon=stage.Icon,items=q[stage.key].filter(order=>matchesRestaurantOrder(order,query));
    const page=kitchenVisibleBatch(items,visibleLimits[stage.key]);
    return <section key={stage.key} className={'dv-kitchen-lane dv-kitchen-lane-'+stage.key} aria-label={stage.title}>
     <header><div className="dv-kitchen-lane-icon"><Icon size={21}/></div><div><h3>{stage.title}</h3><span>{stage.subtitle}</span></div><strong className="dv-kitchen-count">{items.length}</strong></header>
     <div className="dv-kitchen-lane-orders">{items.length?page.visible.map(o=><KitchenOrderCard key={o.id} order={o} stage={stage} now={now} alertMinutes={alertMinutes} connected={connected} busy={busy} onChange={onChange} onPrint={onPrint} onDetail={onDetail}/>):<div className="dv-kitchen-empty"><CheckCircle2 size={31}/><p>{query.trim()?'Sin coincidencias en esta etapa.':stage.key==='accepted'?'No hay pedidos esperando comenzar.':stage.key==='preparing'?'No hay platos en preparación.':'No hay órdenes listas por ahora.'}</p></div>}{page.remaining>0&&<button type="button" className="dv-kitchen-load-more" aria-label={'Mostrar 20 pedidos más en '+stage.title} onClick={()=>setVisibleLimits(old=>({...old,[stage.key]:old[stage.key]+20}))}>Mostrar 20 más · {page.shown} de {page.total} visibles</button>}</div>
    </section>;
   })}
  </div>
  {detail}
  {!serverBacked&&<p className="dv-kitchen-system-note">Vista preparada para pantalla o tablet. Por ahora los pedidos son locales a esta demostración: para recibir lo aceptado en Caja desde otro equipo se requiere la conexión segura del servidor.</p>}
 </div>;
}

export default memo(RestaurantKitchenDisplay);
