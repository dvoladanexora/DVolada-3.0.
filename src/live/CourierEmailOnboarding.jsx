import React,{useEffect,useRef,useState} from 'react';

const transport={moto:'Moto',bicicleta:'Bicicleta',auto:'Carro',otro:'Otro'};
const reportError=(error,mode)=>{
 if(error.status===0)return 'No hay conexión. Revisá tu internet y volvé a intentar.';
 if(error.status===429)return 'Esperá unos minutos antes de volver a intentar.';
 if(error.code==='PHONE_REQUIRED')return 'Ingresá los 8 dígitos de tu WhatsApp.';
 if(error.code==='INVALID_EMAIL')return 'Revisá que el correo electrónico esté bien escrito.';
 if(mode==='activate'&&[400,401,403].includes(error.status))return 'No se pudo activar la cuenta. Revisá el correo, el código y si sigue vigente.';
 if(mode==='login'&&[400,401,403].includes(error.status))return 'No se pudo iniciar sesión. Revisá el correo y la contraseña.';
 return 'No se pudo confirmar. Intentá de nuevo.';
};

export function CourierEmailForm({mode,api,offline,onLogin,onActivated}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState(false);
 const inFlight=useRef(false);
 async function submit(event){
  event.preventDefault();if(offline||inFlight.current)return;
  const form=new FormData(event.currentTarget),email=String(form.get('email')).trim().toLowerCase();
  let payload={email};
  setError('');
  if(mode==='register'){
   const raw=String(form.get('phone')).trim().replace(/[\s-]/g,'').replace(/^\+504/,'');
   if(!/^\d{8}$/.test(raw)){setError('Ingresá los 8 dígitos de tu WhatsApp.');return}
   payload={email,displayName:String(form.get('displayName')).trim(),phone:'+504'+raw,transport:form.get('transport'),zone:String(form.get('zone')).trim()};
  }else{
   const password=String(form.get('password'));
   payload={email,password};
   if(mode==='activate'){
    if(password!==String(form.get('confirmation'))){setError('Las contraseñas no coinciden.');return}
    payload.code=String(form.get('code')).trim();
   }
  }
  inFlight.current=true;setBusy(true);
  try{
   if(mode==='register'){await api.submitCourierEmailApplication(payload);setSuccess(true)}
   else if(mode==='activate'){await api.courierEmailPassword(mode,payload);onActivated()}
   else{await api.courierEmailPassword(mode,payload);await onLogin()}
  }catch(error){setError(reportError(error,mode))}
  finally{inFlight.current=false;setBusy(false)}
 }
 if(success)return <div className="dvl-stack" role="status"><h3>Solicitud recibida</h3><p>El equipo de Dvolada revisará tu solicitud. Si se aprueba, te enviaremos un código al WhatsApp que dejaste. Luego tocá «Activar mi cuenta» y usá el mismo correo.</p></div>;
 return <form className="dvl-login" onSubmit={submit}>
  <fieldset disabled={busy||offline} className="dvl-stack" style={{border:0,padding:0,margin:0,minWidth:0}}>
   {mode==='register'&&<label>Nombre completo<input name="displayName" autoComplete="name" required minLength={2} maxLength={80}/></label>}
   <label>Correo electrónico<input name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={254}/></label>
   {mode==='register'?<>
    <label>WhatsApp de Honduras<input name="phone" type="tel" autoComplete="tel-national" inputMode="tel" required maxLength={20} placeholder="8 dígitos, con o sin +504"/></label>
    <label>Medio de transporte<select name="transport" defaultValue="" required><option value="" disabled>Elegí una opción</option>{Object.entries(transport).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    <label>Zona de reparto<input name="zone" required minLength={2} maxLength={120}/></label>
    <p>Después de revisar tu solicitud, te contactaremos por WhatsApp si es aprobada.</p>
   </>:<>
    {mode==='activate'&&<label>Código de activación<input name="code" autoComplete="one-time-code" type="password" spellCheck={false} autoCapitalize="none" required minLength={43} maxLength={43}/></label>}
    <label>{mode==='activate'?'Nueva contraseña (mínimo 12 caracteres)':'Contraseña'}<input name="password" type="password" autoComplete={mode==='login'?'current-password':'new-password'} required minLength={12} maxLength={128}/></label>
    {mode==='activate'&&<label>Confirmá la contraseña<input name="confirmation" type="password" autoComplete="new-password" required maxLength={128}/></label>}
   </>}
   <button type="submit" className="primary wide">{busy?'Procesando…':mode==='register'?'Enviar solicitud':mode==='activate'?'Activar cuenta':'Iniciar sesión'}</button>
  </fieldset>
  {error&&<p role="alert">{error}</p>}
 </form>;
}

function whatsappNumber(value){return /^\+504\d{8}$/.test(value)?value.slice(1):null}

export function CourierEmailApplicationQueue({api,offline}){
 const [status,setStatus]=useState('pending'),[result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[tick,refresh]=useState(0);
 const [invite,setInvite]=useState(null),[copied,setCopied]=useState(false);
 const loadingMore=useRef(false),attempt=useRef(false),revision=useRef(0);
 useEffect(()=>{
  if(!api||offline)return;
  const key=++revision.current;setResult(null);setError('');
  api.courierEmailApplications({status}).then(x=>{if(revision.current===key)setResult(x)})
   .catch(()=>{if(revision.current===key)setError('No se pudieron cargar las solicitudes.')});
  return()=>{revision.current++};
 },[api,offline,status,tick]);
 async function patch(row,action){
  if(offline||attempt.current||invite)return;
  attempt.current=true;setBusy(true);setError('');setCopied(false);
  try{const res=await api.updateCourierEmailApplication(row.id,{action,revision:row.revision});if(res.code)setInvite(res);refresh(x=>x+1)}
  catch(e){setError(e.status===409?'Otro operador cambió la solicitud. Actualizá la lista.':'No se pudo confirmar el cambio.')}
  finally{attempt.current=false;setBusy(false)}
 }
 async function more(){
  if(offline||loadingMore.current||!result?.next)return;
  loadingMore.current=true;const key=revision.current;
  try{const page=await api.courierEmailApplications({status,before:result.next});if(key===revision.current)setResult(old=>({applications:[...old.applications,...page.applications],next:page.next}))}
  catch{if(key===revision.current)setError('No se pudieron cargar más solicitudes.')}
  finally{loadingMore.current=false}
 }
 const number=invite&&whatsappNumber(invite.phone_e164);
 const message=invite&&'Dvolada aprobó tu solicitud de repartidor. Abrí https://dvolada-qa.dvoladanexora.workers.dev/repartidores/?mode=activate y activá tu cuenta con el correo que registraste y este código de un solo uso: '+invite.code+' . Vence en 24 horas. No lo compartás.';
 return <section className="dvl-panel dvl-stack">
  <h2>Solicitudes nuevas de repartidores</h2>
  {invite&&<div role="region" aria-label="Código privado de activación" className="dvl-panel dvl-stack">
   <h3>Código listo para enviar</h3>
   <p>Confirmá que el WhatsApp corresponde al solicitante: {invite.phone_e164}.</p>
   <label>Mensaje de activación<textarea readOnly value={message} rows={5} onFocus={event=>event.target.select()}/></label>
   <div className="dvl-inline"><button type="button" className="dvl-action secondary" onClick={async()=>{try{await navigator.clipboard.writeText(message);setCopied(true)}catch{setCopied(false)}}}>{copied?'Mensaje copiado':'Copiar mensaje'}</button>
   {number&&<a className="dvl-action" href={'https://wa.me/'+number} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>}
   <button type="button" className="dvl-action secondary" onClick={()=>{setInvite(null);setCopied(false)}}>Cerrar código</button></div>
   <p>Pegá y enviá el mensaje en WhatsApp. El código no se envía automáticamente.</p>
  </div>}
  <div className="dvl-inline"><label>Estado de solicitudes<select value={status} onChange={e=>setStatus(e.target.value)}><option value="pending">Pendientes</option><option value="approved">Por activar</option><option value="active">Activadas</option><option value="rejected">Rechazadas</option></select></label>
   <button type="button" className="dvl-action secondary" disabled={offline||busy} onClick={()=>refresh(x=>x+1)}>Actualizar solicitudes</button></div>
  {error&&<p role="alert">{error}</p>}
  {offline?<p>Estás sin conexión.</p>:!result&&!error?<p role="status">Cargando solicitudes…</p>:result?.applications.length===0?<p>No hay solicitudes en este estado.</p>:null}
  {result?.applications.map(row=><article key={row.id} className="dvl-panel dvl-stack"><strong>{row.display_name}</strong><span>{row.email} · {row.phone_e164}</span>
   <small>{transport[row.transport]} · {row.zone}</small>
   {row.status==='pending'&&<button type="button" className="dvl-action" onClick={()=>patch(row,'approve')} disabled={offline||busy||Boolean(invite)}>Aprobar y generar código</button>}
   {row.status==='approved'&&<button type="button" className="dvl-action secondary" onClick={()=>patch(row,'reissue')} disabled={offline||busy||Boolean(invite)}>Generar código nuevo (invalida el anterior)</button>}
   {['pending','approved'].includes(row.status)&&<button type="button" className="dvl-action secondary" onClick={()=>{if(window.confirm('¿Rechazar esta solicitud y cancelar su código si existe?'))patch(row,'reject')}} disabled={offline||busy||Boolean(invite)}>Rechazar solicitud</button>}
  </article>)}
  {result?.next&&<button className="dvl-action secondary" type="button" onClick={more} disabled={offline}>Ver más solicitudes</button>}
 </section>;
}
