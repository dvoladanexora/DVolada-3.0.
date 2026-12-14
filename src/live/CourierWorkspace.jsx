import {googleDestinationUrl,validDeliveryPoint} from './delivery-destination.js';
import React,{useEffect,useRef,useState} from 'react';
import CourierIncident from './CourierIncident.jsx';
import CourierPinDialog from './CourierPinDialog.jsx';
import {CourierLocation,duringRoute} from './DeliveryTracking.jsx';

const labels={Listo:'Confirmar recogida',Recogido:'Salir a entregar','En camino':'Confirmar llegada'};
const next={Listo:'Recogido',Recogido:'En camino','En camino':'En ubicación'};
const settlements={pending:'Pendiente',calculated:'Calculada',approved:'Aprobada',paid:'Pagada'};
const transportLabels={motorcycle:'Motocicleta',car:'Automóvil',bicycle:'Bicicleta',walking:'A pie',other:'Otro'};
const date=value=>new Date(value*1000).toLocaleString('es-HN',{timeZone:'America/Tegucigalpa'});
const mapUrl=destination=>'https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination});
function Button({secondary=false,...props}){
 return <button type="button" className={'dvl-action'+(secondary?' secondary':'')} {...props}/>;
}

export function CourierApplication({api,busy,offline,account,run,standalone=false,onApproved}){
 const [requested,setRequested]=useState(null),[decision,setDecision]=useState(''),[error,setError]=useState(false);
 useEffect(()=>{
  if(offline)return;
  let active=true;
  async function refresh(){
   if(document.hidden)return;
   try{
    const data=await api.courierApplication(false);
    if(active){setDecision(data.status);setRequested(data.requested&&!data.needsDetails);setError(false)}
   }catch(e){
    if(!active)return;
    if(e.status===403&&standalone){
     try{const me=await api.me(true);if(active&&me.user.role==='courier')onApproved(me)}
     catch{if(active)setError(true)}
    }else setError(true);
   }
  }
  refresh();
  const timer=standalone?setInterval(refresh,15000):null;
  return()=>{active=false;clearInterval(timer)};
 },[api,account,offline,standalone,onApproved]);
 if(requested===null)return <p role="status">{offline?'Conectate para consultar tu solicitud.':error?'No se pudo consultar tu solicitud.':'Consultando tu solicitud…'}</p>;
 return <details className="dvl-panel dvl-span" open={standalone||undefined}>
  <summary>Trabajá como repartidor</summary>
  {requested?<p role="status">Solicitud recibida. Estamos revisando tus datos. Podrás trabajar cuando el Centro de Control apruebe tu cuenta.</p>:
   <form className="dvl-stack" onSubmit={async event=>{
    event.preventDefault();
    const values=Object.fromEntries(new FormData(event.currentTarget));
    const response=await run(()=>api.courierApplication({...values,phone:'+504'+values.phone}),{refresh:false});
    if(response)setRequested(response.requested&&!response.needsDetails);
   }}>
    {decision==='rejected'&&<p role="status">Tu solicitud anterior fue rechazada. Podés enviar una nueva con los datos corregidos.</p>}
    <label>Teléfono o WhatsApp (+504)<input name="phone" required inputMode="numeric" autoComplete="tel-national" pattern="[0-9]{8}" maxLength={8}/></label>
    <label>Medio de transporte<select name="transport">{Object.entries(transportLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>Zona de cobertura<input name="zone" required minLength={2} maxLength={100}/></label>
    <button className="dvl-action" disabled={busy||offline}>Solicitar acceso de repartidor</button>
   </form>}
 </details>;
}

export function CourierApplications({api,run,busy,offline,errorLabel}){
 const [applications,setApplications]=useState(null),[error,setError]=useState('');
 useEffect(()=>{
  if(offline)return;
  let active=true;
  let refreshing=false;
  async function refresh(){
   if(document.hidden||refreshing)return;
   refreshing=true;
   try{
    const rows=[];
    let after='';
    do{
     const page=await api.courierApplications(after);
     rows.push(...page.applications);
     after=page.next;
    }while(active&&after);
    if(active){setApplications(rows);setError('')}
   }catch(err){if(active)setError(errorLabel(err))}
   finally{refreshing=false}
  }
  refresh();const timer=setInterval(refresh,15000);
  return()=>{active=false;clearInterval(timer)};
 },[api,offline,errorLabel]);
 return <section className="dvl-panel dvl-stack">
  <h2>Solicitudes de repartidores</h2>
  {error&&<p role="alert">{error}</p>}
  {applications?.length===0&&<p>No hay solicitudes pendientes.</p>}
  {applications?.map(person=><div className="dvl-row" key={person.user_id}>
   <span>{person.display_name} · {date(person.created_at)}{person.service_zone&&<> · {transportLabels[person.transport]} · {person.service_zone}</>}</span>
   {person.contact_phone&&<a href={'https://wa.me/'+person.contact_phone.slice(1)} target="_blank" rel="noreferrer">WhatsApp</a>}
   <Button secondary disabled={busy||offline} onClick={async()=>{
    const done=await run(()=>api.adminEnrollCourier(person.user_id,person.created_at));
    if(done)setApplications(rows=>rows.filter(row=>row.user_id!==person.user_id));
   }}>Habilitar cuenta</Button>
   <Button secondary disabled={busy||offline} onClick={async()=>{
    const done=await run(()=>api.rejectCourierApplication(person.user_id,person.created_at));
    if(done)setApplications(rows=>rows.filter(row=>row.user_id!==person.user_id));
   }}>Rechazar solicitud</Button>
  </div>)}
 </section>;
}

function CourierOrder({order,api,busy,offline,profile,action,openChat,tracking}){
 const retry=useRef(new Map());
 const disabled=busy||offline;
 const accepted=order.courierResponse==='accepted';
 const coords=Number.isFinite(order.pickupLatitude)&&Number.isFinite(order.pickupLongitude);
 const pickup=coords?order.pickupLatitude+','+order.pickupLongitude:order.pickupAddress?.trim();
 async function mutate(name,invoke){
  const old=retry.current.get(name);
  const key=old?.version===order.version?old.key:crypto.randomUUID();
  retry.current.set(name,{key,version:order.version});
  let problem;
  const result=await action(async()=>{try{return await invoke(key)}catch(error){problem=error;throw error}});
  if(result||(problem?.status>0&&(name!=='pin'||problem.status<500)))retry.current.delete(name);
  return {result,problem};
 }
 const stage=['Recogido','En camino'].includes(order.status)?1:order.status==='En ubicación'?2:0;
 return <article className="dvl-panel dvl-stack dv-courier-ticket">
  <header className="dvl-row"><div><small>Pedido {order.orderNumber}</small><h3>{order.restaurantName}</h3></div><strong>{order.status}</strong></header>
  {!accepted?<><p>La ubicación de recogida y la dirección de entrega se muestran después de aceptar.</p>
   <small>Oferta vigente hasta {date(order.offerExpiresAt)}</small>
   <div className="dvl-inline">
    <Button disabled={disabled||!profile?.available} onClick={()=>mutate('accept',key=>api.courierOffer(order,'accept',key))}>Aceptar pedido</Button>
    <Button secondary disabled={disabled} onClick={()=>mutate('reject',key=>api.courierOffer(order,'reject',key))}>Rechazar</Button>
   </div>
  </>:<>
   <ol className="dv-courier-steps" aria-label="Progreso de la entrega">
    {['Recogida','En ruta','Entrega'].map((text,i)=><li key={text} aria-current={stage===i?'step':undefined}>{text}</li>)}
   </ol>
   <p className="dv-courier-stop"><strong>{stage===0?'Recogida: ':'Entrega: '}</strong>{stage===0?(order.pickupAddress||'Confirmá con el restaurante.'):(order.deliveryAddress||'Confirmá con el cliente.')}</p>
   {next[order.status]&&<Button disabled={disabled} onClick={()=>mutate(order.status,key=>api.courierStatus(order,next[order.status],key))}>
    {labels[order.status]}
   </Button>}
   {order.status==='En ubicación'&&<CourierPinDialog orderNumber={order.orderNumber} busy={busy} offline={offline}
    onPinEdit={()=>retry.current.delete('pin')} submitPin={pin=>mutate('pin',key=>api.courierDeliver(order,pin,key))}/>}
   {stage===0&&pickup&&!offline&&<a className="dvl-action secondary" href={mapUrl(pickup)} target="_blank" rel="noopener noreferrer">Mapa de recogida</a>}
   {stage!==0&&(validDeliveryPoint(order.deliveryDestination)||order.deliveryAddress)&&!offline&&<a className="dvl-action secondary" href={googleDestinationUrl(order.deliveryDestination||order.deliveryAddress)} target={validDeliveryPoint(order.deliveryDestination)&&navigator.userAgent.includes("DvoladaAndroid/")?undefined:"_blank"} rel="noopener noreferrer">Navegar a la entrega</a>}
   {tracking&&duringRoute(order)&&<CourierLocation api={api} orderId={order.id} offline={offline}/>}
   <details><summary>Direcciones y contacto</summary>
   <div className="dvl-stack">
    <span>Recogida · {order.pickupAddress||'Consultá la ubicación con el restaurante'}</span>
    <span>Entrega · {order.deliveryAddress||(validDeliveryPoint(order.deliveryDestination)?'Pin confirmado por el cliente':'Consultá la dirección con el cliente')}</span>
    {pickup&&!offline&&<a className="dvl-action secondary" href={mapUrl(pickup)} target="_blank" rel="noopener noreferrer">Mapa de recogida</a>}
    {(validDeliveryPoint(order.deliveryDestination)||order.deliveryAddress)&&!offline&&<a className="dvl-action secondary" href={googleDestinationUrl(order.deliveryDestination||order.deliveryAddress)} target={validDeliveryPoint(order.deliveryDestination)&&navigator.userAgent.includes("DvoladaAndroid/")?undefined:"_blank"} rel="noopener noreferrer">Navegar a la entrega</a>}
    <small>Si el mapa no encuentra la ubicación, confirmala en el chat antes de salir.</small>
   </div>
   <div className="dvl-inline">
    <Button secondary disabled={offline} onClick={()=>openChat(order,'courier')}>Chat con cliente</Button>
    <Button secondary disabled={offline} onClick={()=>openChat(order,'dispatch')}>Chat con restaurante</Button>
   </div>
   </details>
   {['Aceptado','Preparando','Listo','Recogido','En camino','En ubicación'].includes(order.status)&&<CourierIncident {...{order,api,busy,offline}}/>}
  </>}
 </article>;
}

function exportPeriods(periods){
 const csvField=value=> '"'+String(value).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';
 const amount=value=>(value/100).toFixed(2);
 const header=['Restaurante','Desde','Hasta','Estado','Ganancias (L)','Ajustes (L)'];
 const rows=periods.map(period=>[csvField(period.restaurantName),csvField(date(period.periodFrom)),csvField(date(period.periodUntil)),
  settlements[period.settlementStatus],amount(period.earningsMinor),amount(period.adjustmentMinor)]);
 const terms=[header,...rows].map(row=>row.join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\uFEFF'+terms],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='mis-liquidaciones.csv';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function CourierHistory({api,run,busy,offline,money,openChat}){
 const [data,setData]=useState(null);
 async function load(cursor){
  const result=await run(()=>api.courierHistory(cursor),{refresh:false});
  if(result)setData(prev=>cursor?{...prev,...result,orders:[...prev.orders,...result.orders]}:result);
 }
 return <section className="dvl-panel dvl-stack" id="historial-entregas">
  <h2>Entregas y liquidaciones</h2>
  <Button secondary disabled={busy||offline} onClick={()=>load()}>Consultar historial y ganancias</Button>
  {data?.earningsSummary&&<section className="dvl-panel dvl-stack" aria-label="Ganancias de envíos">
   <h3>Ganancias de envíos</h3>
   <p>Mes actual en Honduras · {data.earningsSummary.month}</p>
   <div className="dvl-grid">
    <p>Entregas completadas: <strong>{data.earningsSummary.deliveries}</strong></p>
    <p>Generado por envíos: <strong>{money(data.earningsSummary.grossMinor)}</strong></p>
    <p>Comisión calculada · L 5 por entrega: <strong>{money(data.earningsSummary.commissionMinor)}</strong></p>
    <p>Ganancia neta estimada: <strong>{money(data.earningsSummary.netMinor)}</strong></p>
   </div>
   <small>Este cálculo no registra cobros ni pagos. Consultá el saldo registrado abajo, en Comisiones Dvolada.</small>
  </section>}
  {data?.commissions&&<div className="dvl-panel dvl-stack"><h3>Comisiones Dvolada</h3><p>L 5 por pedido entregado. Sin cuota mensual ni débito automático.</p><div className="dvl-grid"><p>Entregas con comisión: <strong>{data.commissions.deliveries}</strong></p><p>Total registrado: <strong>{money(data.commissions.chargedMinor)}</strong></p><p>Pagado: <strong>{money(data.commissions.paidMinor)}</strong></p><p>Saldo pendiente: <strong>{money(data.commissions.outstandingMinor)}</strong></p></div><small>La comisión se registra por separado de tus liquidaciones de envíos.</small></div>}
  {data?.orders.length===0&&<p>No hay entregas completadas.</p>}
  {data?.orders.map(order=><article className="dvl-stack" key={order.id}>
   <strong>{order.orderNumber} · {order.restaurantName}</strong>
   <span>{date(order.deliveredAt)} · {order.earningsMinor===null?'Pendiente de liquidación':money(order.earningsMinor)}</span>
   {order.commissionMinor!=null&&<small>Comisión: {money(order.commissionMinor)} · {order.commissionPaidMinor===order.commissionMinor?'Pagada':'Pendiente '+money(order.commissionMinor-order.commissionPaidMinor)}</small>}
   <div className="dvl-inline">
    <Button secondary disabled={offline} onClick={()=>openChat(order,'courier')}>Conversación con cliente</Button>
    <Button secondary disabled={offline} onClick={()=>openChat(order,'dispatch')}>Conversación con restaurante</Button>
   </div>
  </article>)}
  {data?.nextCursor&&<Button secondary disabled={busy||offline} onClick={()=>load(data.nextCursor)}>Cargar más entregas</Button>}
  {!!data?.periods.length&&<details><summary>Resumen por período</summary>
   <Button secondary onClick={()=>exportPeriods(data.periods)}>Exportar liquidaciones visibles</Button>
   <ul>{data.periods.map(period=><li key={period.id}>{period.restaurantName} · {date(period.periodFrom)} — {date(period.periodUntil)} ·
    {' '+settlements[period.settlementStatus]} · {money(period.earningsMinor)}
    {!!period.adjustmentMinor&&' · ajustes '+money(period.adjustmentMinor)}</li>)}</ul>
  </details>}
 </section>;
}

export function CourierConsole({api,tracking=false,profile,orders,availableOrders=[],busy,offline,action,run,money,openChat,endSession}){
 const [confirm,setConfirm]=useState(false);
 const booked=orders.length;
 const active=orders.filter(o=>o.courierResponse==='accepted'),offered=orders.filter(o=>o.courierResponse!=='accepted');
 const status=offline?'Sin conexión':!profile?'Consultando disponibilidad…':
  !profile.available?'Desconectado':booked>=profile.capacity?'Ocupado':'Disponible';
 return <div className="dvl-stack dv-courier-home">
  <section className="dvl-panel dvl-stack" aria-label="Disponibilidad">
   <p role="status">{status}{profile&&' · '+booked+' de '+profile.capacity+' espacios ocupados'}</p>
   {profile&&<Button disabled={busy||offline} onClick={()=>action(()=>api.courierAvailability(!profile.available))}>
    {profile.available?'Dejar de recibir ofertas':'Conectarme para recibir ofertas'}
   </Button>}
   <small>Podés completar pedidos ya aceptados aunque dejés de recibir ofertas.</small>
  </section>
  {offline&&<p role="status">Conectate para actualizar o confirmar una entrega.</p>}
  <section className="dvl-stack" id="entregas"><h2>Mis pedidos</h2>
   <div className="dvl-grid">{active.map(order=><CourierOrder key={order.id} {...{order,api,busy,offline,profile,action,openChat,tracking}}/>)}</div>
   {!active.length&&<p>Sin entregas en curso.</p>}
  </section>
  <section className="dvl-panel dvl-stack">
   <h2>Pedidos disponibles</h2>
   {offered.map(order=><CourierOrder key={order.id} {...{order,api,busy,offline,profile,action,openChat,tracking}}/>)}
   {!offline&&profile?.available&&booked<profile.capacity&&availableOrders.length===0&&offered.length===0&&<p>No hay pedidos disponibles.</p>}
   {!profile?.available&&<p>Conectate para consultar pedidos disponibles.</p>}
   {profile?.available&&booked>=profile.capacity&&<p>Completá un pedido para liberar espacio.</p>}
   {!offline&&availableOrders.map(order=><div className="dvl-row" key={order.id}>
    <span><strong>{order.orderNumber}</strong> · {order.restaurantName} · {order.status}</span>
    <Button disabled={busy||!profile?.available||booked>=profile.capacity} onClick={()=>
     action(()=>api.takeCourierOrder(order,crypto.randomUUID()))}>Tomar pedido</Button>
   </div>)}
  </section>
  <details className="dvl-panel"><summary>Historial y liquidaciones</summary>
   <CourierHistory {...{api,run,busy,offline,money,openChat}}/>
  </details>
  <details className="dvl-panel"><summary>Sesiones de la cuenta</summary>
   {!confirm?<Button secondary disabled={busy||offline} onClick={()=>setConfirm(true)}>Cerrar todas mis sesiones</Button>:
    <div className="dvl-inline">
     <Button disabled={busy||offline} onClick={async()=>{
      if(await run(()=>api.revokeCourierSessions(),{refresh:false}))endSession();
     }}>Confirmar cierre de todas las sesiones</Button>
     <Button secondary onClick={()=>setConfirm(false)}>Cancelar</Button>
    </div>}
  </details>
 </div>;
}
