import React,{useEffect,useRef,useState} from 'react';
import {Bell,X} from 'lucide-react';
import {appReportCategories,appRoleLabels} from '../app-report-categories.js';

const intervalMs=60000;
function seenReports(key){
 try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value.filter(id=>typeof id==='string').slice(0,100):[]}
 catch{return []}
}

export default function ControlReportBell({api,offline,accountId,onOpen,activeReportId}){
 const key='dv_control_report_seen:'+accountId;
 const [seen,setSeen]=useState(()=>seenReports(key));
 const [reports,setReports]=useState(null),[error,setError]=useState(false),[open,setOpen]=useState(false);
 const dialogRef=useRef(null),buttonRef=useRef(null),refresh=useRef(null);
 useEffect(()=>{
  if(!activeReportId)return;
  const next=[activeReportId,...seenReports(key).filter(id=>id!==activeReportId)].slice(0,100);
  setSeen(next);try{localStorage.setItem(key,JSON.stringify(next))}catch{}
 },[key,activeReportId]);
 useEffect(()=>{
  if(offline||!api)return;
  let alive=true,inFlight=false,last=0;
  async function check(force=false){
   if(document.hidden||inFlight||!alive||(!force&&Date.now()-last<intervalMs))return;
   last=Date.now();inFlight=true;
   try{const result=await api.appReportNotices();if(alive){if(!Array.isArray(result.reports)){setError(true);return}setReports(result.reports);setError(false)}}
   catch{if(alive)setError(true)}
   finally{inFlight=false}
  }
  refresh.current=check;
  const wake=()=>void check();
  wake();const timer=setInterval(wake,intervalMs);document.addEventListener('visibilitychange',wake);
  return()=>{alive=false;refresh.current=null;clearInterval(timer);document.removeEventListener('visibilitychange',wake)}
 },[api,offline]);
 function toggle(){
  dialogRef.current.showModal();setOpen(true);void refresh.current?.();
 }
 function close(){
  dialogRef.current.close();setOpen(false);buttonRef.current?.focus();
 }
 function openReport(id){close();onOpen(id)}
 const unread=reports?.filter(report=>!seen.includes(report.id)).length??0;
 return <>
  <button ref={buttonRef} type="button" className="dvl-admin-icon-button dvl-report-bell" aria-label={'Notificaciones de fallos'+(unread?', '+unread+' sin leer':'')} aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
   <Bell size={18} aria-hidden="true"/>{unread>0&&<span aria-hidden="true">{unread}</span>}
  </button>
  <dialog ref={dialogRef} className="dvl-report-notices" aria-label="Notificaciones de fallos" onCancel={e=>{e.preventDefault();close()}}>
   <div className="dvl-report-notices-head"><h2>Notificaciones</h2><button type="button" className="dvl-admin-icon-button" aria-label="Cerrar notificaciones" onClick={close}><X size={18}/></button></div>
   <p>Fallos de apps recibidos recientemente.</p>
   {offline?<p>Estás sin conexión.</p>:error?<p role="status">No se pudieron actualizar los avisos.</p>:reports===null?<p role="status">Cargando avisos…</p>:reports.length===0?<p>No hay fallos nuevos.</p>:null}
   {reports?.map(report=><button key={report.id} type="button" className={'dvl-report-notice'+(!seen.includes(report.id)?' unread':'')} onClick={()=>openReport(report.id)}>
    <strong>{appReportCategories[report.category]||'Reporte de fallo'}{!seen.includes(report.id)&&<small>Nuevo</small>}</strong>
    <span>{appRoleLabels[report.app_role]} · Ref. {report.id.slice(0,8)}</span>
   </button>)}
   <button type="button" className="dvl-action secondary" onClick={()=>openReport(null)}>Ver todos los fallos</button>
  </dialog>
 </>;
}
