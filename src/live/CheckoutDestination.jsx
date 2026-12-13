import React,{useEffect,useRef,useState} from 'react';
import {parseDeliveryPoint,validDeliveryPoint} from './delivery-destination.js';

export default function CheckoutDestination({c,locked,editingLocked}){
 const [saved,setSaved]=useState([]),[draft,setDraft]=useState(null),[paste,setPaste]=useState(''),[selected,setSelected]=useState('');
 const [label,setLabel]=useState(''),[message,setMessage]=useState(''),[waiting,setWaiting]=useState(false);
 const generation=useRef(0);
 const lockedRef=useRef(editingLocked);lockedRef.current=editingLocked;
 useEffect(()=>{
  const current=++generation.current;
  c.loadDestinations().then(r=>{if(generation.current===current)setSaved(r.destinations||[])})
   .catch(()=>{if(generation.current===current)setMessage('No se pudieron cargar tus ubicaciones guardadas.')});
  return ()=>{generation.current++};
 },[]);
 function gps(){
  if(!navigator.geolocation){setMessage('GPS no disponible. Podés pegar coordenadas.');return;}
  const current=generation.current;
  setWaiting(true);setMessage('');
  const finish=()=>{if(generation.current!==current)return false;setWaiting(false);return !lockedRef.current;};
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(!finish())return;
   const point={latitude:coords.latitude,longitude:coords.longitude};
   if(!validDeliveryPoint(point)||!Number.isFinite(coords.accuracy)||coords.accuracy>500){
    setMessage('El GPS no encontró un punto preciso; pegá las coordenadas o probá de nuevo al aire libre.');return;
   }
   setDraft({...point,accuracy:Math.round(coords.accuracy)});
  },()=>{if(finish())setMessage('No se pudo obtener tu ubicación. Podés pegar las coordenadas o escribir la dirección.');},
  {enableHighAccuracy:true,timeout:12000,maximumAge:0});
 }
 const setPin=(pin)=>{setSelected('');c.setDestination(pin);};
 function choose(id){
  setSelected(id);
  const row=saved.find(x=>x.id===id);
  if(row){c.setDeliveryAddress(row.reference);c.setDestination({latitude:row.latitude,longitude:row.longitude});setDraft(null);}
 }
 async function save(){
  if(locked||waiting||!label.trim()||!validDeliveryPoint(c.destination))return;
  const current=generation.current;setWaiting(true);setMessage('');
  try{
   const {destination}=await c.saveDestination({label:label.trim(),reference:c.deliveryAddress,pin:c.destination});
   if(generation.current!==current)return;
   setSaved(v=>[...v.filter(row=>row.id!==destination.id),destination].sort((a,b)=>a.label.localeCompare(b.label,'es')));
   setSelected(destination.id);setLabel('');setMessage('Ubicación guardada.');
  }catch(e){if(generation.current===current)setMessage(e?.code==='DESTINATIONS_LIMIT'?'Ya tenés 12 ubicaciones guardadas. Quitá una primero.':'No se pudo guardar la ubicación.');}
  finally{if(generation.current===current)setWaiting(false);}
 }
 async function remove(){
  const id=selected;if(locked||waiting||!id)return;
  const current=generation.current;setWaiting(true);setMessage('');
  try{await c.deleteDestination(id);if(generation.current!==current)return;
   setSaved(v=>v.filter(row=>row.id!==id));setSelected('');setMessage('Se quitó de guardadas; el punto sigue en este pedido.');}
  catch{if(generation.current===current)setMessage('No se pudo quitar la ubicación guardada.');}
  finally{if(generation.current===current)setWaiting(false);}
 }
 return <section className="dv-batch3-box" aria-label="Ubicación de entrega">
  <label>Dirección o referencia {c.destination?'(opcional)':''}<textarea autoComplete="street-address" rows={2} maxLength={300}
   value={c.deliveryAddress} disabled={editingLocked} onChange={e=>{c.setDeliveryAddress(e.target.value);setSelected('')}}/></label>
  <button type="button" className="secondary" disabled={waiting||editingLocked||!!draft} onClick={gps}>Usar mi ubicación</button>
  <details><summary>Pegar coordenadas o enlace de mapa</summary>
   <label>Pin de entrega<input value={paste} maxLength={700} disabled={editingLocked||waiting} onChange={e=>setPaste(e.target.value)} placeholder="Ej. 14.43, -89.15"/></label>
   <button type="button" className="secondary" disabled={editingLocked||waiting||!paste.trim()} onClick={()=>{
    const point=parseDeliveryPoint(paste);setDraft(point);setMessage(point?'':'Usá coordenadas o un enlace completo con el pin, no un enlace corto.');
   }}>Revisar pin</button>
  </details>
  {draft&&<div className="surface" aria-label="Confirmar ubicación"><p>¿Entregamos en este punto? {draft.latitude.toFixed(6)}, {draft.longitude.toFixed(6)}
   {draft.accuracy!=null&&' · Precisión aproximada '+draft.accuracy+' m'}</p>
   <button type="button" className="primary" disabled={editingLocked} onClick={()=>{setPin({latitude:draft.latitude,longitude:draft.longitude});setDraft(null);setPaste('');}}>Confirmar este pin</button>
   <button type="button" className="secondary" onClick={()=>setDraft(null)}>Descartar</button>
  </div>}
  {c.destination&&<p>Pin elegido: {c.destination.latitude.toFixed(6)}, {c.destination.longitude.toFixed(6)}
   <button type="button" className="secondary" disabled={editingLocked} onClick={()=>setPin(null)}>Quitar pin</button></p>}
  {saved.length>0&&<><label>Mis ubicaciones<select value={selected} disabled={editingLocked||waiting} onChange={e=>choose(e.target.value)}>
   <option value="">Elegí Casa, Trabajo u otra</option>{saved.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</select></label>
   {selected&&<button type="button" className="secondary" disabled={locked||waiting} onClick={remove}>Quitar de guardadas</button>}</>}
  {c.destination&&<details><summary>Guardar este punto</summary><label>Nombre de la ubicación<input value={label} maxLength={40} placeholder="Casa o Trabajo"
   disabled={locked||waiting} onChange={e=>setLabel(e.target.value)}/></label>
   <button type="button" className="secondary" disabled={locked||waiting||!label.trim()} onClick={save}>Guardar ubicación</button></details>}
  {message&&<p role="status">{message}</p>}
 </section>;
}
