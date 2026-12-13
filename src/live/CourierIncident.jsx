import React,{useRef,useState} from 'react';
import './courier-incident.css';
import {courierIncidentReasons} from '../courier-incident-reasons.js';

export default function CourierIncident({order,api,busy,offline}){
 const [open,setOpen]=useState(false),[reason,setReason]=useState(''),[message,setMessage]=useState(''),[saving,setSaving]=useState(false);
 const pending=useRef(false),toggle=useRef(null);
 const heading='courier-report-'+order.id;
 async function report(event){
  event.preventDefault();
  if(pending.current||busy||offline||!Object.hasOwn(courierIncidentReasons,reason))return;
  setMessage('');pending.current=true;setSaving(true);
  try{
   const result=await api.courierReportIncident(order.id,reason);
   if(result?.received!==true)throw Error('Unconfirmed incident');
   setOpen(false);setReason('');setMessage('Reporte recibido por Dvolada Control. El pedido sigue activo.');
   toggle.current?.focus();
  }catch(error){
   setMessage(error?.status===404?'Ya no podés reportar este pedido. Actualizá tu lista.':error?.status===401||error?.status===403?'Iniciá sesión nuevamente para reportar.':'No se confirmó el envío. Volvé a intentar con la misma opción.');
  }finally{pending.current=false;setSaving(false)}
 }
 return <div className="dvl-stack">
  <button ref={toggle} type="button" className="dvl-action secondary" aria-expanded={open} aria-controls={open?heading:undefined}
   disabled={busy||offline||saving} onClick={()=>{setOpen(!open);setMessage('')}}>Reportar un problema</button>
  {open&&<form id={heading} className="dvl-panel dvl-stack" onSubmit={report}>
   <p>El reporte va a Dvolada Control y no cancela el pedido.</p>
   <fieldset className="dvl-stack dvl-courier-incident-options" disabled={busy||offline||saving}>
    <legend>¿Qué pasó?</legend>
    {Object.entries(courierIncidentReasons).map(([id,label])=><label key={id}>
     <input type="radio" name={heading+'-reason'} value={id} checked={reason===id} onChange={()=>setReason(id)}/> {label}
    </label>)}
   </fieldset>
   <button type="submit" className="dvl-action" disabled={busy||offline||saving||!reason}>{saving?'Enviando…':'Enviar reporte'}</button>
  </form>}
  {message&&<p role="status">{message}</p>}
 </div>;
}
