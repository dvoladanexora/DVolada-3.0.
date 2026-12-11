import config from './cloud-config.mjs';
import {readOnlyBackupClient} from './cloud-client.mjs';
const api=readOnlyBackupClient(config);
if(api){
 const form=document.getElementById('cloud-form'),label=document.getElementById('cloud-state'),out=document.getElementById('logout');
 form.hidden=false;label.textContent='Consulta de solo lectura, sin recibir el contenido del respaldo.';
 const preview=document.getElementById('preview'), summary=document.getElementById('preview-result');
 let current=0,revision=null,expireTimer;
 preview.addEventListener('click',async()=>{
  const t=current; preview.disabled=true;
  summary.hidden=false;summary.textContent='Verificando la revisión…';
  try{
   const result=await api.previewBackup(revision);
   if(t!==current)return;
   const {products,sales,customers,credits}=result.counts;
   summary.textContent='Revisión '+result.revision+' · Productos: '+products+' · Ventas: '+sales+' · Clientes: '+customers+' · Créditos: '+credits+'. No se restauró ni se guardó ningún dato.';
  }catch{
   if(t!==current)return;
   summary.textContent='No se pudo verificar la copia. Cerrá sesión y consultá el respaldo de nuevo.';
  }finally{if(t===current)preview.disabled=false;}
 });
 function clear(){
  clearTimeout(expireTimer);revision=null;preview.hidden=true;preview.disabled=false;summary.textContent='';summary.hidden=true;
  api.signOut();current++;form.reset();form.hidden=false;form.querySelector('button').disabled=false;out.hidden=true;label.textContent='Sesión cerrada.';
 }
 out.addEventListener('click',clear);
 addEventListener('pagehide',clear);
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const t=++current, e=form.elements.email, p=form.elements.password;
  const button=form.querySelector('button');
  button.disabled=true;
  try{
   const req=api.signIn(e.value,p.value);
   p.value='';
   const status=await req;
   if(t!==current)return;
   form.reset(); form.hidden=true;out.hidden=false;
   expireTimer=setTimeout(clear,60_000);
   revision=status?.revision??null;preview.hidden=!revision||config.snapshotPreview!==true;
   label.textContent=status?'Respaldo '+status.revision+' · '+new Intl.DateTimeFormat('es-HN',{dateStyle:'short',timeStyle:'short',timeZone:'America/Tegucigalpa'}).format(new Date(status.updatedAt)):'Esta cuenta no tiene respaldo.';
  }catch{
   if(t!==current)return;
   api.signOut();
   label.textContent='No se pudo comprobar la cuenta o su respaldo. No se cambió ningún dato.';
  }finally{if(t===current)button.disabled=false;}
 });
}
