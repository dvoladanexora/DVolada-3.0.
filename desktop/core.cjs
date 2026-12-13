'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const arrays=['products','sales','moves','expenses','income','customers','credits','orders','suppliers','cash','audit'];
const modules=['ventas','productos','inventario','compras','ingresos','egresos','fiados','pedidos','clientes','proveedores','caja','reportes','historial'];
const uuid=()=>crypto.randomUUID(),hash=x=>crypto.createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
function empty(){return {version:1,demo:false,settings:{name:'Mi pulpería',phone:'',address:'',rtn:'',logo:'',receipt:'58',message:'¡Gracias por su compra!',showLogo:true,showContact:true,dark:false},...Object.fromEntries(arrays.map(k=>[k,[]])),seq:1};}
function valid(d){return d&&d.version===1&&d.settings&&typeof d.settings==='object'&&Number.isSafeInteger(d.seq)&&d.seq>0&&arrays.every(k=>Array.isArray(d[k]))&&d.products.every(p=>typeof p.id==='string'&&typeof p.code==='string'&&Number.isFinite(p.stock)&&p.stock>=0)&&d.cash.filter(c=>!c.closed).length<=1;}
function atomic(file,value){fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});const tmp=file+'.'+uuid()+'.tmp',data=typeof value==='string'?value:JSON.stringify(value);let fd;try{fd=fs.openSync(tmp,'wx',0o600);fs.writeFileSync(fd,data);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(tmp,file);}finally{if(fd!==undefined)fs.closeSync(fd);if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
function read(file,fallback){if(!fs.existsSync(file))return fallback;try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{throw Error('Archivo dañado. Se conservó el original. Restaura un respaldo antes de continuar.');}}
function passwordRecord(password){if(typeof password!=='string'||password.length<6||password.length>200)throw Error('La contraseña debe tener de 6 a 200 caracteres.');const salt=crypto.randomBytes(24).toString('hex');return {salt,hash:crypto.scryptSync(password,salt,64).toString('hex')};}
function passwordOK(user,password){if(!user?.enabled||typeof password!=='string'||password.length>200)return false;const got=crypto.scryptSync(password,user.salt,64),expected=Buffer.from(user.hash,'hex');return expected.length===got.length&&crypto.timingSafeEqual(got,expected);}
class Store{
 constructor(root){this.root=root;fs.mkdirSync(root,{recursive:true,mode:0o700});this.scope='device';this.user=null;this.grant=null;this.failures=0;this.blockedUntil=0;this.busy=false;}
 get usersFile(){return path.join(this.root,'users.json');}
 users(){return read(this.usersFile,{});}
 get dir(){return path.join(this.root,'accounts',this.scope);}
 get file(){return path.join(this.dir,'business.json');}
 db(){const d=read(this.file,empty());if(!valid(d))throw Error('Registro local inválido. No se reemplazaron tus datos.');return d;}
 metadata(){return read(path.join(this.dir,'sync.json'),{revision:0,hash:'',last:'',dirty:false});}
 meta(value){atomic(path.join(this.dir,'sync.json'),value);}
 requireAdmin(){if(this.user?.role!=='admin')throw Error('Solo el administrador puede realizar esta acción.');}
 account(){if(!this.user)return {name:'',role:'none',permissions:[]};const u=this.users()[this.user.name];if(!u?.enabled)throw Error('Usuario inactivo');return {name:this.user.name,role:u.role,permissions:u.permissions||[]};}
 allowed(module){const u=this.account();return u.role==='admin'||u.permissions.includes(module);}
 verify(name,password){if(Date.now()<this.blockedUntil)throw Error('Espera 30 segundos antes de volver a intentar.');const u=this.users()[name];if(!passwordOK(u,password)){if(++this.failures>=5){this.blockedUntil=Date.now()+30000;this.failures=0;}throw Error('Usuario o contraseña incorrectos.');}this.failures=0;return {...u,name};}
 setup(name,password){if(Object.keys(this.users()).length)throw Error('Ya existe un administrador.');this.saveUser({name,password,role:'admin',enabled:true},true);return this.login(name,password);}
 login(name,password){const u=this.verify(name,password);if(u.temporary)throw Error('El administrador debe asignar una contraseña definitiva a este usuario.');this.user=u;return this.account();}
 listUsers(){this.requireAdmin();return Object.entries(this.users()).map(([name,u])=>({name,role:u.role,enabled:u.enabled,permissions:u.permissions}));}
 saveUser(input,setup=false){if(!setup)this.requireAdmin();let {name,password,role,enabled,permissions=[]}=input;name=String(name||'').trim();if(!/^[\p{L}\p{N} _.-]{2,60}$/u.test(name)||!['admin','seller','stock','custom'].includes(role))throw Error('Nombre o rol inválido.');let all=this.users(),old=all[name];let perms=role==='admin'?[]:role==='seller'?['ventas','caja']:role==='stock'?['productos','inventario','compras','caja']:permissions.filter(p=>modules.includes(p));let next={role,enabled:enabled!==false,permissions:perms,...(password?passwordRecord(password):old?{salt:old.salt,hash:old.hash}:passwordRecord(''))};if(old?.role==='admin'&&old.enabled&&(!next.enabled||role!=='admin')&&Object.values(all).filter(x=>x.role==='admin'&&x.enabled).length<=1)throw Error('Debe quedar un administrador activo.');if(this.user?.name===name&&(!next.enabled||role!=='admin')&&this.db().cash.some(c=>!c.closed))throw Error('Cierra la caja antes de cambiar el usuario activo.');all[name]=next;atomic(this.usersFile,all);if(this.user?.name===name)this.user={...next,name};}
 selectScope(id){if(id!=='device'&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('Cuenta inválida');this.scope=id;this.grant=null;}
 checkpoint(){if(!fs.existsSync(this.file))return;for(let i=2;i>=1;i--){const src=path.join(this.dir,'recovery-'+(i-1)+'.json');if(fs.existsSync(src))atomic(path.join(this.dir,'recovery-'+i+'.json'),fs.readFileSync(src,'utf8'));}atomic(path.join(this.dir,'recovery-0.json'),fs.readFileSync(this.file,'utf8'));}
 write(raw){if(!this.user||this.busy)throw Error('Espera a que termine la operación.');if(typeof raw!=='string'||Buffer.byteLength(raw)>20000000)throw Error('El respaldo supera 20 MB.');let next=JSON.parse(raw),old=this.db();if(!valid(next)||next.demo===true)throw Error('Datos inválidos.');const u=this.account(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),shift=old.cash.find(c=>!c.closed);
   if(!fs.existsSync(this.file))atomic(this.file,old);
   if(next.cash.length!==old.cash.length)throw Error('Abre caja mediante la confirmación de contraseña.');
   old.cash.forEach((c,i)=>{const n=next.cash[i];if(!same(c,n)){if(c.closed||!this.grant||this.grant.id!==c.id||this.grant.user!==u.name||this.grant.expires<Date.now()||!n.closed||n.closedBy!==u.name||!n.closePasswordVerified)throw Error('Cierre sin autorización.');for(const k of Object.keys(c))if(!same(c[k],n[k]))throw Error('El cierre no puede modificar la apertura.');}});
   if(u.role!=='admin'){
    const map={products:['productos','inventario','compras','ventas'],sales:['ventas'],moves:['productos','inventario','compras','ventas'],expenses:['egresos'],income:['ingresos','fiados'],customers:['clientes','fiados'],credits:['fiados','ventas'],orders:['pedidos'],suppliers:['proveedores']};
    for(const k of Object.keys(old)){if(['cash','audit','seq'].includes(k))continue;if(!same(old[k],next[k])&&!(map[k]||[]).some(p=>u.permissions.includes(p)))throw Error('Sin permiso para modificar '+k);}
    if(!u.permissions.some(p=>['productos','inventario','compras'].includes(p))&&!same(old.products,next.products)){
     if(old.products.length!==next.products.length)throw Error('No puedes crear productos.');old.products.forEach((p,i)=>{const n=next.products[i];if(!same({...p,stock:0},{...n,stock:0})||n.stock>p.stock)throw Error('Solo puedes descontar existencias al vender.');});
    }
    for(const key of ['sales','moves','credits','income','expenses']){const ids=new Set(next[key].map(x=>x.id));if(old[key].some(x=>!ids.has(x.id)))throw Error('No se permite eliminar registros contables.');}
    for(const sale of old.sales){if(!same(sale,next.sales.find(s=>s.id===sale.id)))throw Error('Solo administrador puede modificar ventas existentes.');}
   }
   for(const key of ['sales','moves','credits','income','expenses']){const ids=new Set(old[key].map(x=>x.id));for(const row of next[key])if(!ids.has(row.id)){if(row.user!==u.name)throw Error('Responsable inválido.');if(!(key==='moves'&&row.type==='Inicial')&&(!shift||shift.user!==u.name||row.shiftId!==shift.id))throw Error('Abre tu turno antes de registrar movimientos.');}}
   const meta=this.metadata();this.meta({...meta,dirty:true});atomic(this.file,raw);this.grant=null;return true;
 }
 openShift(name,password,amount){if(!this.allowed('caja')||this.busy)throw Error('Sin acceso a caja.');const u=this.verify(name,password);if(u.role!=='admin'&&!u.permissions.includes('caja'))throw Error('Usuario sin caja.');amount=Number(amount);if(!Number.isFinite(amount)||amount<0||amount>1e9)throw Error('Monto inicial inválido');let d=this.db();if(d.cash.some(c=>!c.closed))throw Error('Ya existe caja abierta.');const now=new Date().toISOString(),s={id:uuid(),date:now,start:Math.round(amount*100)/100,user:name,openedBy:name,passwordVerified:true};d.cash.push(s);d.audit.push({date:now,action:'Apertura de caja',user:name,shiftId:s.id});this.meta({...this.metadata(),dirty:true});atomic(this.file,d);this.user=u;return s;}
 authorizeClose(id,password){if(!this.allowed('caja')||this.busy)throw Error('Sin acceso a caja.');this.verify(this.user.name,password);const s=this.db().cash.find(c=>!c.closed);if(!s||s.id!==id||(s.user!==this.user.name&&this.user.role!=='admin'))throw Error('Turno no disponible.');this.grant={id,user:this.user.name,expires:Date.now()+60000};return true;}
 canSwitch(){if(this.busy||this.db().cash.some(c=>!c.closed))throw Error('Cierra la caja antes de cambiar de usuario o cuenta.');}
 restore(payload,revision,last,expectedHash){this.requireAdmin();this.canSwitch();if(!valid(payload)||hash(this.db())!==expectedHash)throw Error('Los datos cambiaron. No se aplicó el respaldo.');for(const k of arrays.filter(k=>k!=='audit')){let ids=new Set(payload[k].map(x=>x.id));if(this.db()[k].some(x=>!ids.has(x.id)))throw Error('La copia omite registros locales. Exporta y concilia antes de restaurar.');}this.checkpoint();atomic(this.file,payload);this.meta({revision,last,hash:hash(payload),dirty:false});}
}
module.exports={Store,empty,valid,atomic,read,hash,modules,passwordOK};
