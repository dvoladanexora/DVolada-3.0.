/* Authenticated Dvolada API client. Session tokens exist only in volatile memory. */
export class LiveApiError extends Error {
 constructor(code,status,details={}){super(code);this.name='LiveApiError';this.code=code;this.status=status;this.details=details}
}
export function validateApiOrigin(value){
 let parsed;
 try{parsed=new URL(value)}catch{throw new Error('Configurá la URL HTTPS de la API de Dvolada')}
 const local=parsed.protocol==='http:'&&['localhost','127.0.0.1'].includes(parsed.hostname);
 if(parsed.protocol!=='https:'&&!local||parsed.username||parsed.password||parsed.pathname!=='/'&&
  parsed.pathname!==''||parsed.search||parsed.hash)throw Error('La API requiere una dirección HTTPS segura');
 return parsed.origin;
}
export function createLiveApi({baseUrl,getSessionToken,getClientAccount=()=>null,controlAccess=false,restaurantAccess=false,fetchImpl=fetch}){
 const origin=validateApiOrigin(baseUrl);
 if(typeof getSessionToken!=='function')throw Error('Session provider required');
 async function request(path,{method='GET',body,auth=true,cookie=false,restaurantId,key,signal,publicAffiliation=false}={}){
  const token=auth?getSessionToken():null;
  const account=auth&&!token?getClientAccount():null;
  if(auth&&!token&&!account&&!cookie&&!controlAccess)throw new LiveApiError('SESSION_REQUIRED',401);
  const headers={Accept:'application/json'};
  if(body!==undefined)headers['Content-Type']='application/json';
  if(controlAccess&&auth)headers['X-Dvolada-Admin']='1';
  if(restaurantAccess&&!publicAffiliation)headers['X-Dvolada-Restaurant']='1';
  if(token&&!controlAccess)headers.Authorization='Bearer '+token;
  if(account)headers['X-Client-Account']=account;
  if(restaurantId)headers['X-Restaurant-ID']=restaurantId;
  if(key)headers['Idempotency-Key']=key;
  let res;
  try{res=await fetchImpl(origin+path,{method,headers,cache:'no-store',signal,
   ...(body===undefined?{}:{body:JSON.stringify(body)})})}
  catch{throw new LiveApiError('SIN_CONEXION',0)}
  let result={};
  try{if(res.status!==204)result=await res.json()}catch{throw new LiveApiError('RESPUESTA_INVALIDA',res.status)}
  if(!res.ok)throw new LiveApiError(result.error||'ERROR_SERVIDOR',res.status,result);
  return result;
 }
 const s=id=>encodeURIComponent(id);
 return {
  submitAppReport:(role,body,key,restaurantId)=>{
   if(!['customer','restaurant','courier'].includes(role))throw Error('Aplicación inválida');
   return request('/api/v1/'+role+'/app-reports',{method:'POST',body,key,restaurantId});
  },
  submitCourierEmailApplication:body=>request('/api/v1/courier-email-applications',{method:'POST',body,auth:false}),
  courierEmailPassword:(mode,body)=>request('/api/v1/auth/courier/password/'+s(mode),{method:'POST',body,auth:false}),
  courierEmailApplications:filters=>request('/api/v1/admin/courier-email-applications?'+new URLSearchParams(filters)),
  updateCourierEmailApplication:(id,body)=>request('/api/v1/admin/courier-email-applications/'+s(id),{method:'PATCH',body}),
  appReports:filters=>request('/api/v1/admin/control/app-reports?'+new URLSearchParams(filters)),
  appReportNotices:()=>request('/api/v1/admin/control/app-reports?summary=1'),
  appReport:id=>request('/api/v1/admin/control/app-reports/'+s(id)),
  updateAppReport:(id,body)=>request('/api/v1/admin/control/app-reports/'+s(id),{method:'PATCH',body}),
  submitRestaurantApplication:(body,key)=>request('/api/v1/restaurant-applications',{auth:false,method:'POST',body,key,publicAffiliation:true}),
  applicationCounts:()=>request('/api/v1/admin/application-counts'),
  restaurantApplications:(after='')=>request('/api/v1/admin/restaurant-applications?'+new URLSearchParams({after})),
  decideRestaurantApplication:(id,body)=>request('/api/v1/admin/restaurant-applications/'+s(id),{method:'PATCH',body}),
  adminRestaurantActivation:(body,key)=>request('/api/v1/admin/restaurant-activation',{method:'POST',body,key}),
  financeSummary:period=>request('/api/v1/admin/control/finance'+(period?'?'+new URLSearchParams(period):'')),
  health:()=>request('/health',{auth:false}),
  controlChallenge:()=>request('/api/v1/auth/control/challenge',{auth:false,method:'POST',body:{}}),
  controlLogin:credential=>request('/api/v1/auth/control/login',{auth:false,method:'POST',body:{credential}}),
  async restaurants(){
   const rows=new Map();
   let next=null;
   do{
    const query=next?'?'+new URLSearchParams(next):'';
    const page=await request('/api/v1/catalog/restaurants'+query,{auth:false});
    for(const restaurant of page.restaurants)rows.set(restaurant.id,restaurant);
    next=page.next;
   }while(next);
   return {restaurants:[...rows.values()]};
  },
  products:id=>request('/api/v1/catalog/restaurants/'+s(id)+'/products',{auth:false}),
  searchProducts:(term,signal)=>request('/api/v1/catalog/search?q='+s(term),{auth:false,signal}),
  foodFeed:({term='',after,signal}={})=>request('/api/v1/catalog/feed?'+new URLSearchParams({...term&&{q:term},...after&&{after}}),{auth:false,signal}),
  exchange:(idToken,deviceLabel)=>request('/api/v1/auth/exchange',{auth:false,method:'POST',body:{idToken,deviceLabel}}),
  me:(cookie=false)=>request('/api/v1/auth/me',{cookie}),
  clientAccess:()=>request('/api/v1/auth/client/config',{auth:false}),
  restaurantPassword:(mode,body)=>{
   if(!restaurantAccess||!['login','activate'].includes(mode))throw Error('Acceso de restaurante inválido');
   return request('/api/v1/auth/restaurant/password/'+mode,{auth:false,method:'POST',body});
  },
  clientPassword:(mode,body)=>request('/api/v1/auth/client/password/'+s(mode),{auth:false,method:'POST',body}),
  customerGoogleChallenge:()=>request('/api/v1/auth/client/google/challenge',{auth:false,method:'POST',body:{}}),
  customerGoogleLogin:credential=>request('/api/v1/auth/client/google/login',{auth:false,method:'POST',body:{credential}}),
  biometric:(stage,body)=>request('/api/v1/auth/biometric/'+s(stage),body===undefined?{}:{method:'POST',body}),
  clientAuthenticate:(operation,stage,body)=>request('/api/v1/auth/client/'+s(operation)+'/'+s(stage),{auth:false,method:'POST',body}),
  customerOrderNotifications:()=>request('/api/v1/customer/order-notifications'),
  saveCustomerOrderNotifications:p=>request('/api/v1/customer/order-notifications',{method:'PATCH',body:p}),
  clientProfile:()=>request('/api/v1/customer/profile'),
  renameClient:displayName=>request('/api/v1/customer/profile',{method:'PATCH',body:{displayName}}),
  favorites:()=>request('/api/v1/customer/favorites'),
  setFavorite:(id,favorite)=>request('/api/v1/customer/favorites/'+s(id),{method:'PATCH',body:{favorite}}),
  chat:(id,channel)=>request('/api/v1/orders/'+s(id)+'/chat/'+s(channel)),
  sendMessage:(id,channel,message,key)=>request('/api/v1/orders/'+s(id)+'/chat/'+s(channel),{method:'POST',key,body:{message}}),
  claim:id=>request('/api/v1/orders/'+s(id)+'/claim'),
  sendClaim:(id,category,message)=>request('/api/v1/orders/'+s(id)+'/claim',{method:'POST',body:{category,message}}),
  pushIdentity:(nativeRole)=>request('/api/v1/push/identity',{method:'POST',...(nativeRole?{body:{nativeRole}}:{})}),
  revokeAccessSessions:()=>request('/api/v1/auth/revoke-sessions',{method:'POST'}),
  logout:()=>request('/api/v1/auth/logout',{method:'POST'}),
  publicSpots:()=>request('/api/v1/catalog/spots',{auth:false}),
  rateCourier:(id,stars)=>request('/api/v1/customer/orders/'+s(id)+'/courier-rating',{method:'POST',body:{stars}}),
  publicFlash:()=>request('/api/v1/catalog/flash',{auth:false}),
  customerFlash:()=>request('/api/v1/customer/flash'),
  adminFlash:()=>request('/api/v1/admin/flash'),
  flashProducts:id=>request('/api/v1/admin/flash?restaurant='+s(id)),
  createFlash:(body,key)=>request('/api/v1/admin/flash',{method:'POST',body,key}),
  stopFlash:id=>request('/api/v1/admin/flash/'+s(id),{method:'PATCH'}),
  customerOrders:()=>request('/api/v1/customer/orders'),
  customerTransfer:(id,body)=>request('/api/v1/customer/orders/'+s(id)+'/transfer',body?{method:'POST',body}:{}),
  bankAccount:(restaurantId,body)=>request('/api/v1/restaurant/bank-account',{restaurantId,...(body?{method:'PATCH',body}:{})}),
  restaurantTransfers:restaurantId=>request('/api/v1/restaurant/transfers',{restaurantId}),
  reviewTransfer:(restaurantId,id,body)=>request('/api/v1/restaurant/transfers/'+s(id),{restaurantId,method:'PATCH',body}),
  customerOrder:id=>request('/api/v1/customer/orders/'+s(id)),
  customerDeliveryPin:(id,signal)=>request('/api/v1/customer/orders/'+s(id)+'/pin',{signal}),
  coupon:(restaurantId,coupon)=>request('/api/v1/customer/coupon',{method:'POST',body:{restaurantId,coupon}}),
  createOrder:(body,key)=>request('/api/v1/customer/orders',{method:'POST',body,key}),
  checkoutStatus:key=>request('/api/v1/customer/orders/checkout',{key}),
  cancelOrder:(order,key)=>request('/api/v1/customer/orders/'+s(order.id)+'/cancel',{method:'POST',
   body:{expectedVersion:order.version},key}),
  restaurantBranding:id=>request('/api/v1/restaurant/branding',{restaurantId:id}),
  saveRestaurantImage:(id,kind,base64)=>request('/api/v1/restaurant/branding/'+s(kind),
   {restaurantId:id,method:'POST',body:{base64}}),
  removeRestaurantImage:(id,kind)=>request('/api/v1/restaurant/branding/'+s(kind),{restaurantId:id,method:'DELETE'}),
  restaurantReputation:id=>request('/api/v1/restaurant/profile-reputation',{restaurantId:id}),
  restaurantProfile:id=>request('/api/v1/restaurant/profile',{restaurantId:id}),
  saveRestaurantProfile:(id,body)=>request('/api/v1/restaurant/profile',{restaurantId:id,method:'PATCH',body}),
  staffAuthenticate:(action,code)=>request('/api/v1/auth/staff/'+s(action),{auth:false,method:'POST',body:{code}}),
  staffAccess:(restaurantId,user,action,body,key)=>request('/api/v1/restaurant/staff-access'+(user?'/'+s(user)+'/'+s(action):''),
   {restaurantId,method:body?'POST':'GET',body,key}),
  settlements:(restaurantId,central,id,action,body,key)=>request(
   (central?'/api/v1/admin/settlements/'+s(restaurantId):'/api/v1/restaurant/settlements')+
   (id?'/'+s(id):'')+(action?'/'+s(action):''),{restaurantId,method:body?'POST':'GET',body,key}),
  settlementRules:(restaurantId,body)=>request('/api/v1/admin/settlement-rules/'+s(restaurantId),
   {method:body?'POST':'GET',body}),
  staffRoster:id=>request('/api/v1/restaurant/staff',{restaurantId:id}),
  saveStaff:(id,body)=>request('/api/v1/restaurant/staff',{restaurantId:id,method:'PATCH',body}),
  menuOptions:(id,product)=>request('/api/v1/restaurant/products/'+s(product)+'/options',{restaurantId:id}),
  saveMenuOption:(id,product,option,body)=>request('/api/v1/restaurant/products/'+s(product)+'/options'+(option?'/'+s(option):''),
   {restaurantId:id,method:option?'PATCH':'POST',body}),
  saveProductPhoto:(id,product,base64)=>request('/api/v1/restaurant/products/'+s(product)+'/photo',{restaurantId:id,method:'POST',body:{base64}}),
  restaurantCash:id=>request('/api/v1/restaurant/cash',{restaurantId:id}),
  saveCash:(id,operation,body,key)=>request('/api/v1/restaurant/cash/'+s(operation),{restaurantId:id,method:'POST',body,key}),
  restaurantReport:(id,from,until)=>request('/api/v1/restaurant/report?from='+s(from)+'&until='+s(until),{restaurantId:id}),
  restaurantOrders:(restaurantId,cursor,view)=>request('/api/v1/restaurant/orders'+
   (cursor||view?'?'+new URLSearchParams({...cursor&&{cursor},...view&&{view}}):''),{restaurantId}),
  restaurantChanges:(restaurantId,cursor='0')=>request('/api/v1/restaurant/orders/changes?since='+s(cursor),{restaurantId}),
  restaurantOrder:(restaurantId,id)=>request('/api/v1/restaurant/orders/'+s(id),{restaurantId}),
  restaurantCapabilities:restaurantId=>request('/api/v1/restaurant/capabilities',{restaurantId}),
  eligibleCouriers:restaurantId=>request('/api/v1/restaurant/couriers',{restaurantId}),
  restaurantProducts:restaurantId=>request('/api/v1/restaurant/products',{restaurantId}),
  createProduct:(restaurantId,body)=>request('/api/v1/restaurant/products',
    {method:'POST',restaurantId,body}),
  updateProduct:(restaurantId,id,body)=>request('/api/v1/restaurant/products/'+s(id),
    {method:'PATCH',restaurantId,body}),
  updateAvailability:(restaurantId,state)=>request('/api/v1/restaurant/availability',
    {method:'PATCH',restaurantId,body:{state}}),
  restaurantStatus:(restaurantId,order,status,key)=>request('/api/v1/restaurant/orders/'+s(order.id)+'/status',
   {restaurantId,method:'PATCH',key,body:{expectedVersion:order.version,status}}),
  assignAvailableCourier:(restaurantId,order,key)=>request('/api/v1/restaurant/orders/'+s(order.id)+'/assign-available',
   {restaurantId,method:'PATCH',key,body:{expectedVersion:order.version}}),
  assignCourier:(restaurantId,order,courierId,key)=>request('/api/v1/restaurant/orders/'+s(order.id)+'/assign',
   {restaurantId,method:'PATCH',key,body:{courierId,expectedVersion:order.version}}),
  courierAvailability:available=>request('/api/v1/courier/availability',{method:'PATCH',body:{available}}),
  courierHistory:cursor=>request('/api/v1/courier/history'+(cursor?'?cursor='+s(cursor):'')),
  revokeCourierSessions:()=>request('/api/v1/courier/revoke-sessions',{method:'POST',body:{}}),
  courierApplication:details=>request('/api/v1/customer/courier-application',details?{method:'POST',body:details}:{}),
  rejectCourierApplication:(userId,createdAt)=>request('/api/v1/admin/courier-applications/reject',{method:'POST',body:{userId,createdAt}}),
  courierApplications:(after='')=>request('/api/v1/admin/courier-applications?'+new URLSearchParams({after})),
  courierOrders:()=>request('/api/v1/courier/orders'),
  customerDestinations:()=>request('/api/v1/customer/destinations'),
  saveCustomerDestination:body=>request('/api/v1/customer/destinations',{method:'POST',body}),
  deleteCustomerDestination:id=>request('/api/v1/customer/destinations/'+s(id),{method:'DELETE'}),
  customerOrderLocation:(id,signal)=>request('/api/v1/customer/orders/'+s(id)+'/location',{signal}),
  shareCourierLocation:(id,body)=>request('/api/v1/courier/orders/'+s(id)+'/location',{method:'POST',body}),
  stopCourierLocation:id=>request('/api/v1/courier/orders/'+s(id)+'/location',{method:'DELETE'}),
  takeCourierOrder:(order,key)=>request('/api/v1/courier/orders/'+s(order.id)+'/take',
   {method:'POST',key,body:{expectedVersion:order.version}}),
  courierReportIncident:(id,reason)=>request('/api/v1/courier/orders/'+s(id)+'/incident',{method:'POST',body:{reason}}),
  courierOffer:(order,action,key)=>request('/api/v1/courier/orders/'+s(order.id)+'/offer',
   {method:'POST',key,body:{action,expectedVersion:order.version}}),
  courierStatus:(order,status,key)=>request('/api/v1/courier/orders/'+s(order.id)+'/status',
   {method:'PATCH',key,body:{status,expectedVersion:order.version}}),
  courierDeliver:(order,pin,key)=>request('/api/v1/courier/orders/'+s(order.id)+'/deliver',
   {method:'POST',key,body:{expectedVersion:order.version,pin}}),
  adminAudit:()=>request('/api/v1/admin/audit'),
  adminOverview:()=>request('/api/v1/admin/overview'),
  adminCourierDirectory:(q='',after='')=>request('/api/v1/admin/courier-directory?'+new URLSearchParams({q,after})),
  adminRestaurants:()=>request('/api/v1/admin/restaurants'),
  adminCreateRestaurant:body=>request('/api/v1/admin/restaurants',{method:'POST',body}),
  adminUpdateRestaurant:(id,body)=>request('/api/v1/admin/restaurants/'+s(id),{method:'PATCH',body}),
  adminInviteOwner:(id,body,key)=>request('/api/v1/admin/restaurants/'+s(id)+'/owner-invitations',{method:'POST',body,key}),
  adminAssignMember:(id,body)=>request('/api/v1/admin/restaurants/'+s(id)+'/members',{method:'POST',body}),
  control:(path,options)=>request('/api/v1/admin/control/'+path,options),
  setFlashActive:(id,active)=>request('/api/v1/admin/flash/'+s(id),{method:'PATCH',body:{active}}),
  restoreCourierProfile:id=>request('/api/v1/admin/couriers/'+s(id)+'/restore-profile',{method:'POST'}),
  adminEnrollCourier:(userId,applicationCreatedAt)=>request('/api/v1/admin/couriers',{method:'POST',body:{userId,applicationCreatedAt}})
 };
}
