'use strict';
const desktopApi=NexPuntoDesktop;
function desktopDialog(title,fields,save,submit='Confirmar',cancel=()=>{}){
 document.getElementById('desktopOverlay')?.remove();
 const root=document.createElement('div');root.id='desktopOverlay';root.className='desktop-overlay';root.innerHTML='<section class="desktop-dialog" role="dialog" aria-modal="true"><h2>'+esc(title)+'</h2><form>'+fields+'<p class="desktop-error" role="alert"></p><div class="desktop-buttons"><button type="button" class="secondary">Cancelar</button><button type="submit">'+esc(submit)+'</button></div></form></section>';document.body.append(root);
 const close=()=>{root.remove();cancel();};root.querySelector('.secondary').onclick=close;
 root.querySelector('form').onsubmit=async e=>{e.preventDefault();const button=root.querySelector('button[type=submit]');button.disabled=true;root.querySelector('.desktop-error').textContent='';try{await save(Object.fromEntries(new FormData(e.target)),root);root.remove();}catch(error){root.querySelector('.desktop-error').textContent=error.message;button.disabled=false;}};
 root.querySelector('input,select')?.focus();return root;
}
function desktopField(label,name,type='text',value='',attrs=''){return '<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';}
function desktopShowDialog(type,data){
 if(type==='openShift'){
  let users=desktopApi.sync('users');if(!users.length)users=[localAccount];
  desktopDialog('Abrir caja', '<label>Responsable<select name="name" required>'+users.filter(u=>u.enabled!==false&&(u.role==='admin'||u.permissions?.includes('caja'))).map(u=>'<option>'+esc(u.name)+'</option>').join('')+'</select></label>'+desktopField('Contraseña del responsable','password','password','','required autocomplete="current-password"')+desktopField('Efectivo inicial (L)','amount','number','','required min="0" max="1000000000" step="0.01"'),async f=>{await desktopApi.call('openShift',f.name,f.password,f.amount);},'Abrir caja',()=>cashDialogFinished());
 }else if(type==='closeShift'){
  desktopDialog('Confirmar cierre de caja',desktopField('Contraseña de '+localAccount.name,'password','password','','required autocomplete="current-password"'),async f=>{await desktopApi.call('authorizeClose',data.id,f.password);receiveCashAuth(data.token,true,'');},'Confirmar cierre',()=>receiveCashAuth(data.token,false,'Cierre cancelado.'));
 }else if(type==='editUser'){
  const old=desktopApi.sync('users').find(u=>u.name===data.name)||{name:'',role:'seller',enabled:true,permissions:['ventas','caja']};
  const roles={admin:'Administrador',seller:'Vendedor',stock:'Inventario',custom:'Personalizado'};
  const fields=desktopField('Usuario','name','text',old.name,'required minlength="2" maxlength="60" '+(old.name?'readonly':''))+desktopField(old.name?'Nueva contraseña (vacía para conservar)':'Contraseña','password','password','','minlength="6" maxlength="200" '+(old.name?'':'required'))+'<label>Rol<select name="role">'+Object.entries(roles).map(([v,n])=>'<option value="'+v+'" '+(old.role===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label><label><input name="enabled" type="checkbox" '+(old.enabled?'checked':'')+'> Usuario activo</label><p>Permisos para el rol personalizado:</p><div class="permissions">'+navs.filter(n=>!['inicio','config','usuarios','dovi'].includes(n[0])).map(([id,label])=>'<label><input type="checkbox" name="permission_'+id+'" '+(old.permissions.includes(id)?'checked':'')+'> '+esc(label)+'</label>').join('')+'</div>';
  desktopDialog(old.name?'Editar usuario':'Agregar usuario',fields,async f=>{await desktopApi.call('saveUser',{...f,enabled:f.enabled==='on',permissions:Object.keys(f).filter(k=>k.startsWith('permission_')).map(k=>k.slice(11))});render();},'Guardar usuario');
 }else if(type==='security'){
  desktopDialog('Cambiar mi contraseña',desktopField('Contraseña actual','old','password','','required')+desktopField('Nueva contraseña','password','password','','required minlength="6"')+desktopField('Repetir nueva contraseña','repeat','password','','required minlength="6"'),async f=>{if(f.password!==f.repeat)throw Error('Las contraseñas no coinciden.');await desktopApi.call('changePassword',f.old,f.password);toast('Contraseña actualizada.');},'Cambiar contraseña');
 }
}
desktopApi.onEvent(event=>{const a=event.args;switch(event.kind){
 case 'dialog':desktopShowDialog(a[0],a[1]);break;
 case 'cloud':cloudEvent(a[0]);break;
 case 'paypal':receivePayPal(...a);break;
 case 'doviAI':receiveDoviAI(...a);break;
 case 'speech':receiveDoviNativeSpeech(...a);break;
 case 'usersChanged':readLocalAccount();render();break;
 case 'orderPdf':{const o=db.orders.find(o=>o.id===a[0]);if(o)desktopApi.call('savePdf','<!doctype html><html><head><meta charset="utf-8"><style>body{font:14px Arial;padding:28px;color:#222}table{width:100%;border-collapse:collapse}td,th{padding:9px;border-bottom:1px solid #ddd;text-align:left}img{max-width:180px;max-height:80px}h2{color:#6325b9}@page{size:letter;margin:15mm}</style></head><body>'+orderPdfPreview(o)+'</body></html>').catch(e=>toast(e.message));break;}
 case 'supplierRecovery':{const found=new Map(db.suppliers.map(s=>[s.id,s]));let count=0;for(const source of a[0])for(const s of source.suppliers||[])if(!found.has(s.id)){found.set(s.id,s);count++;}if(!count){toast('No hay proveedores adicionales en los respaldos consultados.');return;}if(confirm('Se encontraron '+count+' proveedores. ¿Recuperarlos sin reemplazar los actuales?')&&commit('Recuperar proveedores',()=>db.suppliers=[...found.values()]))done('Proveedores recuperados.');break;}
}});
// Scanner keyboards are captured only outside text fields; manual entry keeps its original behavior.
let desktopScanBuffer='',desktopScanAt=0;
document.addEventListener('keydown',event=>{
 if(event.ctrlKey||event.altKey||event.metaKey||/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)||event.target.isContentEditable||$('modalroot').innerHTML||document.getElementById('desktopOverlay'))return;
 if(page!=='ventas'||!cashOwn(cashCurrent()))return;
 const now=performance.now();if(now-desktopScanAt>100)desktopScanBuffer='';desktopScanAt=now;
 if(event.key==='Enter'&&desktopScanBuffer.length>=3){event.preventDefault();const code=desktopScanBuffer;desktopScanBuffer='';const product=db.products.find(p=>p.code===code);if(product)addCart(product.id);else toast('Código no registrado: '+code);}
 else if(event.key.length===1&&desktopScanBuffer.length<80)desktopScanBuffer+=event.key;
});
// Native Android update packages cannot be applied to Windows.
updatesPage=function(){return heading('Actualizaciones','NexPunto para Windows')+'<div class="panel"><h2>Versión 2.9.13 · Windows x64</h2><p>Esta instalación incluye los módulos de la APK 2.9.13. Las actualizaciones de Windows se instalan ejecutando el nuevo instalador de NexPunto. Los registros locales se conservan.</p><p>No desinstales ni borres los datos para actualizar.</p></div>';};
checkSystemUpdate=function(){toast('Solicita el instalador más reciente de Windows a Nexora Systems.');};
// Speech synthesis is supplied by Windows; recognition availability depends on the installed service.
document.title='NexPunto · Windows';
