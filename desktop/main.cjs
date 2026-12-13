'use strict';
const {app,BrowserWindow,ipcMain,dialog,shell,session,safeStorage}=require('electron');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {Store,atomic,read,valid,hash,modules}=require('./core.cjs'),{Cloud,ORIGIN}=require('./cloud.cjs');
app.setName('NexPunto');
if(process.env.NEXPUNTO_TEST_DATA&&process.env.NODE_ENV==='test')app.setPath('userData',process.env.NEXPUNTO_TEST_DATA);
let win,store,cloud,remember=false,speechProcess=null;
const ui=path.join(__dirname,'ui'),url=name=>pathToFileURL(path.join(ui,name)).href;
function emit(kind,...args){if(win&&!win.isDestroyed())win.webContents.send('nexpunto:event',{kind,args});}
function trusted(e){const f=e.senderFrame;if(e.sender!==win.webContents||f!==win.webContents.mainFrame||![url('index.html'),url('login.html')].includes(f.url.split('?')[0]))throw Error('Origen no autorizado.');}
function signedIn(){if(!store.user)throw Error('Inicia sesión.');}
function appPage(){win.loadFile(path.join(ui,'index.html'));}
function sessionFile(){return path.join(store.root,'session.enc');}
async function persistSession(s){if(remember&&safeStorage.isEncryptionAvailable()){const enc=safeStorage.encryptString(JSON.stringify(s));atomic(sessionFile(),JSON.stringify(enc.toString('base64')));}else if(fs.existsSync(sessionFile()))fs.unlinkSync(sessionFile());}
async function resume(){if(!fs.existsSync(sessionFile())||!safeStorage.isEncryptionAvailable())return;try{let s=JSON.parse(safeStorage.decryptString(Buffer.from(JSON.parse(fs.readFileSync(sessionFile(),'utf8')),'base64')));if(!s.user?.id||!s.refresh_token)throw Error();store.selectScope(s.user.id);store.db();cloud.session=s;remember=true;}catch{store.selectScope('device');cloud.session=null;}}
function result(fn){try{return {ok:true,value:fn()}}catch(e){return {ok:false,error:e.message}}}
ipcMain.on('nexpunto:sync',(e,op,args)=>{e.returnValue=result(()=>{trusted(e);signedIn();switch(op){
 case 'read':return JSON.stringify(store.db());
 case 'write':return store.write(args[0]);
 case 'account':return store.account();
 case 'users':return store.user.role==='admin'?store.listUsers():[];
 case 'cloudInfo':return cloud.info();
 case 'appearance':return JSON.stringify(read(path.join(store.dir,'appearance.json'),null));
 case 'setAppearance':{store.requireAdmin();let d=JSON.parse(args[0]);if(!/^#[a-f0-9]{6}$/i.test(d.color)||typeof d.dark!=='boolean')throw Error('Color inválido');atomic(path.join(store.dir,'appearance.json'),d);return true;}
 case 'restore':return cloud.apply();
 case 'cancelRestore':cloud.staged=null;return true;
 default:throw Error('Operación no válida.');
}});});
ipcMain.handle('nexpunto:async',async(e,op,args)=>{try{trusted(e);if(!Array.isArray(args)||args.length>8)throw Error('Solicitud inválida.');
 if(op==='loginInfo')return {ok:true,value:{setup:!Object.keys(store.users()).length}};
 if(op==='login'||op==='setup'){if(store.user)throw Error('La sesión ya está abierta.');store[op](...args);await resume();appPage();return {ok:true,value:true};}
 signedIn();let value;
 switch(op){
 case 'showDialog':{const [name,payload]=args;if(!['openShift','closeShift','editUser','security'].includes(name))throw Error('Diálogo inválido');if(['editUser','security'].includes(name))store.requireAdmin();emit('dialog',name,payload||{});break;}
 case 'saveUser':store.saveUser(args[0]);emit('usersChanged');break;
 case 'changePassword':{const [oldPassword,newPassword]=args;store.verify(store.user.name,oldPassword);const current=store.users()[store.user.name];store.saveUser({name:store.user.name,role:current.role,enabled:true,permissions:current.permissions,password:newPassword});break;}
 case 'openShift':store.openShift(...args);appPage();break;
 case 'authorizeClose':value=store.authorizeClose(...args);break;
 case 'switchUser':store.canSwitch();store.user=null;win.loadFile(path.join(ui,'login.html'));break;
 case 'cloudLogin':store.requireAdmin();await cloud.login(args[0],args[1],!!args[2]);remember=!!args[3];await persistSession(cloud.session);appPage();break;
 case 'cloudUpload':await cloud.upload();break;
 case 'cloudDownload':await cloud.download();break;
 case 'cloudLogout':cloud.logout();remember=false;await persistSession(null);appPage();break;
 case 'reportError':emit('cloud',{kind:'error',message:String(args[0]).slice(0,500)});break;
 case 'saveFile':{store.requireAdmin();let [name,data]=args;if(typeof data!=='string'||Buffer.byteLength(data)>25000000)throw Error('Archivo demasiado grande.');const r=await dialog.showSaveDialog(win,{title:'Guardar archivo',defaultPath:path.basename(String(name)),properties:['showOverwriteConfirmation']});if(!r.canceled)atomic(r.filePath,data);break;}
 case 'print':await printHTML(args[0],false);break;
 case 'orderPdf':{if(!store.allowed('pedidos'))throw Error('Sin permiso.');const order=store.db().orders.find(x=>x.id===args[0]);if(!order)throw Error('Pedido no encontrado.');emit('orderPdf',order.id);break;}
 case 'savePdf':await printHTML(args[0],true);break;
 case 'external':{let u=new URL(args[0]);if(u.protocol!=='https:'||u.username||u.password||u.port||!['wa.me','www.paypal.com','www.sandbox.paypal.com'].includes(u.hostname))throw Error('Enlace no permitido.');if(u.hostname!=='wa.me')store.requireAdmin();await shell.openExternal(u.href);break;}
 case 'paypal':{store.requireAdmin();const [token,action]=args;if(!['status','start','cancel'].includes(action))throw Error('Acción inválida.');try{emit('paypal',token,JSON.stringify(await cloud.request('/functions/v1/pulpe-paypal',{action})));}catch(error){emit('paypal',token,JSON.stringify({status:'ERROR',message:error.message}));}break;}
 case 'doviAI':{store.requireAdmin();const [token,question,history]=args;if(typeof question!=='string'||question.length>1800||history.length>9000)throw Error('Consulta demasiado larga.');try{const r=await cloud.request('/functions/v1/dovi-general',{question,history:JSON.parse(history)});emit('doviAI',token,question,r.answer||'',r.error||'');}catch(error){emit('doviAI',token,question,'',error.message);}break;}
 case 'listen':{store.requireAdmin();const token=String(args[0]).slice(0,100);if(process.platform!=='win32'){emit('speech',token,'','El dictado de esta edición requiere Windows.');break;}if(speechProcess)break;const owner=store.user.name;const script="$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.UTF8Encoding]::new(); Add-Type -AssemblyName System.Speech; $info=[System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() | Where-Object {$_.Culture.Name -like 'es-*'} | Select-Object -First 1; if(-not $info){throw 'Instala reconocimiento de voz en español en Configuración de Windows.'}; $r=[System.Speech.Recognition.SpeechRecognitionEngine]::new($info); try{$r.LoadGrammar([System.Speech.Recognition.DictationGrammar]::new());$r.SetInputToDefaultAudioDevice();$result=$r.Recognize([TimeSpan]::FromSeconds(10));if($result){[Console]::Write($result.Text)}}finally{$r.Dispose()}";const {execFile}=require('node:child_process');speechProcess=execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:20000,maxBuffer:64000,encoding:'utf8'},(error,stdout)=>{speechProcess=null;if(store.user?.name===owner)emit('speech',token,stdout.trim(),error?'No se pudo reconocer la voz. Revisa el micrófono y el paquete de voz en español de Windows.':'');});break;}
 case 'supplierRecovery':{store.requireAdmin();const sources=[];for(let i=0;i<3;i++){const d=read(path.join(store.dir,'recovery-'+i+'.json'),null);if(d)sources.push({suppliers:d.suppliers,source:'Copia local '+(i+1)});}if(args[0]&&cloud.session){const rows=await cloud.request(cloud.own('revision,payload'));if(rows[0])sources.push({suppliers:rows[0].payload.suppliers,source:'Nube'});}emit('supplierRecovery',sources);break;}
 default:throw Error('Operación no permitida.');
 }
 return {ok:true,value};
 }catch(error){return {ok:false,error:error.message};}});
