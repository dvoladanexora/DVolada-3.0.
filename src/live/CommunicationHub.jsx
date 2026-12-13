import React,{useEffect,useRef,useState} from 'react';
import {MessageCircle,Send,AlertTriangle,X,ArrowLeft} from 'lucide-react';
import {appReportCategories} from '../app-report-categories.js';
import './communication-hub.css';

const terminal=new Set(['Entregado','Cancelado','Rechazado']);
export function conversationChoices(role,orders,canChat=true){
 if(!canChat)return [];
 return orders.flatMap(order=>{
  if(role==='courier'&&order.courierResponse!=='accepted')return [];
  const choices=role==='customer'?[['restaurant','Restaurante'],...(order.courierResponse==='accepted'?[['courier','Repartidor']]:[])]:
   role==='restaurant'?[['restaurant','Cliente'],...(order.courierResponse==='accepted'?[['dispatch','Repartidor']]:[])]:
   role==='courier'?[['courier','Cliente'],['dispatch','Restaurante']]:[];
  return choices.map(([mode,label])=>({order,mode,label,closed:terminal.has(order.status)}));
 });
}
export default function CommunicationHub({role,orders,api,offline,openChat,chatOpen=false,restaurantId,canChat=true,onSessionError}){
 const [open,setOpen]=useState(false),[tab,setTab]=useState('chat'),[position,setPosition]=useState(()=>{
  try{const p=JSON.parse(localStorage.getItem('dvolada-help-position:'+role));return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?p:null}catch{return null}
 });
 const [category,setCategory]=useState(''),[detail,setDetail]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const drag=useRef(null),skip=useRef(false),pending=useRef(null),button=useRef(null),panel=useRef(null),inflight=useRef(false),mounted=useRef(true);
 const clamp=(x,y)=>({x:Math.max(8,Math.min(Math.max(8,window.innerWidth-64),x)),y:Math.max(8,Math.min(Math.max(8,window.innerHeight-140),y))});
 useEffect(()=>{const resize=()=>setPosition(p=>p?clamp(p.x,p.y):p);window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize)},[]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{if(!open)return;const onKey=e=>{if(e.key==='Escape'){setOpen(false);button.current?.focus()}};document.addEventListener('keydown',onKey);panel.current?.querySelector('button')?.focus();return()=>document.removeEventListener('keydown',onKey)},[open]);
 function down(e){if(e.button!==0)return;const r=e.currentTarget.getBoundingClientRect();drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};skip.current=false;e.currentTarget.setPointerCapture(e.pointerId)}
 function move(e){const g=drag.current;if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.hypot(dx,dy)>7)g.moved=true;if(g.moved)setPosition(clamp(g.left+dx,g.top+dy))}
 function finish(e,cancel=false){const g=drag.current;if(!g||g.id!==e.pointerId)return;drag.current=null;skip.current=cancel||g.moved;if(g.moved){const p=clamp(g.left+e.clientX-g.x,g.top+e.clientY-g.y);setPosition(p);try{localStorage.setItem('dvolada-help-position:'+role,JSON.stringify(p))}catch{}}}
 async function submit(e){
  e.preventDefault();if(inflight.current||offline||!category)return;
  const body={category,detail:detail.trim(),appVersion:import.meta.env.VITE_DVOLADA_APP_VERSION||'3.3.0'};
  const fingerprint=JSON.stringify([role,restaurantId,body]);
  if(pending.current?.fingerprint!==fingerprint)pending.current={fingerprint,key:crypto.randomUUID()};
  inflight.current=true;setBusy(true);setError('');setMessage('');
  try{const result=await api.submitAppReport(role,body,pending.current.key,restaurantId);
   if(!mounted.current)return;setMessage('Reporte recibido · referencia '+result.report.id.slice(0,8)+'. Lo veremos en Dvolada Control.');setDetail('');setCategory('');pending.current=null;
  }catch(err){if(!mounted.current)return;if(!onSessionError(err))setError(err.code==='APP_REPORT_LIMIT'?'Ya enviaste varios reportes. Intentá más tarde.':err.code==='REPORT_DETAIL_REQUIRED'?'Describí el problema con al menos 8 caracteres.':'No se confirmó el envío. Tu texto sigue aquí; podés reintentar.');}
  finally{inflight.current=false;if(mounted.current)setBusy(false)}
 }
 const choices=conversationChoices(role,orders,canChat).sort((a,b)=>Number(a.closed)-Number(b.closed));
 return <>
  {!chatOpen&&<button ref={button} type="button" className="dv-comms-fab" aria-label="Chat y ayuda; arrastrar para mover" aria-expanded={open} aria-controls="dvolada-comms"
   style={position?{left:position.x,top:position.y,right:'auto',bottom:'auto'}:undefined}
   onPointerDown={down} onPointerMove={move} onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)}
   onClick={e=>{if(e.detail!==0&&skip.current){skip.current=false;return;}setOpen(v=>!v)}}
   onKeyDown={e=>{const d={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}[e.key];if(!d)return;e.preventDefault();const r=e.currentTarget.getBoundingClientRect(),p=clamp(r.left+d[0],r.top+d[1]);setPosition(p);try{localStorage.setItem('dvolada-help-position:'+role,JSON.stringify(p))}catch{}}}>
   <MessageCircle size={26}/><span className="dv-comms-sr">Chat y ayuda</span>
  </button>}
  {open&&!chatOpen&&<section ref={panel} className="dv-comms-panel" id="dvolada-comms" role="dialog" aria-label="Chat y ayuda">
   <header><strong>Chat y ayuda</strong><button type="button" aria-label="Cerrar chat y ayuda" onClick={()=>{setOpen(false);button.current?.focus()}}><X size={21}/></button></header>
   <nav aria-label="Opciones de ayuda"><button type="button" className={tab==='chat'?'selected':''} onClick={()=>setTab('chat')}><MessageCircle size={17}/> Conversaciones</button><button type="button" className={tab==='report'?'selected':''} onClick={()=>setTab('report')}><AlertTriangle size={17}/> Reportar fallo</button></nav>
   {tab==='chat'?<div className="dv-comms-list">
    <p>Elegí el pedido y con quién querés hablar.</p>
    {!choices.length&&<p>{canChat?'Las conversaciones aparecen cuando tenés un pedido.':'Tu acceso permite reportar fallos. El propietario o encargado atiende los chats del restaurante.'}</p>}
    {choices.map(({order,mode,label,closed})=><button type="button" key={order.id+mode} onClick={()=>{setOpen(false);openChat(order,mode)}}>
     <MessageCircle size={19}/><span><strong>{label}</strong><small>Pedido #{order.orderNumber||order.id.slice(0,8)}{order.restaurantName?' · '+order.restaurantName:''}</small>{closed&&<small>Historial · conversación cerrada</small>}</span>
    </button>)}
   </div>:<form className="dv-comms-form" onSubmit={submit}>
    <p>Contanos qué falla en la app. El reporte llegará al equipo de Dvolada.</p>
    <label>¿Qué problema tenés?<select required value={category} disabled={busy} onChange={e=>{setCategory(e.target.value);setMessage('')}}><option value="">Seleccionar problema</option>{Object.entries(appReportCategories).map(([v,label])=><option value={v} key={v}>{label}</option>)}</select></label>
    <label>{category==='other'?'Describí el problema':'Detalles (opcional)'}<textarea rows={4} required={category==='other'} minLength={category==='other'?8:undefined} maxLength={1600} value={detail} disabled={busy} onChange={e=>setDetail(e.target.value)} placeholder="Qué estabas haciendo y qué pasó. No incluyas contraseñas ni datos de tarjetas."/></label>
    {offline&&<p role="status">Necesitás conexión para enviar el reporte.</p>}{error&&<p role="alert">{error}</p>}{message&&<p role="status" className="dv-comms-success">{message}</p>}
    <button type="submit" className="dvl-action" disabled={busy||offline||!category||(category==='other'&&detail.trim().length<8)}><Send size={17}/>{busy?'Enviando…':'Enviar reporte'}</button>
   </form>}
  </section>}
 </>;
}
