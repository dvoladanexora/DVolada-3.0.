import {locationWorthSending,visiblePoll} from './request-budget.js';
import React,{useEffect,useRef,useState} from 'react';
import {Bike,LocateFixed} from 'lucide-react';
import './delivery-tracking.css';

export const duringRoute=order=>order.courierResponse==='accepted'&&['En camino','En ubicación'].includes(order.status);
const MAX_AGE=90;
const readableAge=value=>value<60?'hace '+value+' s':'hace '+Math.floor(value/60)+' min';

export function CourierLocation({api,orderId,offline}){
 const [sharing,setSharing]=useState(false),[message,setMessage]=useState(''),[stopping,setStopping]=useState(false);
 const last=useRef(null),lastAttempt=useRef(0),pending=useRef(null);
 useEffect(()=>{
  if(!sharing||offline||!navigator.geolocation)return;
  let alive=true;
  function error(e){
   if(!alive)return;
   setMessage(e.code===1?'No diste permiso de ubicación. Podés habilitarlo en los ajustes del navegador.':'No se pudo obtener tu ubicación. Buscá mejor señal.');
   if(e.code===1)setSharing(false);
  }
  const id=navigator.geolocation.watchPosition(position=>{
   if(!alive||document.hidden||pending.current||!navigator.onLine)return;
   const {latitude,longitude,accuracy}=position.coords;
   if(Date.now()-position.timestamp>20000||!Number.isFinite(accuracy)||accuracy>200){
    setMessage('Esperando una ubicación más precisa…');return;
   }
   const sample={latitude,longitude,accuracy,capturedAt:Math.floor(position.timestamp/1000)};
   const now=Date.now();
   if(now-lastAttempt.current<12000||!locationWorthSending(now,last.current,sample))return;
   lastAttempt.current=now;
   const update=api.shareCourierLocation(orderId,sample);
   pending.current=update;
   update.then(()=>{last.current={...sample,sentAt:now};if(alive)setMessage('Ubicación compartida. Mantené la app visible durante el trayecto.')},e=>{
    if(!alive)return;
    if([401,403,404,409].includes(e.status))setSharing(false);
    setMessage([401,403,404,409].includes(e.status)?'Esta entrega ya no admite ubicación.':'No se pudo actualizar la ubicación. Volveremos a intentar.');
   }).finally(()=>{if(pending.current===update)pending.current=null});
  },error,{enableHighAccuracy:true,maximumAge:3000,timeout:18000});
  return()=>{alive=false;navigator.geolocation.clearWatch(id)};
 },[api,orderId,sharing,offline]);
 async function stop(){
  setStopping(true);setSharing(false);
  try{
   await pending.current?.catch(()=>{});
   if(offline)throw Error('offline');
   await api.stopCourierLocation(orderId);
   setMessage('Dejaste de compartir tu ubicación.');
  }catch{setMessage('La app dejó de enviar tu ubicación. El último punto caducará en breve.')}
  finally{setStopping(false)}
 }
 return <section className="dv-track-box" aria-label="Ubicación para tu cliente">
  <button type="button" className="dvl-action secondary" disabled={stopping||offline&&!sharing} onClick={()=>{
   if(sharing){stop();return}
   if(!navigator.geolocation){setMessage('Activá la ubicación en un navegador compatible.');return}
   last.current=null;lastAttempt.current=0;setMessage('Buscando tu ubicación…');setSharing(true);
  }}><LocateFixed size={17} aria-hidden="true"/> {sharing?'Dejar de compartir':'Compartir ubicación con el cliente'}</button>
  <p role="status">{offline&&sharing?'Sin internet. No se está actualizando tu ubicación.':message||'Solo el cliente de este pedido podrá verla durante la entrega.'}</p>
 </section>;
}

function project(lat,lon,z){
 const phi=Math.max(-85.051,Math.min(85.051,lat))*Math.PI/180,n=2**z*256;
 return [((lon+180)/360)*n,(1-Math.asinh(Math.tan(phi))/Math.PI)*n/2];
}