async function printHTML(html,pdf){if(typeof html!=='string'||html.length>3000000)throw Error('Documento inválido.');let p=new BrowserWindow({show:false,parent:win,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,javascript:false}});p.webContents.setWindowOpenHandler(()=>({action:'deny'}));p.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_d,cb)=>cb({cancel:true}));try{await p.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));if(pdf){const r=await dialog.showSaveDialog(win,{title:'Guardar PDF del pedido',defaultPath:'NexPunto-pedido.pdf',filters:[{name:'PDF',extensions:['pdf']}]});if(!r.canceled){const bytes=await p.webContents.printToPDF({printBackground:true,preferCSSPageSize:true});fs.writeFileSync(r.filePath,bytes);}}else await new Promise((resolve,reject)=>p.webContents.print({silent:false,printBackground:true},(ok,reason)=>ok||reason==='cancelled'?resolve():reject(Error(reason))));}finally{p.destroy();}}
if(process.env.NODE_ENV!=='test'&&!app.requestSingleInstanceLock())app.quit();else{
app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
app.whenReady().then(()=>{
 try{store=new Store(path.join(app.getPath('userData'),'data'));store.db();cloud=new Cloud(store);cloud.notify=ev=>emit('cloud',ev);cloud.onSession=persistSession;
 win=new BrowserWindow({width:1360,height:900,minWidth:900,minHeight:650,title:'NexPunto',icon:path.join(ui,'icon.png'),autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true}});
 const ses=win.webContents.session;
 ses.setPermissionRequestHandler((contents,permission,callback)=>callback(contents===win.webContents&&contents.getURL().startsWith(url('index.html'))&&['media'].includes(permission)));
 ses.setPermissionCheckHandler((contents,permission)=>contents===win.webContents&&contents.getURL().startsWith(url('index.html'))&&permission==='media');
 ses.webRequest.onHeadersReceived((d,cb)=>cb({responseHeaders:{...d.responseHeaders,'Content-Security-Policy':["default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"]}}));
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',(e,target)=>{if(![url('index.html'),url('login.html')].includes(target.split('?')[0]))e.preventDefault();});
 win.webContents.on('will-attach-webview',e=>e.preventDefault());
 win.loadFile(path.join(ui,'login.html'));
 setInterval(()=>{if(store.user?.role==='admin'&&cloud.session&&store.metadata().dirty&&cloud.state.status!=='conflict'&&!store.busy)cloud.upload();},300000).unref();
 }catch(error){dialog.showErrorBox('NexPunto · No se pudo abrir',error.message);app.quit();}
});app.on('window-all-closed',()=>{speechProcess?.kill();app.quit();});}
