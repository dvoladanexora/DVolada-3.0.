import {hmacHex,requireRole} from './security.js';
import {courierProfile} from './courier-workspace.js';

const host='dvolada-qa.dvoladanexora.workers.dev';
const revisionPattern=/^[a-f0-9]{64}$/;

export async function conditionalOrderRead(req,env,actor,access,role,read){
 const url=new URL(req.url),rev=url.searchParams.get('sync');
 if(rev===null||env.DVOLADA_QA_HOST!==host||url.origin!=='https://'+host||env.BETA_DB||env.DVOLADA_BETA_HOST)return read();
 if(rev!=='full'&&!revisionPattern.test(rev))return read();
 const profile=role==='courier'?await courierProfile(env,actor):null;
 if(role==='customer')requireRole(actor,'customer');
 // Sample first; if the order changes during the snapshot, the next probe detects it.
 let marker;
 if(role==='restaurant'){
  marker=await env.DB.prepare('SELECT COALESCE(MAX(id),0) AS v FROM online_order_events WHERE restaurant_id=?').bind(access.restaurantId).first();
 }else if(role==='courier'){
  // An open order can be offered to anybody available; global indexed last event is conservative.
  // Do not expose the event ID or increment count to clients.
  marker=await env.DB.prepare('SELECT COALESCE(MAX(id),0) AS v FROM online_order_events').first();
 }else{
  marker=await env.DB.prepare(`SELECT GROUP_CONCAT(id||':'||version,'|') AS v
   FROM (SELECT id,version FROM online_orders WHERE customer_id=? ORDER BY created_at DESC,id DESC LIMIT 30)`).bind(actor.userId).first();
 }
 const key=JSON.stringify([role,actor.userId,access?.restaurantId,url.searchParams.get('view'),url.searchParams.get('cursor'),marker?.v]);
 const revision=await hmacHex(env.SESSION_PEPPER,'order-sync:qa:v1:'+key);
 if(rev===revision)return {unchanged:true,revision};
 return {...await read(profile),revision};
}
