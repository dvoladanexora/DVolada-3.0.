import RestaurantOffer from './RestaurantOffer.jsx';
import React,{useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,KeyRound,Store} from 'lucide-react';
import {RestaurantApplicationForm} from './RestaurantApplications.jsx';
import './restaurant-welcome.css';

const initialPanel=()=>{
 const mode=new URLSearchParams(window.location.search).get('mode');
 return ['activate','recover'].includes(mode)?'activate':mode==='affiliate'?'affiliate':mode==='login'?'login':null;
};
const labels={login:'Iniciar sesión',affiliate:'Quiero afiliarme',activate:'Activar mi cuenta'};
const authFailure=(error,mode)=>{
 if(error.status===0)return 'No hay conexión. Revisá tu internet y volvé a intentar.';
 if(error.status===429)return 'Esperá unos minutos antes de volver a intentar.';
 if(error.status===401||error.status===403||error.status===409||error.status===400)
  return mode==='activate'?'No se pudo activar la cuenta. Verificá el correo y el código.':'Revisá tu correo y contraseña.';
 return mode==='activate'?'No se pudo confirmar la activación.':'No se pudo iniciar sesión por el momento.';
};

export default function RestaurantWelcome({api,offline,checking,authenticate,notice}){
 const [panel,setPanel]=useState(initialPanel),[email,setEmail]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
 const pending=useRef(false),heading=useRef(null),actions=useRef(null),lastAction=useRef(null);
 const restoreFocus=useRef(false);
 useEffect(()=>{
  if(panel)heading.current?.focus();
  else if(restoreFocus.current){actions.current?.querySelector('[data-mode="'+lastAction.current+'"]')?.focus();restoreFocus.current=false;}
 },[panel]);
 function show(value){
  if(pending.current)return;
  if(!value)restoreFocus.current=true;
  else lastAction.current=value;
  setError('');setSuccess('');setPanel(value);
 }
 async function submit(event){
  event.preventDefault();
  if(offline||checking||!api||pending.current)return;
  const values=new FormData(event.currentTarget);
  const code=String(values.get('code')||'').trim();
  const password=String(values.get('password')||'');
  if(panel==='activate'&&password!==values.get('confirmation')){
   setError('Las contraseñas no coinciden.');return;
  }
  pending.current=true;setBusy(true);setError('');setSuccess('');
  try{
   const result=await authenticate(panel,{email:email.trim().toLowerCase(),password,...(panel==='activate'?{code}:{})});
   if(result==='activated'){
    setPanel('login');setSuccess('Cuenta activada. Iniciá sesión con tu nueva contraseña.');
   }
  }catch(error){setError(authFailure(error,panel))}
  finally{pending.current=false;setBusy(false)}
 }
 const assets=import.meta.env.BASE_URL;
 return <div className="app dv32 dv-welcome-mode dv-restaurant-welcome">
  <main id="dv-restaurant-access">
   <section className="welcome-screen" aria-labelledby="rest-welcome-title">
    <div className="welcome-showcase" aria-hidden="true">
     <div className="welcome-showcase-content">
      <span className="welcome-kicker">DVOLADA PARA NEGOCIOS</span>
      <h2>Tu restaurante, <em>en línea.</em></h2>
      <p>Recibí pedidos, actualizá tu menú y organizá tu operación desde el mismo lugar.</p>
     </div>
    </div>
    <div className="welcome-panel">
     <img className="dv-restaurant-welcome-logo" src={assets+'logo.png'} alt="Dvolada"/>
     <h1 id="rest-welcome-title" className="dv-restaurant-welcome-title">Dvolada Restaurantes</h1>
     <p className="dv-restaurant-welcome-subtitle">El espacio para tu negocio.</p>
     {!panel&&<div className="welcome-actions" ref={actions}>
      <button type="button" className="primary wide" data-mode="login" onClick={()=>show('login')}>{labels.login}<ArrowRight size={18} aria-hidden="true"/></button>
      <button type="button" className="secondary wide" data-mode="affiliate" onClick={()=>show('affiliate')}><Store size={18} aria-hidden="true"/>{labels.affiliate}</button>
      <button type="button" className="secondary wide" data-mode="activate" onClick={()=>show('activate')}><KeyRound size={18} aria-hidden="true"/>{labels.activate}</button>
     </div>}
     {panel&&<div className="dv-restaurant-welcome-form">
      <h2 tabIndex={-1} ref={heading}>{labels[panel]}</h2>
      {panel==='affiliate'?(api?<><RestaurantOffer/><RestaurantApplicationForm api={api} offline={offline}/></>:<p role="alert">El formulario no está disponible por el momento.</p>):
       <form key={panel} className="dvl-login" onSubmit={submit}>
        {panel==='activate'&&<p>Usá el correo y el código que te enviaron para activar tu restaurante.</p>}
        <label>Correo electrónico<input name="email" type="email" autoComplete="email" autoCapitalize="none" required maxLength={254} value={email} onChange={event=>setEmail(event.target.value)}/></label>
        {panel==='activate'&&<label>Código de activación<input name="code" type="password" autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} required minLength={43} maxLength={43} pattern="[A-Za-z0-9_-]{43}"/></label>}
        <label>{panel==='activate'?'Nueva contraseña (mínimo 12 caracteres)':'Contraseña'}<input name="password" type="password" autoComplete={panel==='activate'?'new-password':'current-password'} required minLength={12} maxLength={128}/></label>
        {panel==='activate'&&<label>Confirmá la contraseña<input name="confirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={128}/></label>}
        <button type="submit" className="primary wide" disabled={busy||offline||checking||!api}>{busy?'Comprobando…':labels[panel]}</button>
       </form>}
      {success&&<p className="dv-restaurant-welcome-success" role="status">{success}</p>}
      {error&&<p className="dv-restaurant-welcome-error" role="alert">{error}</p>}
      <button type="button" className="secondary wide dv-restaurant-welcome-back" onClick={()=>show(null)} disabled={busy}><ArrowLeft size={17} aria-hidden="true"/>Volver</button>
     </div>}
     {checking&&<p className="dv-restaurant-welcome-note" role="status">Verificando tu sesión…</p>}
     {offline&&<p className="dv-restaurant-welcome-note" role="status">Conectate a internet para continuar.</p>}
     {notice&&<p className="dv-restaurant-welcome-note" role="status">{notice}</p>}
     <div className="dv-restaurant-welcome-powered"><img src={assets+'file_00000000e77081fd8cf8ee8349e461b6.png'} alt="Powered by Nexora Systems"/></div>
    </div>
   </section>
  </main>
 </div>;
}
