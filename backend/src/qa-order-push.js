import { sendOrderPush } from './onesignal-push.js';
import { qaPushAppId, qaPushAlias } from './qa-push-identity.js';

const qaUrl = 'https://dvolada-qa.dvoladanexora.workers.dev/';
export function qaOrderPushConfigured(env) {
 return !env.BETA_DB && !env.DVOLADA_BETA_HOST && env.DVOLADA_QA_HOST === new URL(qaUrl).hostname && env.QA_ORDER_PUSH_ENABLED === 'true' && Boolean(env.QA_ONESIGNAL_REST_API_KEY) &&
  Boolean(qaPushAppId(new Request(qaUrl), env));
}

export async function qaPushAudience(db, job) {
 const order = await db.prepare(`SELECT o.customer_id,o.courier_id,o.courier_response,o.restaurant_id,
   o.order_number,o.id,o.status,e.created_at
   FROM online_order_events e JOIN online_orders o ON o.id=e.order_id WHERE e.id=?`)
  .bind(job.event_id).first();
 if (!order || order.created_at < Math.floor(Date.now()/1000)-3600) return null;
 let rows;
 if (job.audience === 'restaurant') {
  rows = await db.prepare(`SELECT DISTINCT u.id FROM restaurant_memberships m JOIN users u ON u.id=m.user_id
   JOIN restaurants r ON r.id=m.restaurant_id
   WHERE m.restaurant_id=? AND m.active=1 AND u.status='active' AND r.subscription_status='active'
   AND m.staff_role IN ('owner','manager','kitchen') ORDER BY u.id LIMIT 25`).bind(order.restaurant_id).all();
 } else if (job.audience === 'courier' && order.courier_response === 'offered' &&
   ['Aceptado','Preparando','Listo'].includes(order.status)) {
  rows = await db.prepare(`SELECT u.id FROM online_order_events e JOIN order_assignments a
   ON a.order_id=e.order_id AND a.expected_version+1=e.version
   JOIN courier_profiles c ON c.user_id=a.courier_id AND c.active=1
   JOIN users u ON u.id=c.user_id AND u.status='active'
   WHERE e.id=? AND a.courier_id=?`).bind(job.event_id,order.courier_id).all();
 } else if (job.audience === 'customer') {
  rows = await db.prepare("SELECT id FROM users WHERE id=? AND status='active'").bind(order.customer_id).all();
 }
 const externalIds = (rows?.results ?? []).map(row => qaPushAlias(job.audience, row.id));
 return externalIds.length ? {externalIds,role:job.audience,orderId:order.id,orderNumber:order.order_number} : null;
}

export async function drainQaOrderPush(env, fetcher=fetch) {
 if (!qaOrderPushConfigured(env)) return;
 // Keep conventional events in their existing outbox and preserve their throughput.
 if(env.QA_COURIER_BROADCAST==='true')await drainCourierBroadcast(env,fetcher).catch(()=>{});
 for (let i=0;i<8;i++) {
  const job = await env.DB.prepare(`UPDATE order_push_outbox
   SET available_at=unixepoch()+120,attempts=attempts+1
   WHERE event_id=(SELECT event_id FROM order_push_outbox WHERE finished_at IS NULL
    AND available_at<=unixepoch() ORDER BY event_id LIMIT 1)
   RETURNING event_id,kind,audience,attempts`).first();
  if (!job) return;
  const target = await qaPushAudience(env.DB, job);
  let outcome = target ? 'failed' : 'skipped';
  if (target) {
   try {
    const result = await sendOrderPush({
     PUSH_NOTIFICATIONS_ENABLED:'true', ONESIGNAL_APP_ID:env.QA_ONESIGNAL_APP_ID,
     ONESIGNAL_REST_API_KEY:env.QA_ONESIGNAL_REST_API_KEY, QA_ANDROID_ORDER_PUSH:env.QA_ANDROID_ORDER_PUSH, QA_COURIER_WEB_PUSH:env.QA_COURIER_WEB_PUSH,
    },{...target,eventId:job.event_id,kind:job.kind,fetcher});
    if (result.sent) outcome='sent';
    else if (result.reason==='provider-rejected') outcome='skipped';
   } catch {/* Retry the same event after the lease expires. */}
  }
  if (outcome!=='failed'||job.attempts>=3) {
   await env.DB.prepare('UPDATE order_push_outbox SET finished_at=unixepoch(),outcome=? WHERE event_id=? AND attempts=?')
    .bind(outcome,job.event_id,job.attempts).run();
  }
 }
}

