import {ApiError,idempotencyKey,readJson,requireKeys,requireRole,requireText,requireUuid,respond} from './security.js';
import {buildRestaurantEmailInvitation,canonicalRestaurantEmail} from './restaurant-email-access.js';
import {controlAudit} from './control-center.js';

export async function issueRestaurantActivation(req,env,actor){
 requireRole(actor,'platform_admin');
 if(!actor.privilegedPasskey&&!actor.googleAdmin)throw new ApiError(403,'ROLE_FORBIDDEN');
 if(env.DVOLADA_RESTAURANT_EMAIL_ACCESS!=='true')throw new ApiError(503,'RESTAURANT_ACCESS_DISABLED');
 if(req.headers.get('origin')!==new URL(req.url).origin)throw new ApiError(403,'ORIGIN_FORBIDDEN');
 const body=await readJson(req,4096);
 const issueId=idempotencyKey(req);
 const appId=Object.hasOwn(body,'applicationId')?requireUuid(body.applicationId):null;
 let restaurantId=Object.hasOwn(body,'restaurantId')?requireUuid(body.restaurantId):null;
 let app=null,linked=null,email,displayName,create=false;
 if(appId){
  requireKeys(body,['applicationId','restaurantId']);
  app=await env.DB.prepare(`SELECT a.*, m.restaurant_id AS linked_restaurant
   FROM restaurant_applications a
   JOIN restaurant_application_email_claims c ON c.application_id=a.id
   LEFT JOIN restaurant_application_activation_map m ON m.application_id=a.id
   WHERE a.id=? AND (a.status='pending' OR (a.status='approved' AND m.restaurant_id IS NOT NULL))`).bind(appId).first();
  if(!app)throw new ApiError(409,'RESTAURANT_APPLICATION_CHANGED');
  if(!['ONLINE','PLUS'].includes(app.plan))throw new ApiError(409,'RESTAURANT_ONLINE_REQUIRED');
  linked=app.linked_restaurant??null;
  if(linked&&restaurantId&&linked!==restaurantId)throw new ApiError(409,'RESTAURANT_APPLICATION_CHANGED');
  restaurantId=restaurantId??linked;
  email=canonicalRestaurantEmail(app.email);
  displayName=app.owner_name;
  if(!restaurantId){restaurantId=issueId;create=true;}
 }else{
  requireKeys(body,['restaurantId','email','displayName']);
  if(!restaurantId)throw new ApiError(400,'INVALID_INPUT');
  email=canonicalRestaurantEmail(body.email);
  displayName=requireText(body.displayName,2,80,'displayName');
 }
 const plan=app?.plan;
 if(!create){
  const restaurant=await env.DB.prepare('SELECT plan FROM restaurants WHERE id=?').bind(restaurantId).first();
  if(!restaurant)throw new ApiError(404,'RESTAURANT_NOT_FOUND');
  if(!['ONLINE','PLUS'].includes(restaurant.plan))throw new ApiError(409,'RESTAURANT_ONLINE_REQUIRED');
  if(app&&restaurant.plan!==plan)throw new ApiError(409,'RESTAURANT_PLAN_MISMATCH');
 }
 const {results:owners}=await env.DB.prepare(`SELECT m.user_id,u.status,u.account_role,u.admin_locked
  FROM restaurant_memberships m JOIN users u ON u.id=m.user_id
  WHERE m.restaurant_id=? AND m.staff_role='owner' AND m.active=1 LIMIT 2`).bind(restaurantId).all();
 if(owners.length>1||owners.some(o=>o.status!=='active'||o.account_role!=='customer'||o.admin_locked))
  throw new ApiError(409,'RESTAURANT_OWNER_AMBIGUOUS');
 const userId=owners[0]?.user_id??crypto.randomUUID();
 const prior=await env.DB.prepare(`SELECT email,user_id,restaurant_id,password_hash FROM restaurant_email_credentials
   WHERE email=? OR user_id=? LIMIT 2`).bind(email,userId).all();
 if(prior.results.some(r=>r.email!==email||r.user_id!==userId||r.restaurant_id!==restaurantId))
  throw new ApiError(409,'RESTAURANT_EMAIL_IN_USE');
 if(prior.results.some(r=>r.password_hash))throw new ApiError(409,'RESTAURANT_ALREADY_ACTIVATED');
 const invite=await buildRestaurantEmailInvitation(env,{email,userId,restaurantId});
 const writes=[];
 if(create)writes.push(env.DB.prepare(`INSERT INTO restaurants(id,name,plan,subscription_status,online_state)
   VALUES (?,?,?,'inactive','closed')`).bind(restaurantId,app.business_name,plan));
 if(!owners.length)writes.push(
  env.DB.prepare(`INSERT INTO users(id,display_name,account_role)
   SELECT ?,?,'customer' WHERE NOT EXISTS (
   SELECT 1 FROM restaurant_memberships WHERE restaurant_id=? AND staff_role='owner' AND active=1)`).bind(userId,displayName,restaurantId),
  env.DB.prepare("INSERT INTO restaurant_memberships(restaurant_id,user_id,staff_role) VALUES (?,?,'owner')").bind(restaurantId,userId)
 );
 // This statement must be part of the same transaction as the access and application state.
 // Uniqueness errors roll back the business and membership rather than leaving an orphan.
 if(app&&!linked)writes.push(
  env.DB.prepare(`INSERT INTO restaurant_application_activation_map(application_id,restaurant_id)
   SELECT CASE WHEN status='pending' THEN id ELSE NULL END,? FROM restaurant_applications WHERE id=?`).bind(restaurantId,appId),
  env.DB.prepare("UPDATE restaurant_applications SET status='approved',reason='' WHERE id=? AND status='pending'").bind(appId)
 );
 const inviteIndex=writes.push(invite.statement)-1;
 writes.push(controlAudit(env,actor,'restaurant_email_activation_issued',userId,{expiresAt:invite.expiresAt,applicationId:appId},restaurantId));
 let results;
 try{results=await env.DB.batch(writes);}
 catch(error){
  const m=String(error?.message??error);
  if(/restaurant_email_credentials|restaurant_email_valid_invitation/.test(m))throw new ApiError(409,'RESTAURANT_EMAIL_IN_USE');
  if(/restaurant_application_activation_map|restaurants\.id|FOREIGN KEY/.test(m))
   throw new ApiError(409,'RESTAURANT_APPLICATION_CHANGED');
  throw error;
 }
 if(results[inviteIndex]?.meta?.changes!==1)throw new ApiError(409,'RESTAURANT_ALREADY_ACTIVATED');
 return respond(req,env,201,{restaurantId,email:invite.email,code:invite.code,expiresAt:invite.expiresAt});
}
