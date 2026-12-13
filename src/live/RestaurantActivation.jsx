import React,{useRef,useState} from 'react';

const activationUrl='/restaurantes/?mode=activate';

export function activationError(error){
 if(error?.status===401||error?.status===403)return 'Tu sesión no tiene permiso para generar códigos. Volvé a iniciar sesión en Control.';
 if(error?.status===404)return 'No se encontró el negocio o la solicitud. Actualizá la lista.';
 const messages={RESTAURANT_EMAIL_IN_USE:'Ese correo ya está vinculado a otra cuenta o negocio.',RESTAURANT_ALREADY_ACTIVATED:'Esta cuenta ya está activa; no necesita otro código.',RESTAURANT_APPLICATION_CHANGED:'La solicitud ya fue resuelta. Actualizá la lista.',RESTAURANT_ONLINE_REQUIRED:'Solo Cloud y Plus pueden activar Dvolada Restaurantes.',RESTAURANT_OWNER_AMBIGUOUS:'Hay varios propietarios. Verificá el negocio y el correo antes de generar el código.',INVALID_EMAIL:'Escribí un correo electrónico válido.'};
 if(error?.code&&Object.hasOwn(messages,error.code))return messages[error.code];
 if(error?.status===409)return 'El correo ya está asociado a una cuenta o la solicitud ya cambió. Revisá los datos antes de volver a intentar.';
 if(error?.status===429)return 'Demasiados intentos. Esperá unos minutos.';
 if(error?.status===400)return 'Revisá el correo y que el plan del negocio permita Dvolada Online.';
 return 'El servidor no confirmó el código. Revisá el estado del negocio antes de volver a intentar.';
}

export function RestaurantActivationCode({issued,onClose}){
 const [copy,setCopy]=useState('');
 const input=useRef(null);
 const expiry=new Date(Number(issued.expiresAt)*1000);
 const expiryLabel=Number.isFinite(expiry.getTime())?expiry.toLocaleString('es-HN',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Tegucigalpa'}):null;
 async function copyCode(){
  try{await navigator.clipboard.writeText(issued.code);setCopy('Código copiado.')}
  catch{input.current?.focus();input.current?.select();setCopy('Seleccioná el código y copialo manualmente.')}
 }
 return <section className="dvl-panel dvl-code-panel dvl-stack" aria-label="Código de activación generado">
  <h3>Código de activación</h3>
  <p>Compartí el código en privado con <strong>{issued.email}</strong>. Solo sirve una vez{expiryLabel?' y vence el '+expiryLabel+' (Honduras)':''}.</p>
  <p>El propietario abre «Activar mi cuenta», escribe su correo y este código, y elige su contraseña.</p>
  <label>Código de un solo uso<input ref={input} readOnly value={issued.code} autoComplete="off" spellCheck={false} onFocus={event=>event.target.select()}/></label>
  <div className="dvl-inline"><button type="button" className="dvl-action secondary" onClick={copyCode}>Copiar código</button>
   <a className="dvl-action secondary" href={activationUrl} target="_blank" rel="noopener noreferrer">Abrir enlace de activación</a>
  </div>
  {copy&&<p role="status">{copy}</p>}
  <button type="button" className="dvl-action" onClick={onClose}>Cerrar y ocultar código</button>
 </section>;
}

export function RestaurantActivationForm({restaurantId,api,disabled=false}){
 const [issued,setIssued]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const submitting=useRef(false),last=useRef(null);
 async function submit(event){
  event.preventDefault();
  if(submitting.current||disabled||!restaurantId)return;
  const values=new FormData(event.currentTarget);
  const body={restaurantId,email:values.get('email').trim().toLowerCase(),displayName:values.get('displayName').trim()};
  const identity=JSON.stringify(body);
  if(last.current?.identity!==identity)last.current={identity,key:crypto.randomUUID()};
  submitting.current=true;setBusy(true);setMessage('');
  try{
   const result=await api.adminRestaurantActivation(body,last.current.key);
   if(!result?.code||result.email!==body.email||result.restaurantId!==restaurantId)throw Error('Unexpected response');
   setIssued(result);
  }catch(error){setMessage(activationError(error))}
  finally{submitting.current=false;setBusy(false)}
 }
 if(issued)return <RestaurantActivationCode issued={issued} onClose={()=>{last.current=null;setIssued(null)}}/>;
 return <form className="dvl-grid dvl-editor" onSubmit={submit}>
  <label>Nombre del propietario<input name="displayName" autoComplete="off" minLength={2} maxLength={80} required/></label>
  <label>Correo del propietario<input name="email" type="email" autoComplete="off" maxLength={180} required/></label>
  <button type="submit" className="dvl-action" disabled={disabled||busy}>{busy?'Generando…':'Generar código de activación'}</button>
  {message&&<p role="alert">{message}</p>}
 </form>;
}
