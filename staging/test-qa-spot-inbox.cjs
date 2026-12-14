const assert=require('node:assert/strict'), {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(':memory:');
db.exec("CREATE TABLE users(id TEXT PRIMARY KEY); INSERT INTO users VALUES ('synthetic');");db.exec("CREATE TABLE IF NOT EXISTS dv_spot_requests (\n id TEXT PRIMARY KEY,\n requester TEXT NOT NULL,\n business TEXT NOT NULL,\n business_key TEXT NOT NULL,\n phone TEXT NOT NULL,\n city TEXT NOT NULL DEFAULT '',\n placement TEXT NOT NULL CHECK(placement IN ('advice','carousel','compact','all')),\n note TEXT NOT NULL DEFAULT '',\n created_at INTEGER NOT NULL DEFAULT (unixepoch()),\n status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),\n decided_at INTEGER,\n decided_by TEXT REFERENCES users(id) ON DELETE SET NULL\n) WITHOUT ROWID;\nCREATE INDEX IF NOT EXISTS dv_spot_requests_inbox ON dv_spot_requests(status,created_at DESC,id DESC);\nCREATE INDEX IF NOT EXISTS dv_spot_requests_dedupe ON dv_spot_requests(phone,business_key,created_at DESC);"); db.exec("CREATE TABLE IF NOT EXISTS dv_spot_requests (\n id TEXT PRIMARY KEY,\n requester TEXT NOT NULL,\n business TEXT NOT NULL,\n business_key TEXT NOT NULL,\n phone TEXT NOT NULL,\n city TEXT NOT NULL DEFAULT '',\n placement TEXT NOT NULL CHECK(placement IN ('advice','carousel','compact','all')),\n note TEXT NOT NULL DEFAULT '',\n created_at INTEGER NOT NULL DEFAULT (unixepoch()),\n status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),\n decided_at INTEGER,\n decided_by TEXT REFERENCES users(id)\n) WITHOUT ROWID;\nCREATE INDEX IF NOT EXISTS dv_spot_requests_inbox ON dv_spot_requests(status,created_at DESC,id DESC);\nCREATE INDEX IF NOT EXISTS dv_spot_requests_dedupe ON dv_spot_requests(phone,business_key,created_at DESC);");
const env={DVOLADA_QA_HOST:'dvolada-qa.dvoladanexora.workers.dev',DVOLADA_PUBLIC_APPLICATION_LIMIT:{limit:async()=>({success:true})},DB:{prepare(sql){return {bind(...values){return {run(){return {meta:{changes:db.prepare(sql).run(...values).changes}}},first(){return db.prepare(sql).get(...values)},all(){return {results:db.prepare(sql).all(...values)}}}}}}}};
const __dvSpotInbox=(()=>{
 const ORIGIN='https://dvolada-qa.dvoladanexora.workers.dev',PUBLIC='/api/v1/spot-requests',ADMIN='/api/v1/admin/control/spots/requests';
 const gate=(req,env)=>new URL(req.url).origin===ORIGIN&&env.DVOLADA_QA_HOST===new URL(ORIGIN).hostname&&!env.BETA_DB&&!env.DVOLADA_BETA_HOST;
 const uuid=/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
 const placements=new Set(['advice','carousel','compact','all']);
 const statuses=new Set(['pending','accepted','declined']);
 const err=(respond,req,env,status,error)=>respond(req,env,status,{error});
 function clean(value,max){return typeof value==='string'&&value.length<=max?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim():null}
 async function body(req){
  const ct=req.headers.get('Content-Type')||'';
  if(!/^application\/json(?:\s*;|$)/i.test(ct))return null;
  const rd=req.body?.getReader();if(!rd)return null;
  const decoder=new TextDecoder('utf-8',{fatal:true});let result='',size=0;
  try{while(true){const {value,done}=await rd.read();if(done)break;size+=value.byteLength;if(size>4096){await rd.cancel();return null}result+=decoder.decode(value,{stream:true})}result+=decoder.decode();const d=JSON.parse(result);return d&&typeof d==='object'&&!Array.isArray(d)?d:null}catch{return null}
 }
 async function publicRoute(req,env,path,method,respond){
  if(path!==PUBLIC||!gate(req,env))return null;
  if(method!=='POST')return err(respond,req,env,405,'METHOD_NOT_ALLOWED');
  if(req.headers.get('Origin')!==ORIGIN)return err(respond,req,env,403,'ORIGIN_FORBIDDEN');
  if(!env.DVOLADA_PUBLIC_APPLICATION_LIMIT)return err(respond,req,env,503,'SPOT_REQUESTS_UNAVAILABLE');
  if(!(await env.DVOLADA_PUBLIC_APPLICATION_LIMIT.limit({key:'spot-request:'+ (req.headers.get('CF-Connecting-IP')||'unknown')})).success)return err(respond,req,env,429,'RATE_LIMITED');
  const d=await body(req), keys=['requestId','name','business','phone','city','placement','note','consent'];
  if(!d||Object.keys(d).some(k=>!keys.includes(k))||d.consent!==true||!uuid.test(d.requestId||'')||!placements.has(d.placement))return err(respond,req,env,400,'INVALID_INPUT');
  const name=clean(d.name,80),business=clean(d.business,100),phone=clean(d.phone,24),city=clean(d.city??'',90),note=clean(d.note??'',500);
  if(!name||name.length<2||!business||business.length<2||phone===null||city===null||note===null)return err(respond,req,env,400,'INVALID_INPUT');
  const n=phone.replace(/[ ()-]/g,'');if(!/^(?:(?:\+?504))?[0-9]{8}$/.test(n))return err(respond,req,env,400,'INVALID_PHONE');
  const canonical='+504'+n.slice(-8),k=business.normalize('NFC').toLocaleLowerCase('es');
  await env.DB.prepare(`INSERT INTO dv_spot_requests(id,requester,business,business_key,phone,city,placement,note)
   SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM dv_spot_requests WHERE phone=? AND business_key=? AND created_at>=unixepoch()-1800)
   ON CONFLICT(id) DO NOTHING`).bind(d.requestId.toLowerCase(),name,business,k,canonical,city,d.placement,note,canonical,k).run();
  return respond(req,env,202,{received:true});
 }
 async function adminRoute(req,env,actor,path,method,respond){
  if((path!==ADMIN&&!path.startsWith(ADMIN+'/'))||!gate(req,env))return null;
  if(actor?.role!=='platform_admin'||!actor.userId||actor.staffRestaurantId)return err(respond,req,env,403,'ROLE_FORBIDDEN');
  if(path===ADMIN&&method==='GET'){
   const q=new URL(req.url).searchParams,status=q.get('status')||'pending',before=q.get('before');
   if(before&&!/^\d{1,12}:[\da-f-]{36}$/i.test(before))return err(respond,req,env,400,'INVALID_INPUT');
   if(!statuses.has(status))return err(respond,req,env,400,'INVALID_INPUT');
   const [date,afterId]=(before||'').split(':');
   const where=before?' AND (created_at,id)<(?,?)':'';
   const query=env.DB.prepare('SELECT id,requester,business,phone,city,placement,note,status,created_at FROM dv_spot_requests WHERE status=?'+where+' ORDER BY created_at DESC,id DESC LIMIT 31');
   const result=await (before?query.bind(status,Number(date),afterId):query.bind(status)).all();
   const requests=result.results.slice(0,30),last=requests.at(-1);
   return respond(req,env,200,{requests,next:result.results.length>30?last.created_at+':'+last.id:null});
  }
  const id=path.slice(ADMIN.length+1);
  if(method!=='PATCH'||!uuid.test(id))return err(respond,req,env,405,'METHOD_NOT_ALLOWED');
  if(req.headers.get('Origin')!==ORIGIN)return err(respond,req,env,403,'ORIGIN_FORBIDDEN');
  const d=await body(req);
  if(!d||Object.keys(d).length!==1||!['accepted','declined'].includes(d.status))return err(respond,req,env,400,'INVALID_INPUT');
  const out=await env.DB.prepare("UPDATE dv_spot_requests SET status=?,decided_at=unixepoch(),decided_by=? WHERE id=? AND status='pending'").bind(d.status,actor.userId,id).run();
  if(!out.meta.changes){
   const existing=await env.DB.prepare('SELECT status FROM dv_spot_requests WHERE id=?').bind(id).first();
   if(existing?.status===d.status)return respond(req,env,200,{ok:true,replayed:true});
   return err(respond,req,env,existing?409:404,existing?'REQUEST_CHANGED':'NOT_FOUND');
  }
  return respond(req,env,200,{ok:true});
 }
 return {publicRoute,adminRoute,gate};
})();
const origin='https://'+env.DVOLADA_QA_HOST,p='/api/v1/spot-requests',a='/api/v1/admin/control/spots/requests',staff={role:'platform_admin',userId:'synthetic'};
const response=(_r,_e,status,data)=>({status,data});
const id='3f18d156-eec2-4f3a-b6e5-75cf7391fb84', payload={requestId:id,name:'Synthetic Tester',business:'QA Only',phone:'9888-0001',placement:'compact',consent:true};
function req(path,method,body,where=origin){return new Request(where+path,{method,headers:{Origin:where,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});}
const pub=(body,where=origin,e=env)=>__dvSpotInbox.publicRoute(req(p,'POST',body,where),e,p,'POST',response);
const ctrl=(path=a,method='GET',value,actor=staff)=>__dvSpotInbox.adminRoute(req(path,method,value),env,actor,path,method,response);
(async()=>{assert.equal(await pub(payload,'https://official.example'),null);
assert.equal((await pub(payload,origin,{...env,DVOLADA_PUBLIC_APPLICATION_LIMIT:null})).status,503);
assert.equal((await pub(payload,origin,{...env,DVOLADA_PUBLIC_APPLICATION_LIMIT:{limit:async()=>({success:false})}})).status,429);
assert.equal((await pub({...payload,phone:''})).status,400);assert.equal((await pub({...payload,consent:false})).status,400);assert.equal((await pub({...payload,note:'x'.repeat(4100)})).status,400);
assert.equal((await ctrl(a,'GET',undefined,{role:'restaurant',userId:'someone'})).status,403);
assert.equal((await pub(payload)).status,202);assert.equal((await pub({...payload,requestId:crypto.randomUUID(),phone:'+504 9888 0001',business:'qa only'})).status,202);assert.equal((await pub(payload)).status,202);
assert.equal((await ctrl()).data.requests.length,1);assert.equal((await ctrl()).data.requests[0].phone,'+50498880001');
const ap=a+'/'+id;assert.equal((await ctrl(ap,'PATCH',{status:'accepted'})).status,200);assert.equal((await ctrl(ap,'PATCH',{status:'accepted'})).data.replayed,true);assert.equal((await ctrl(ap,'PATCH',{status:'declined'})).status,409);assert.equal((await ctrl()).data.requests.length,0);
assert.equal(db.prepare("SELECT decided_by FROM dv_spot_requests WHERE id=?").get(id).decided_by,'synthetic');console.log('16 synthetic assertions passed');})().catch(e=>{console.error(e);process.exitCode=1});