/* Synthetic D1: tests real control-authenticated HTTP routes; no network or hosted data. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomUUID} from 'node:crypto';
import {hmacHex} from '../backend/src/security.js';
const require=createRequire(import.meta.url), wrangler=process.env.DVOLADA_QA_WRANGLER||'wrangler';
const {unstable_splitSqlQuery:split}=require(wrangler);
const {Miniflare}=createRequire(require.resolve(wrangler))('miniflare');
const host='dvolada-qa.dvoladanexora.workers.dev', origin='https://'+host;
const googleEmail='adminfixture@gmail.com';
const bindings={DVOLADA_QA_HOST:host,CORS_ORIGINS:origin,QA_CLIENT_ACCESS:'true',QA_PUBLIC_AUTH:'true',QA_RESTAURANT_COMMERCIAL:'true',
 DVOLADA_RESTAURANT_EMAIL_ACCESS:'true',ORDER_CREATION_ENABLED:'true',GOOGLE_ADMIN_ONLY:'true',GOOGLE_ADMIN_EMAILS:googleEmail,
 GOOGLE_ADMIN_CLIENT_ID:'fixture.apps.googleusercontent.com',SESSION_PEPPER:'session-pepper-onboarding-fixture-never-reuse-2026',
 PIN_SECRET:'onboarding-fixture-never-reuse-pin-key-2026'};
const mf=new Miniflare({modules:true,scriptPath:fileURLToPath(new URL('../dist/qa-worker.mjs',import.meta.url)),bindings,
 d1Databases:{DB:'onboarding-fixture'},compatibilityDate:process.env.DVOLADA_LOCAL_COMPAT_DATE||'2026-11-20',
 outboundService:()=>new Response(null,{status:503})});
try{
 const db=await mf.getD1Database('DB'), dir=new URL('../backend/migrations/',import.meta.url);
 for(const name of (await readdir(dir)).filter(x=>/^\d{4}_.*\.sql$/.test(x)).sort()){
  if(name.startsWith('0033_')){
   for(const [email,status] of [['Legacy@Example.test','pending'],['legacy@example.test','approved']]){
    await db.prepare(`INSERT INTO restaurant_applications(id,business_name,owner_name,phone,email,location,business_type,plan,notes,status)
    VALUES(?,?,'Negocio antiguo','+50400000000',?,'Local ficticio','Comedor','ONLINE','',?)`).bind(randomUUID(),email,email,status).run();
   }
  }
  await db.batch(split(await readFile(new URL(name,dir),'utf8')).map(sql=>db.prepare(sql)));
 }
 assert.equal((await db.prepare("SELECT count(*) AS n FROM restaurant_applications WHERE lower(email)='legacy@example.test'").first()).n,2);
 assert.equal((await db.prepare(`SELECT a.status FROM restaurant_application_email_claims c JOIN restaurant_applications a ON a.id=c.application_id
  WHERE c.email='legacy@example.test'`).first()).status,'approved');
 const user=randomUUID(),token=randomBytes(32).toString('base64url');
 const googleCookie='__Host-dvolada-control='+token;
 await db.batch([
  db.prepare("INSERT INTO users(id,display_name,account_role,firebase_uid,verified_email) VALUES(?,'Admin ficticio','platform_admin','google-admin:fixture',?)").bind(user,googleEmail),
  db.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,unixepoch()+3600)")
    .bind(randomUUID(),user,await hmacHex(bindings.SESSION_PEPPER,'google-control:v1:session:'+token))
 ]);
 const req=async(path,{body,admin=false,restaurant=false,cookie,method=body?'POST':'GET',key=randomUUID(),rest}={})=>{
  const headers=new Headers({origin,'cf-connecting-ip':'198.51.100.100','idempotency-key':key});
  if(admin){headers.set('x-dvolada-admin','1');headers.set('cookie',googleCookie);}
  if(restaurant)headers.set('x-dvolada-restaurant','1');
  if(cookie)headers.set('cookie',cookie);
  if(rest)headers.set('x-restaurant-id',rest);
  if(body)headers.set('content-type','application/json');
  return mf.dispatchFetch(origin+'/api/v1'+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})});
 };
 const affiliation={business:'Comedor ficticio',owner:'Persona ficticia',phone:'+50400000001',email:' Persona@Example.test ',
  location:'Local sintético',type:'Comedor',plan:'ONLINE',notes:''};
 const applicationId=randomUUID();
 for(const [body,key] of [[affiliation,applicationId],[{...affiliation,business:'Otro nombre',phone:'+50400000002',email:'persona@example.TEST'},randomUUID()]]){
  const r=await req('/restaurant-applications',{body,key});assert.equal(r.status,202);assert.deepEqual(await r.json(),{received:true});
 }
 assert.equal((await db.prepare("SELECT count(*) AS n FROM restaurant_applications WHERE lower(email)='persona@example.test'").first()).n,1);
 const queue=await (await req('/admin/restaurant-applications',{admin:true})).json();
 assert.deepEqual(queue.applications.map(a=>a.id),[applicationId]);
 const issue='/admin/restaurant-activation';
 assert.equal((await req(issue,{body:{applicationId}})).status,401);
 const issueKey=randomUUID();
 const accepted=await req(issue,{admin:true,key:issueKey,body:{applicationId}});
 assert.equal(accepted.status,201,await accepted.clone().text());
 const invite=await accepted.json();
 assert.equal(invite.email,'persona@example.test');assert.equal(invite.restaurantId,issueKey);
 assert.match(invite.code,/^[A-Za-z0-9_-]{43}$/);
 assert.equal((await db.prepare('SELECT status FROM restaurant_applications WHERE id=?').bind(applicationId).first()).status,'approved');
 assert.equal((await db.prepare('SELECT subscription_status FROM restaurants WHERE id=?').bind(invite.restaurantId).first()).subscription_status,'inactive');
 assert.equal((await db.prepare('SELECT count(*) AS n FROM restaurant_memberships WHERE restaurant_id=?').bind(invite.restaurantId).first()).n,1);
 const codePath='/auth/restaurant/password/activate',pw='synthetic-Cuenta-segura-2026';
 const activated=await req(codePath,{body:{email:' PERSONA@example.test ',code:invite.code,password:pw}});
 assert.equal(activated.status,200,await activated.clone().text());
 const cookie=activated.headers.get('set-cookie').split(';')[0];
 const me=await (await req('/auth/me',{cookie,restaurant:true})).json();
 assert.equal(me.user.sessionAudience,'restaurant');assert.deepEqual(me.restaurants.map(r=>r.restaurant_id),[invite.restaurantId]);
 assert.equal((await req('/customer/orders',{cookie,restaurant:true})).status,403);
 assert.equal((await req('/restaurant/orders',{cookie,restaurant:true,rest:invite.restaurantId})).status,403);
 assert.equal((await req(codePath,{body:{email:invite.email,code:invite.code,password:pw}})).status,401);
 assert.equal((await req(issue,{admin:true,body:{applicationId}})).status,409);
 const other=(await (await req('/admin/restaurants',{admin:true,body:{name:'Otra tienda ficticia',plan:'PLUS'}})).json()).restaurant.id;
 const duplicate=await req(issue,{admin:true,body:{restaurantId:other,email:'PERSONA@example.test',displayName:'Otra persona'}});
 assert.equal(duplicate.status,409);
 assert.equal((await db.prepare('SELECT count(*) AS n FROM restaurant_memberships WHERE restaurant_id=?').bind(other).first()).n,0);
 const manual=await req(issue,{admin:true,body:{restaurantId:other,email:'otra@example.test',displayName:'Otra persona'}});
 assert.equal(manual.status,201,await manual.clone().text());assert.equal((await manual.json()).restaurantId,other);
 await req('/restaurant-applications',{body:{...affiliation,business:'Otro local',phone:'+50400000003',email:'otra@example.test'}});
 assert.equal((await db.prepare("SELECT count(*) AS n FROM restaurant_applications WHERE email='otra@example.test'").first()).n,0);
 const count=await db.prepare("SELECT count(*) AS n FROM control_audit WHERE action='restaurant_email_activation_issued'").first();
 assert.equal(count.n,2);
 console.log('Control y D1 temporal: correo único sin borrar historial, aprobación+activación, manual, transacciones y separación de apps.');
}finally{await mf.dispose();}
