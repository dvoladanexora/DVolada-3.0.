import React,{useEffect,useState} from 'react';

export default function InstallWorkspace(){
 const [prompt,setPrompt]=useState(null),[installed,setInstalled]=useState(()=>
  window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true);
 const [help,setHelp]=useState(false);
 useEffect(()=>{
  const ready=event=>{event.preventDefault();setPrompt(event);};
  const finish=()=>{setInstalled(true);setPrompt(null);setHelp(false);};
  window.addEventListener('beforeinstallprompt',ready);
  window.addEventListener('appinstalled',finish);
  return ()=>{
   window.removeEventListener('beforeinstallprompt',ready);
   window.removeEventListener('appinstalled',finish);
  };
 },[]);
 if(installed)return null;
 return <div>
  <button type="button" className="dvl-action secondary" onClick={async()=>{
   if(!prompt){setHelp(v=>!v);return;}
   try{await prompt.prompt();}catch{setHelp(true);}finally{setPrompt(null);}
  }} aria-expanded={help}>Instalar app</button>
  {help&&<p role="status" className="dvl-muted">En el menú de tu navegador, buscá «Instalar app» o «Agregar a pantalla de inicio».</p>}
 </div>;
}
