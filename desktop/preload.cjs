'use strict';
const {contextBridge,ipcRenderer}=require('electron');
function sync(op,...args){const r=ipcRenderer.sendSync('nexpunto:sync',op,args);if(!r?.ok)throw Error(r?.error||'No se completó la operación');return r.value;}
function asyncCall(op,...args){return ipcRenderer.invoke('nexpunto:async',op,args).then(r=>{if(!r.ok)throw Error(r.error);return r.value;});}
contextBridge.exposeInMainWorld('NexPuntoDesktop',{
 call:asyncCall,sync,
 onEvent:fn=>ipcRenderer.on('nexpunto:event',(_e,payload)=>fn(payload))
});
contextBridge.exposeInMainWorld('DvoladaAndroid',{
 readDatabase:()=>sync('read'),writeDatabase:raw=>{try{return sync('write',raw)}catch{return false}},
 localAccount:()=>JSON.stringify(sync('account')),localUsers:()=>JSON.stringify(sync('users')),
 cloudInfo:()=>JSON.stringify(sync('cloudInfo')),getAppearance:()=>sync('appearance'),setAppearance:raw=>sync('setAppearance',raw),
 chooseCashEmployee:()=>asyncCall('showDialog','openShift'),confirmCashClose:(token,id)=>asyncCall('showDialog','closeShift',{token,id}),
 editUser:name=>asyncCall('showDialog','editUser',{name}),switchLocalUser:()=>asyncCall('switchUser'),
 cloudLoginRemember:(email,password,signup,remember)=>asyncCall('cloudLogin',email,password,signup,remember).catch(error=>asyncCall('reportError',error.message)),
 cloudUpload:()=>asyncCall('cloudUpload'),cloudDownload:()=>asyncCall('cloudDownload').catch(error=>asyncCall('reportError',error.message)),cloudApplyRestore:()=>{try{return sync('restore')}catch{return false}},cloudCancelRestore:()=>sync('cancelRestore'),cloudLogout:()=>asyncCall('cloudLogout'),
 saveFile:(name,data,mime)=>asyncCall('saveFile',name,data,mime),printDocument:html=>asyncCall('print',html),
 exportOrderPdf:(id,share)=>asyncCall('orderPdf',id,share),
 openExternal:url=>asyncCall('external',url),openPayPalApproval:url=>asyncCall('external',url),
 paypalRequest:(token,action)=>asyncCall('paypal',token,action),askDoviAI:(token,q,h)=>asyncCall('doviAI',token,q,h),
 listenDoviTurn:token=>asyncCall('listen',token),
 securitySettings:()=>asyncCall('showDialog','security'),supplierRecovery:online=>asyncCall('supplierRecovery',online),
 removeDemoSafely:()=>asyncCall('reportError','Esta instalación empieza sin datos de demostración.'),
 updateInfo:()=>JSON.stringify({installed:2913,label:'2.9.13 · Windows',native:2913,previous:''}),
 uiReady:()=>{},rapidScanBeep:()=>{},
});
