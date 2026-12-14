import {ApiError,idempotencyKey,readJson,requireInteger,requireKeys,requireStaff,requireUuid,sha256,sqlConflict} from './security.js';

const eligibleOrder=`o.delivery_method='delivery' AND o.status IN ('Aceptado','Preparando','Listo')
 AND (o.courier_id IS NULL OR (o.courier_response='offered' AND o.courier_offer_expires_at<=unixepoch()))`;
const activeMembership=`FROM restaurant_memberships m JOIN restaurants r ON r.id=m.restaurant_id
 JOIN users actor ON actor.id=m.user_id AND actor.status='active' AND actor.admin_locked=0
 WHERE m.restaurant_id=? AND m.user_id=? AND m.active=1 AND m.staff_role IN ('owner','manager')
  AND r.plan IN ('ONLINE','PLUS') AND r.subscription_status='active'`;

export async function offerToAvailableCourier(req,env,actor,access,orderId){
 if(qaCourierBroadcast(req,env))return broadcastAvailableCourier(req,env,actor,access,orderId);
 requireStaff(access.staff_role,['owner','manager']);
 const body=await readJson(req,1024);
 requireKeys(body,['expectedVersion']);
 const expectedVersion=requireInteger(body.expectedVersion,1,2147483646,'expectedVersion');
 const id=requireUuid(orderId,'orderId'),restaurantId=access.restaurantId,key=idempotencyKey(req);
 // The chosen courier is intentionally not in the request hash: retry returns
 // the original offer even if other couriers are now available.
 const hash=await sha256(JSON.stringify({action:'offer-available',id,restaurantId,expectedVersion}));
 const result=(row,replayed)=>({order:{id:row.order_id,courierId:row.courier_id,
  version:row.expected_version+1,courierResponse:'offered'},replayed});
 async function replay(){
  const row=await env.DB.prepare(`SELECT order_id,courier_id,request_hash,expected_version FROM order_assignments
   WHERE actor_id=? AND request_key=?`).bind(actor.userId,key).first();
  if(!row)return null;
  if(row.request_hash!==hash)throw new ApiError(409,'IDEMPOTENCY_KEY_REUSED');
  return result(row,true);
 }
 const previous=await replay();
 if(previous)return previous;
 let inserted;
 try {
  // The choice, capacity check, order/actor guards and insert are one statement.
  // The existing insert triggers perform the same validation/expiry/event as manual assignment.
  inserted=await env.DB.prepare(`WITH target AS (
   SELECT o.id,o.restaurant_id FROM online_orders o
   WHERE o.id=? AND o.restaurant_id=? AND o.version=? AND ${eligibleOrder}
    AND EXISTS(SELECT 1 ${activeMembership})
  ), ranked(user_id,load,capacity) AS (
   SELECT c.user_id,(SELECT COUNT(*) FROM online_orders work
    WHERE work.courier_id=c.user_id AND work.status NOT IN ('Entregado','Cancelado','Rechazado')
     AND (work.courier_response='accepted' OR (work.courier_response='offered' AND work.courier_offer_expires_at>unixepoch()))),
    min(c.max_active_orders,2)
   FROM courier_profiles c JOIN users u ON u.id=c.user_id
   WHERE EXISTS(SELECT 1 FROM target) AND c.active=1 AND c.available=1
    AND u.account_role='courier' AND u.status='active' AND u.admin_locked=0
    AND NOT EXISTS(SELECT 1 FROM courier_offer_responses h JOIN target t ON t.id=h.order_id
     WHERE h.courier_id=c.user_id AND h.action='reject' AND h.created_at>unixepoch()-900)
  ), pick AS (
   SELECT user_id FROM ranked WHERE load<capacity ORDER BY load,random() LIMIT 1
  )
  INSERT INTO order_assignments(id,order_id,restaurant_id,actor_id,courier_id,request_key,request_hash,expected_version)
  SELECT ?,t.id,t.restaurant_id,?,p.user_id,?,?,? FROM target t CROSS JOIN pick p
  RETURNING order_id,courier_id,expected_version`)
   .bind(id,restaurantId,expectedVersion,restaurantId,actor.userId,crypto.randomUUID(),actor.userId,key,hash,expectedVersion).first();
 }catch(error){
  const repeated=await replay();if(repeated)return repeated;
  throw sqlConflict(error);
 }
 if(inserted)return result(inserted,false);
 const repeated=await replay();if(repeated)return repeated;
 // Compare only within the authorized restaurant; do not report another tenant's order.
 const current=await env.DB.prepare(`SELECT o.version,(${eligibleOrder}) AS eligible FROM online_orders o
  WHERE o.id=? AND o.restaurant_id=? AND EXISTS(SELECT 1 ${activeMembership})`)
  .bind(id,restaurantId,restaurantId,actor.userId).first();
 if(!current)throw new ApiError(404,'ORDER_NOT_FOUND');
 if(current.version!==expectedVersion||!current.eligible)throw new ApiError(409,'ORDER_CHANGED');
 throw new ApiError(409,'NO_COURIER_AVAILABLE');
}

