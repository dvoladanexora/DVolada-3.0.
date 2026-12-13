/* Synthetic D1 only; requires the locally packaged Worker and Wrangler/Miniflare. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {buildRestaurantEmailInvitation,canonicalRestaurantEmail} from '../backend/src/restaurant-email-access.js';
const require=createRequire(import.meta.url);
const wrangler=process.env.DVOLADA_QA_WRANGLER||'wrangler';
const {unstable_splitSqlQuery:splitSql}=require(wrangler);
const {Miniflare}=createRequire(require.resolve(wrangler))('miniflare');
const host='dvolada-qa.dvoladanexora.workers.dev', origin='https://'+host;
const bindings={DVOLADA_QA_HOST:host,CORS_ORIGINS:origin,QA_CLIENT_ACCESS:'true',QA_PUBLIC_AUTH:'true',
 DVOLADA_RESTAURANT_EMAIL_ACCESS:'true',QA_RESTAURANT_COMMERCIAL:'true',
 SESSION_PEPPER:'fixture-only-new-restaurant-email-session-pepper',
 PIN_SECRET:'fixture-only-new-restaurant-email-pin-secret-different'};
const mf=new Miniflare({modules:true,scriptPath:fileURLToPath(new URL('../dist/qa-worker.mjs',import.meta.url)),
 compatibilityDate:process.env.DVOLADA_LOCAL_COMPAT_DATE||'2026-11-20', d1Databases:{DB:'restaurant-auth-fixture'},bindings,
 outboundService:()=>new Response(null,{status:503})});
try{
 const DB=await mf.getD1Database('DB'),env={...bindings,DB};
 const migrations=new URL('../backend/migrations/',import.meta.url);
 for(const file of (await readdir(migrations)).filter(p=>/^\d{4}_.*\.sql$/.test(p)).sort()){
  const sql=await readFile(new URL(file,migrations),'utf8');
  await DB.batch(splitSql(sql).map(statement=>DB.prepare(statement)));
 }
 const [r1,r2,u1,u2]=Array.from({length:4},()=>randomUUID());
 for(const [restaurant,user] of [[r1,u1],[r2,u2]]){
  await DB.batch([
   DB.prepare("INSERT INTO restaurants(id,name,plan,subscription_status,online_state) VALUES(?,?,'ONLINE','active','open')").bind(restaurant,'Restaurante ficticio'),
   DB.prepare("INSERT INTO users(id,display_name,account_role) VALUES(?,?,'customer')").bind(user,'Propietario ficticio'),
   DB.prepare("INSERT INTO restaurant_memberships(restaurant_id,user_id,staff_role) VALUES(?,?,'owner')").bind(restaurant,user)
  ]);
 }
 const email='owner@example.test',pw='synthetic-test-Password-36';
 assert.equal(canonicalRestaurantEmail('  Owner@Example.TEST '),email);
 let invite=await buildRestaurantEmailInvitation(env,{email,userId:u1,restaurantId:r1});
 assert.equal((await invite.statement.run()).meta.changes,1);
 const duplicate=await buildRestaurantEmailInvitation(env,{email:'OWNER@Example.Test',userId:u2,restaurantId:r2});
 await assert.rejects(()=>duplicate.statement.run(),/restaurant_email_valid_invitation/);
 await DB.prepare("UPDATE restaurants SET subscription_status='inactive',online_state='closed' WHERE id=?").bind(r1).run();
 const previous=invite;
 invite=await buildRestaurantEmailInvitation(env,{email,userId:u1,restaurantId:r1});
 assert.equal((await invite.statement.run()).meta.changes,1);
 assert.notEqual(invite.code,previous.code);

 const post=(p,v,extra={})=>call(p,{method:'POST',body:v,...extra});
 const login=p=>post('/auth/restaurant/password/login',{email,password:p});
 const activate=code=>post('/auth/restaurant/password/activate',{email:'Owner@Example.Test ',password:pw,code});
 async function call(p,{method='GET',body,cookies,mode,rest,clientId,source='198.51.100.9',originHeader=origin}={}){
  const headers=new Headers({'origin':originHeader,'cf-connecting-ip':source});
  if(mode)headers.set('x-dvolada-restaurant','1');
  if(rest)headers.set('x-restaurant-id',rest);
  if(cookies)headers.set('cookie',cookies);
  if(clientId)headers.set('x-client-account',clientId);
  if(body)headers.set('content-type','application/json');
  return mf.dispatchFetch(origin+'/api/v1'+p,{method,headers,...body&&{body:JSON.stringify(body)}});
 }
 assert.equal((await login(pw)).status,401);
 assert.equal((await activate(previous.code)).status,401);
 await DB.prepare('UPDATE restaurant_email_credentials SET invitation_expires_at=unixepoch()-1 WHERE email=?').bind(email).run();
 assert.equal((await activate(invite.code)).status,401);
 await DB.prepare('UPDATE restaurant_email_credentials SET invitation_expires_at=unixepoch()+60 WHERE email=?').bind(email).run();
 const responses=await Promise.all([activate(invite.code),activate(invite.code)]);
 assert.deepEqual(responses.map(x=>x.status).sort(),[200,401]);
 const response=responses.find(x=>x.ok),cookie=response.headers.get('set-cookie');
 assert.match(cookie,/^__Host-dvolada-restaurant=[A-Za-z0-9_-]{43}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=\d+$/);
 const rc=cookie.split(';')[0];
 const saved=await DB.prepare('SELECT password_hash,invitation_hash,invitation_expires_at FROM restaurant_email_credentials WHERE email=?').bind(email).first();
 assert.notEqual(saved.password_hash,pw);
 assert.equal(saved.invitation_hash,null); assert.equal(saved.invitation_expires_at,null);
 const reissue=await buildRestaurantEmailInvitation(env,{email,userId:u1,restaurantId:r1});
 await assert.rejects(()=>reissue.statement.run(),/restaurant_email_valid_invitation/);
 assert.equal((await login(pw)).status,200);
 assert.equal((await login('synthetic-wrong-Password')).status,401);
 const restaurantMe=await call('/auth/me',{cookies:rc,mode:true});
 const me=await restaurantMe.json();
 assert.equal(me.user.sessionAudience,'restaurant');
 assert.deepEqual(me.restaurants.map(x=>x.restaurant_id),[r1]);
 assert.equal((await call('/restaurant/orders',{cookies:rc,mode:true,rest:r1})).status,403,'activation does not enable plan');
 await DB.prepare("UPDATE restaurants SET subscription_status='active',online_state='open' WHERE id=?").bind(r1).run();
 assert.equal((await call('/restaurant/orders',{cookies:rc,mode:true,rest:r1})).status,200);
 assert.equal((await call('/restaurant/orders',{cookies:rc,mode:true,rest:r2})).status,403);
 for(const p of ['/auth/me','/customer/orders','/courier/orders'])
  assert.equal((await call(p,{cookies:rc})).status,401,p);
 for(const p of ['/customer/orders','/courier/orders','/admin/overview'])
  assert.equal((await call(p,{cookies:rc,mode:true})).status,403,p);
 const register=await post('/auth/client/password/register',{login:'buyer-fixture',password:pw,displayName:'Comprador ficticio',phone:'+50400000001'});
 assert.equal(register.status,201);
 const cc=register.headers.get('set-cookie').split(';')[0], both=cc+'; '+rc;
 assert.notEqual((await (await call('/auth/me',{cookies:both})).json()).user.id,u1);
 assert.equal((await (await call('/auth/me',{cookies:both,mode:true})).json()).user.id,u1);
 assert.equal((await call('/auth/me',{cookies:cc,mode:true})).status,401);
 assert.equal((await post('/auth/logout',{}, {cookies:both,mode:true})).status,204);
 assert.equal((await call('/auth/me',{cookies:both,mode:true})).status,401);
 assert.equal((await call('/auth/me',{cookies:both})).status,200);
 assert.equal((await login(pw)).status,200);
 assert.equal((await login(pw)).status,429);
 await DB.prepare('DELETE FROM client_auth_throttle').run();
 await DB.prepare('UPDATE restaurant_memberships SET active=0 WHERE user_id=?').bind(u1).run();
 assert.equal((await login(pw)).status,401);
 console.log('D1 temporal: invitación única y vencimiento, activación concurrente única, ingreso, doble sesión aislada, roles, revocación y límite validados.');
}finally{await mf.dispose();}
