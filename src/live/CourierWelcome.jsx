import React,{useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Bike} from 'lucide-react';
import {CourierEmailForm} from './CourierEmailOnboarding.jsx';
import ClientAccess from './ClientAccess.jsx';
import {CustomerGoogleButton,PasswordAccess} from './PublicAccountAccess.jsx';
import './restaurant-welcome.css';
import './courier-welcome.css';

const modes={login:'Iniciar sesión',register:'Quiero ser repartidor',activate:'Activar mi cuenta',legacy:'Acceso anterior',recover:'Recuperar acceso'};
const initialMode=()=>{
 const mode=new URLSearchParams(window.location.search).get('mode');
 return Object.hasOwn(modes,mode)?mode:null;
};
export default function CourierWelcome({api,accountEnabled,accessReady,publicAuth,googleCustomer,busy,offline,
 authenticatePassword,authenticateClient,onGoogle,error,courierEmailOnboarding,onCourierEmailLogin}){
 const [mode,setMode]=useState(initialMode),[notice,setNotice]=useState('');
 const heading=useRef(null),actions=useRef(null),previous=useRef(null);
 useEffect(()=>{
  let meta=document.querySelector('meta[name="theme-color"]'),created=false;
  if(!meta){meta=document.createElement('meta');meta.name='theme-color';document.head.append(meta);created=true}
  const previousColor=meta.getAttribute('content');
  meta.setAttribute('content','#151520');
  return()=>{if(created)meta.remove();else if(previousColor===null)meta.removeAttribute('content');else meta.setAttribute('content',previousColor)};
 },[]);

 useEffect(()=>{
  if(mode)heading.current?.focus();
  else if(previous.current)actions.current?.querySelector('[data-mode="'+previous.current+'"]')?.focus();
 },[mode]);
 const choose=next=>{if(busy)return;if(next)previous.current=next;setMode(next)};
 const assets=import.meta.env.BASE_URL;
 const disabled=busy||offline||!accessReady||!accountEnabled;
 const legacyMode=mode==='legacy'?'login':mode;
 const newMode=courierEmailOnboarding&&['login','register','activate'].includes(mode);
 const passkey=<ClientAccess key={mode} fixedMode={legacyMode} audience="courier" busy={disabled} offline={offline} authenticate={authenticateClient}/>;
 return <div className="app dv32 dv-welcome-mode dv-restaurant-welcome dv-courier-welcome">
  <main id="dv-courier-access">
   <section className="welcome-screen" aria-labelledby="courier-welcome-title">
    <div className="welcome-showcase" aria-hidden="true"><div className="welcome-showcase-content">
     <span className="welcome-kicker">DVOLADA PARA REPARTIDORES</span>
     <h2>Tu ruta, <em>de volada.</em></h2>
     <p>Recibí pedidos y gestioná tus entregas desde el mismo lugar.</p>
    </div></div>
    <div className="welcome-panel">
     <img className="dv-restaurant-welcome-logo" src={assets+'logo.png'} alt="Dvolada"/>
     <h1 id="courier-welcome-title" className="dv-restaurant-welcome-title">Dvolada Repartidores</h1>
     <p className="dv-restaurant-welcome-subtitle">Gestioná tus entregas o solicitá acceso.</p>
     {!mode&&<div className="welcome-actions" ref={actions}>
      <button type="button" className="primary wide" data-mode="login" onClick={()=>choose('login')}>{modes.login}<ArrowRight size={18} aria-hidden="true"/></button>
      <button type="button" className="secondary wide" data-mode="register" onClick={()=>choose('register')}><Bike size={18} aria-hidden="true"/>{modes.register}</button>
      {courierEmailOnboarding&&<button type="button" className="secondary wide" data-mode="activate" onClick={()=>choose('activate')}>{modes.activate}</button>}
      <button type="button" className="welcome-signup dv-courier-recover" data-mode="recover" onClick={()=>choose('recover')}>{modes.recover}</button>
     </div>}
     {mode&&<div className="dv-restaurant-welcome-form">
      <h2 tabIndex={-1} ref={heading}>{modes[mode]}</h2>
      {!courierEmailOnboarding&&mode==='register'&&<p>Creá tu cuenta para enviar la solicitud. Solo podés recibir pedidos después de la aprobación.</p>}
      {notice&&mode==='login'&&<p role="status">{notice}</p>}
      {newMode&&api?<><CourierEmailForm key={mode} mode={mode} api={api} offline={offline} onLogin={onCourierEmailLogin}
       onActivated={()=>{setNotice('Cuenta activada. Iniciá sesión con tu correo y tu nueva contraseña.');choose('login')}}/>
       {mode==='login'&&<button type="button" className="secondary wide" onClick={()=>choose('legacy')}>Ya tengo usuario o llave de acceso</button>}</>:
       accountEnabled&&api&&mode!=='activate'&&(publicAuth?<><PasswordAccess key={mode} authenticate={authenticatePassword}
       busy={disabled} offline={offline} initialMode={legacyMode} loginOnly={legacyMode==='login'}/>
       <details className="dv-courier-alt">
        <summary>{mode==='recover'?'Tengo un código de invitación o uso llave de acceso':mode==='login'?'Otras formas de ingreso':'Registrarme con llave de acceso'}</summary>
        {legacyMode==='login'&&googleCustomer&&!disabled&&<CustomerGoogleButton api={api} offline={offline} onSuccess={onGoogle}/>}
        {passkey}
       </details></>:passkey)}
      <button type="button" className="secondary wide dv-restaurant-welcome-back" onClick={()=>choose(null)} disabled={busy}><ArrowLeft size={17} aria-hidden="true"/>Volver</button>
     </div>}
     {!accessReady&&!offline&&<p className="dv-restaurant-welcome-note" role="status">Verificando tu sesión…</p>}
     {accessReady&&!accountEnabled&&<p className="dv-restaurant-welcome-note" role="status">El acceso no está disponible por el momento.</p>}
     {offline&&<p className="dv-restaurant-welcome-note" role="status">Conectate a internet para continuar.</p>}
     {error&&<p className="dv-restaurant-welcome-error" role="alert">{error}</p>}
     <div className="dv-restaurant-welcome-powered"><img src={assets+'file_00000000e77081fd8cf8ee8349e461b6.png'} alt="Powered by Nexora Systems"/></div>
    </div>
   </section>
  </main>
 </div>;
}
