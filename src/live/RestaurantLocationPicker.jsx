import React,{useEffect,useRef,useState} from 'react';
import {MapPin,LocateFixed} from 'lucide-react';
import {HONDURAS_MAP_START,mapPoint,projectPin,unprojectPin,visibleTiles} from './restaurant-location-map.js';
import './restaurant-location-map.css';

function PinMap({center,zoom,setCenter,setZoom,draft,setDraft,disabled}){
 const box=useRef(null),press=useRef(null),loaded=useRef(new Set());
 const [size,setSize]=useState([0,0]),[issue,setIssue]=useState(false);
 useEffect(()=>{
  const el=box.current;if(!el)return;
  const resize=()=>setSize([el.clientWidth,el.clientHeight]);resize();
  const observer=new ResizeObserver(resize);observer.observe(el);return()=>observer.disconnect();
 },[]);
 const [w,h]=size,c=projectPin(center,zoom),p=draft?projectPin(draft,zoom):null;
 const tiles=visibleTiles(center,zoom,w,h);
 const ready=()=>tiles.some(tile=>loaded.current.has(tile.id));
 const pan=(x,y)=>{setIssue(false);setCenter(unprojectPin(c.x+x,c.y+y,zoom));};
 const hint='Tocá un punto para marcarlo o arrastrá para mover el mapa.';
 return <div>
  <p id="dvl-location-map-hint">{hint}</p>
  <div ref={box} className="dvl-location-map" role="group" aria-label="Mapa para elegir la ubicación"
    aria-describedby="dvl-location-map-hint" tabIndex={disabled?-1:0}
    onKeyDown={event=>{
     if(disabled)return;
     const moves={ArrowLeft:[-100,0],ArrowRight:[100,0],ArrowUp:[0,-100],ArrowDown:[0,100]};
     if(moves[event.key]){event.preventDefault();pan(...moves[event.key]);}
     if(event.key==='Enter'&&ready()){event.preventDefault();setDraft(center);}
    }}
    onPointerDown={event=>{
     if(disabled||event.button!==0||event.target.closest('button,a'))return;
     press.current={id:event.pointerId,x:event.clientX,y:event.clientY};
     event.currentTarget.setPointerCapture?.(event.pointerId);
    }}
    onPointerCancel={()=>{press.current=null;}}
    onPointerUp={event=>{
     const start=press.current;press.current=null;
     if(disabled||!start||start.id!==event.pointerId)return;
     const dx=event.clientX-start.x,dy=event.clientY-start.y;
     if(Math.hypot(dx,dy)>8){pan(-dx,-dy);return;}
     if(!ready())return;
     const rect=event.currentTarget.getBoundingClientRect();
     setDraft(unprojectPin(c.x+event.clientX-rect.left-w/2,c.y+event.clientY-rect.top-h/2,zoom));
    }}>
   {tiles.map(tile=><img key={tile.id} alt="" draggable="false" referrerPolicy="origin" width="256" height="256" src={tile.url}
     style={{left:tile.x,top:tile.y}} onLoad={()=>{if(loaded.current.size>60)loaded.current.clear();loaded.current.add(tile.id);}} onError={()=>setIssue(true)}/>)}
   {p&&<span className="dvl-location-pin" aria-label="Punto seleccionado" role="img" style={{left:p.x-c.x+w/2,top:p.y-c.y+h/2}}><MapPin size={29}/></span>}
   <div className="dvl-location-zoom">
    <button type="button" aria-label="Acercar mapa" disabled={disabled||zoom>=19} onClick={()=>{setIssue(false);setZoom(zoom+1);}}>+</button>
    <button type="button" aria-label="Alejar mapa" disabled={disabled||zoom<=5} onClick={()=>{setIssue(false);setZoom(zoom-1);}}>−</button>
   </div>
   <a className="dvl-location-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
  </div>
  {issue&&<p role="status">El mapa no cargó completo. Podés usar tu ubicación o dejar la dirección escrita.</p>}
 </div>;
}

export default function RestaurantLocationPicker({point,onChange,disabled}){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(null),[center,setCenter]=useState(HONDURAS_MAP_START);
 const [zoom,setZoom]=useState(15),[waiting,setWaiting]=useState(false),[status,setStatus]=useState('');
 const generation=useRef(0),locked=useRef(disabled);locked.current=disabled;
 useEffect(()=>()=>{generation.current++;},[]);
 const current=mapPoint(point);
 const cancel=()=>{generation.current++;setOpen(false);setWaiting(false);setDraft(null);setStatus('');};
 function showMap(){
  setCenter(current??HONDURAS_MAP_START);setDraft(current);setZoom(current?17:15);setOpen(true);setStatus('');
 }
 function gps(){
  if(!navigator.geolocation){setStatus('Este dispositivo no ofrece ubicación. Elegí un punto en el mapa.');return;}
  const request=++generation.current;setWaiting(true);setStatus('Buscando tu ubicación…');
  const finish=()=>{if(generation.current!==request)return false;setWaiting(false);return !locked.current;};
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(!finish())return;
   const p=mapPoint(coords);
   if(!p||!Number.isFinite(coords.accuracy)||coords.accuracy>150){
    setStatus('La señal GPS es poco precisa. Elegí el punto en el mapa.');return;
   }
   setCenter(p);setDraft(p);setZoom(17);setOpen(true);
   setStatus('GPS aproximado a '+Math.round(coords.accuracy)+' m. Revisá el pin antes de usarlo.');
  },error=>{if(finish())setStatus(error.code===1?'No diste permiso de ubicación. Podés elegir el punto en el mapa.':'No se pudo obtener tu ubicación. Elegí un punto en el mapa.');},
  {enableHighAccuracy:true,maximumAge:0,timeout:12000});
 }
 return <fieldset className="dvl-options dvl-location-picker">
  <legend>Ubicación del restaurante</legend>
  <p>{current?'Hay un punto seleccionado para la recogida.':'Marcá dónde recoge el repartidor. No hace falta escribir coordenadas.'}</p>
  <div className="dvl-inline">
   <button type="button" className="dvl-action secondary" disabled={disabled||waiting} onClick={()=>open?cancel():showMap()}><MapPin size={17} aria-hidden="true"/>{open?'Cerrar mapa':'Elegir en el mapa'}</button>
   <button type="button" className="dvl-action secondary" disabled={disabled||waiting} onClick={gps}><LocateFixed size={17} aria-hidden="true"/>Usar mi ubicación</button>
   {current&&!open&&<button type="button" className="dvl-action secondary" disabled={disabled||waiting} onClick={()=>{onChange(null);setStatus('Punto quitado del borrador. Tocá Guardar perfil para aplicar.');}}>Quitar punto</button>}
  </div>
  {open&&<>
   <PinMap {...{center,zoom,setCenter,setZoom,draft,setDraft,disabled}}/>
   <div className="dvl-inline">
    <button type="button" className="dvl-action" disabled={disabled||!draft||waiting} onClick={()=>{onChange(draft);cancel();setStatus('Punto elegido. Tocá Guardar perfil para aplicar.');}}>Usar este punto</button>
    <button type="button" className="dvl-action secondary" onClick={cancel}>Cancelar</button>
   </div>
  </>}
  {status&&<p role="status">{status}</p>}
 </fieldset>;
}