export async function drainCourierBroadcast(env,fetcher){
 for(let i=0;i<4;i++){
  const job=await env.DB.prepare(`UPDATE courier_broadcast_outbox
   SET available_at=unixepoch()+120,attempts=attempts+1
   WHERE (broadcast_id,batch_no)=(SELECT broadcast_id,batch_no FROM courier_broadcast_outbox
    WHERE finished_at IS NULL AND available_at<=unixepoch() ORDER BY available_at,broadcast_id,batch_no LIMIT 1)
   RETURNING broadcast_id,batch_no,attempts`).first();
  if(!job)return;
  let outcome='failed';
  try{
   const {results=[]}=await env.DB.prepare(`SELECT u.id AS courier_id,o.id AS order_id,o.order_number
    FROM courier_broadcast_outbox j JOIN courier_broadcast_recipients rr ON rr.broadcast_id=j.broadcast_id AND rr.batch_no=j.batch_no
    JOIN courier_broadcasts b ON b.id=j.broadcast_id JOIN online_orders o ON o.id=b.order_id
    JOIN restaurants r ON r.id=o.restaurant_id JOIN courier_profiles c ON c.user_id=rr.courier_id JOIN users u ON u.id=c.user_id
    WHERE j.broadcast_id=? AND j.batch_no=? AND j.attempts=? AND j.finished_at IS NULL AND j.expires_at>unixepoch()
    AND o.courier_id IS NULL AND o.courier_response='unassigned' AND o.delivery_method='delivery'
    AND o.status IN ('Aceptado','Preparando','Listo') AND r.subscription_status='active' AND r.plan IN ('ONLINE','PLUS')
    AND c.active=1 AND c.available=1 AND u.account_role='courier' AND u.status='active' AND u.admin_locked=0
    AND (SELECT COUNT(*) FROM online_orders w WHERE w.courier_id=c.user_id
     AND w.status NOT IN ('Entregado','Cancelado','Rechazado')
     AND (w.courier_response='accepted' OR (w.courier_response='offered' AND w.courier_offer_expires_at>unixepoch())))
      < min(c.max_active_orders,2)
    ORDER BY u.id LIMIT 25`).bind(job.broadcast_id,job.batch_no,job.attempts).all();
   if(!results.length)outcome='skipped';
   else {
    const r=await sendOrderPush({
     PUSH_NOTIFICATIONS_ENABLED:'true',ONESIGNAL_APP_ID:env.QA_ONESIGNAL_APP_ID,
     ONESIGNAL_REST_API_KEY:env.QA_ONESIGNAL_REST_API_KEY,QA_ANDROID_ORDER_PUSH:env.QA_ANDROID_ORDER_PUSH,
     QA_COURIER_WEB_PUSH:env.QA_COURIER_WEB_PUSH,
    },{role:'courier',kind:'courier_assigned',eventId:job.broadcast_id,broadcastBatch:job.batch_no,
      orderId:results[0].order_id,orderNumber:results[0].order_number,
      externalIds:results.map(row=>qaPushAlias('courier',row.courier_id)),fetcher});
    if(r.sent)outcome='sent';else if(r.reason==='provider-rejected')outcome='skipped';
   }
  }catch{/* Retry precisely the same logical batch after the lease. */}
  if(outcome!=='failed'||job.attempts>=3)
   await env.DB.prepare(`UPDATE courier_broadcast_outbox SET finished_at=unixepoch(),outcome=?
    WHERE broadcast_id=? AND batch_no=? AND attempts=?`)
    .bind(outcome,job.broadcast_id,job.batch_no,job.attempts).run();
 }
}