export function qaCourierBroadcast(req,env){
 return env.QA_COURIER_BROADCAST==='true'&&!env.BETA_DB&&!env.DVOLADA_BETA_HOST
  && env.DVOLADA_QA_HOST==='dvolada-qa.dvoladanexora.workers.dev'
  && new URL(req.url).origin==='https://dvolada-qa.dvoladanexora.workers.dev';
}
const claimable=`o.delivery_method='delivery' AND o.status IN ('Aceptado','Preparando','Listo')
 AND o.courier_id IS NULL AND o.courier_response='unassigned'`;
async function broadcastAvailableCourier(req,env,actor,access,orderId){
 requireStaff(access.staff_role,['owner','manager']);
 const body=await readJson(req,1024);requireKeys(body,['expectedVersion']);
 const version=requireInteger(body.expectedVersion,1,2147483646,'expectedVersion');
 const id=requireUuid(orderId,'orderId'), restaurantId=access.restaurantId, key=idempotencyKey(req);
 const hash=await sha256(JSON.stringify({action:'broadcast-available',id,restaurantId,version}));
 const lookup=()=>env.DB.prepare(`SELECT b.id,b.actor_id,b.request_key,b.request_hash,b.expected_version,b.order_id,
 (SELECT COUNT(*) FROM courier_broadcast_recipients rr WHERE rr.broadcast_id=b.id) AS recipients
 FROM courier_broadcasts b JOIN online_orders o ON o.id=b.order_id
 WHERE o.restaurant_id=? AND (b.order_id=? OR (b.actor_id=? AND b.request_key=?))
 AND EXISTS(SELECT 1 ${activeMembership})
 ORDER BY (b.actor_id=? AND b.request_key=?) DESC LIMIT 1`)
 .bind(restaurantId,id,actor.userId,key,restaurantId,actor.userId,actor.userId,key).first();
 const result=(row,replayed)=>{
  if(row.actor_id===actor.userId&&row.request_key===key&&row.request_hash!==hash)
   throw new ApiError(409,'IDEMPOTENCY_KEY_REUSED');
  return {order:{id:row.order_id,version:row.expected_version,courierResponse:'unassigned'},
   broadcast:true,eligibleCount:row.recipients,replayed};
 };
 const prior=await lookup();if(prior)return result(prior,true);
 const inserted=await env.DB.prepare(`INSERT INTO courier_broadcasts(order_id,actor_id,expected_version,request_key,request_hash)
 SELECT o.id,?,?,?,? FROM online_orders o
 WHERE o.id=? AND o.restaurant_id=? AND o.version=? AND ${claimable}
   AND EXISTS(SELECT 1 ${activeMembership})
 ON CONFLICT DO NOTHING RETURNING id`)
 .bind(actor.userId,version,key,hash,id,restaurantId,version,restaurantId,actor.userId).first();
 const recorded=await lookup();if(recorded)return result(recorded,!inserted);
 const current=await env.DB.prepare(`SELECT 1 FROM online_orders o WHERE o.id=? AND o.restaurant_id=?
 AND EXISTS(SELECT 1 ${activeMembership})`).bind(id,restaurantId,restaurantId,actor.userId).first();
 throw new ApiError(current?409:404,current?'ORDER_CHANGED':'ORDER_NOT_FOUND');
}
