import React,{useEffect,useRef,useState} from 'react';
import {appReportCategories,appRoleLabels} from '../app-report-categories.js';
import './communication-hub.css';
const states={open:'Recibidos',review:'En revisión',resolved:'Resueltos'};
export default function AppFailureQueue({api,offline,selectedId,onClearSelection}){
 const [status,setStatus]=useState('open'),[app,setApp]=useState(''),[data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[tick,setTick]=useState(0);
 const revision=useRef(0);
 useEffect(()=>{if(offline)return;const generation=++revision.current;setData(null);setError('');(selectedId?api.appReport(selectedId).then(({report})=>({reports:[report],next:null})):api.appReports({status,app})).then(result=>{if(generation===revision.current){setData(result);setError('')}}).catch(()=>{if(generation===revision.current)setError(selectedId?'No se pudo abrir este reporte. Podés volver a la lista.':'No se pudieron cargar los reportes.')});return()=>{revision.current++}},[api,status,app,offline,tick,selectedId]);
 async function more(){if(busy||!data?.next||offline)return;const generation=revision.current;setBusy(true);try{const next=await api.appReports({status,app,before:data.next});if(generation===revision.current)setData(old=>({reports:[...old.reports,...next.reports],next:next.next}));}catch{setError('No se pudieron cargar más reportes.')}finally{setBusy(false)}}
 async function update(event,report){event.preventDefault();if(busy||offline)return;const values=Object.fromEntries(new FormData(event.currentTarget));setBusy(true);setError('');try{await api.updateAppReport(report.id,{...values,version:report.version});setTick(v=>v+1);}catch(err){setError(err.code==='APP_REPORT_CHANGED'?'El otro administrador ya actualizó este reporte. Actualizá la lista.':'No se confirmó la actualización.');}finally{setBusy(false)}}
 return <section className="dvl-panel dvl-stack" aria-label="Fallos de las aplicaciones"><h2>Fallos de las aplicaciones</h2><p>Reportes enviados desde Cliente, Restaurantes y Repartidores.</p>
  {selectedId?<button type="button" className="dvl-action secondary" onClick={onClearSelection}>Volver a todos los fallos</button>:<div className="dvl-grid"><label>Estado<select value={status} onChange={e=>setStatus(e.target.value)}>{Object.entries(states).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label><label>Aplicación<select value={app} onChange={e=>setApp(e.target.value)}><option value="">Todas</option>{Object.entries(appRoleLabels).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label></div>}
  <button type="button" className="dvl-action secondary" disabled={offline||busy} onClick={()=>setTick(v=>v+1)}>Actualizar reportes</button>
  {error&&<p role="alert">{error}</p>}{offline&&<p>Sin conexión.</p>}{!offline&&!data&&!error&&<p role="status">Cargando reportes…</p>}
  {data?.reports.length===0&&<p>No hay reportes con estos filtros.</p>}
  {data?.reports.map(report=><details className="dv-app-report" key={report.id} open={selectedId?true:undefined}><summary><strong>{appReportCategories[report.category]}</strong> · {appRoleLabels[report.app_role]} · Ref. {report.id.slice(0,8)}</summary>
   <p>{report.detail||'Sin detalles adicionales.'}</p><small>Enviado por {report.reporter_name}{report.restaurant_name?' · '+report.restaurant_name:''}</small><small>{new Date(report.opened_at*1000).toLocaleString('es-HN',{timeZone:'America/Tegucigalpa'})}</small>
   {report.resolution&&<p>Resolución: {report.resolution}</p>}
   {report.status!=='resolved'&&<form className="dvl-stack" onSubmit={e=>update(e,report)}><label>Atención<select name="status" defaultValue="review"><option value="review">En revisión</option><option value="resolved">Resuelto</option></select></label><label>Resolución al cerrar<textarea name="resolution" maxLength={1600} rows={3}/></label><button className="dvl-action" disabled={offline||busy}>Guardar atención</button></form>}
  </details>)}
  {data?.next&&<button type="button" className="dvl-action secondary" disabled={offline||busy} onClick={more}>Ver más reportes</button>}
 </section>;
}