function DeliveryMap({location}){
 const [zoom,setZoom]=useState(15),[failed,setFailed]=useState(false);
 const box=useRef(null),[size,setSize]=useState([0,0]);
 useEffect(()=>{
  if(!box.current)return;
  const el=box.current;
  const resize=()=>setSize([el.clientWidth,el.clientHeight]);
  const ro=new ResizeObserver(resize);ro.observe(el);resize();return()=>ro.disconnect();
 },[]);
 const [px,py]=project(location.latitude,location.longitude,zoom),[w,h]=size;
 const left=px-w/2,top=py-h/2,span=2**zoom,tiles=[];
 for(let x=Math.floor(left/256);w&&x<=Math.floor((left+w-1)/256);x++){
  for(let y=Math.floor(top/256);h&&y<=Math.floor((top+h-1)/256);y++){
   if(y>=0&&y<span)tiles.push({x,y,tileX:(x%span+span)%span});
  }
 }
 return <div className="dv-track-map" ref={box} role="region" aria-label="Mapa de la última ubicación del repartidor">
  {tiles.map(({x,y,tileX})=><img key={zoom+'/'+x+'/'+y} alt="" draggable="false" referrerPolicy="origin"
   onError={()=>setFailed(true)} width="256" height="256" src={'https://tile.openstreetmap.org/'+zoom+'/'+tileX+'/'+y+'.png'}
   style={{left:x*256-left,top:y*256-top}}/>)}
  <span className="dv-track-marker" aria-hidden="true"><Bike size={22}/></span>
  <div className="dv-track-zoom">
   <button type="button" aria-label="Acercar mapa" disabled={zoom>=17} onClick={()=>{setFailed(false);setZoom(z=>z+1)}}>+</button>
   <button type="button" aria-label="Alejar mapa" disabled={zoom<=13} onClick={()=>{setFailed(false);setZoom(z=>z-1)}}>−</button>
  </div>
  {failed&&<span className="dv-track-tile-warning">No se pudo cargar el mapa completo.</span>}
  <a className="dv-track-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
 </div>;
}

export function CustomerLocation({api,orderId,offline}){
 const [open,setOpen]=useState(false),[point,setPoint]=useState(null),[failed,setFailed]=useState(false),[clock,setClock]=useState(Date.now);
 useEffect(()=>{
  if(!open)return;
  const timer=setInterval(()=>setClock(Date.now()),1000);
  return()=>clearInterval(timer);
 },[open]);
 useEffect(()=>{
  if(!open||offline)return;
  let alive=true,controller,emptyChecks=0;
  async function read(){
   controller=new AbortController();
   try{
    const response=await api.customerOrderLocation(orderId,controller.signal);
    if(alive){emptyChecks=response.location?0:emptyChecks+1;setPoint(response.location??null);setFailed(false);setClock(Date.now())}
   }catch(e){if(alive){if(e.status>0)setPoint(null);setFailed(true)}}
  }
  const stop=visiblePoll({task:read,delay:()=>emptyChecks>=2?24000:12000});
  return()=>{alive=false;stop();controller?.abort()};
 },[api,orderId,open,offline]);
 const age=Math.max(0,Math.floor(clock/1000)-Number(point?.updatedAt));
 const current=point&&age<MAX_AGE&&Number.isFinite(point.latitude)&&Number.isFinite(point.longitude);
 return <details className="dv-track-box" onToggle={e=>{const next=e.currentTarget.open;setOpen(next);if(!next){setPoint(null);setFailed(false)}}}>
  <summary>Seguir mi pedido</summary>
  {open&&<>
  <p role="status">{current?((offline||failed||age>=45)?'Última ubicación '+readableAge(age):'Ubicación actualizada '+readableAge(age)):
   (offline?'Sin internet.':failed?'No se pudo consultar la ubicación.':'Aún no hay una ubicación reciente del repartidor.')}</p>
  {current&&<DeliveryMap location={point}/>}
  </>}
 </details>;
}
