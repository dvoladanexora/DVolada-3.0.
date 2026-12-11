const PRICE="11.15";
const respond=(data:Record<string,unknown>)=>new Response(JSON.stringify(data),{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const need=(v:string|undefined)=>{if(!v)throw Error("configuration");return v};
const month=(x:any)=>x?.frequency?.interval_unit==="MONTH"&&x.frequency.interval_count===1;
const price=(x:any,n:number)=>x?.currency_code==="USD"&&Number(x.value)===n;
function validPlan(p:any){const c=p.billing_cycles||[],trial=c[0],regular=c[1];return p.status==="ACTIVE"&&c.length===2&&trial.tenure_type==="TRIAL"&&trial.sequence===1&&trial.total_cycles===1&&month(trial)&&(!trial.pricing_scheme?.fixed_price||price(trial.pricing_scheme.fixed_price,0))&&regular.tenure_type==="REGULAR"&&regular.sequence===2&&regular.total_cycles===0&&month(regular)&&price(regular.pricing_scheme?.fixed_price,11.15)&&Number(p.payment_preferences?.setup_fee?.value||0)===0&&Number(p.taxes?.percentage||0)===0}
function approvalURL(s:any,env:string){try{const u=new URL(s.links?.find((x:any)=>x.rel==="approve")?.href||"");if(u.protocol==="https:"&&u.hostname===(env==="live"?"www.paypal.com":"www.sandbox.paypal.com")&&u.pathname==="/webapps/billing/subscriptions"&&!u.username&&!u.password&&!u.port)return u.href}catch{}return ""}
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return new Response("Method not allowed",{status:405});
 try{
 const base=need(Deno.env.get("SUPABASE_URL")),anon=need(Deno.env.get("SUPABASE_ANON_KEY")),service=need(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")),auth=req.headers.get("authorization")||"";
 if(!auth.startsWith("Bearer "))return new Response("Unauthorized",{status:401});
 const userRes=await fetch(base+"/auth/v1/user",{headers:{authorization:auth,apikey:anon},signal:AbortSignal.timeout(7000)});
 if(!userRes.ok)return new Response("Unauthorized",{status:401});const user=await userRes.json();if(user.is_anonymous||!user.email_confirmed_at||! /^[0-9a-f-]{36}$/i.test(user.id))return new Response("Unauthorized",{status:403});
 const raw=await req.text();if(raw.length>1024)return respond({error:"Solicitud inválida"});const {action}=JSON.parse(raw);if(!["status","start","cancel"].includes(action))return respond({error:"Acción no disponible"});
 const env=Deno.env.get("PULPE_PAYPAL_LIVE_ENABLED")==="true"?"live":"sandbox",prefix=env==="live"?"PULPE_PAYPAL_LIVE_":"PULPE_PAYPAL_SANDBOX_",client=Deno.env.get(prefix+"CLIENT_ID"),secret=Deno.env.get(prefix+"CLIENT_SECRET"),plan=Deno.env.get(prefix+"PLAN_ID");
 const info={environment:env,currency:"USD",price:PRICE,trialMonths:1};
 if(!client||!secret||!plan)return respond({...info,status:"NOT_CONFIGURED",message:"PayPal pendiente de configurar. No se realizará ningún cobro."});
 if(!/^P-[A-Z0-9-]+$/.test(plan))return respond({...info,status:"NOT_CONFIGURED",message:"El plan de PayPal no es válido."});
 const url=base+"/rest/v1/pulpe_paypal_subscriptions",filter="?owner_id=eq."+encodeURIComponent(user.id)+"&environment=eq."+env;
 async function db(method:string,query:string,body?:any,prefer="return=representation"){const r=await fetch(url+query,{method,headers:{apikey:service,authorization:"Bearer "+service,"Content-Type":"application/json",Prefer:prefer},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error("db");return r.status===204?[]:await r.json()}
 let row=(await db("GET",filter))[0];
 if(!row&&action==="status")return respond({...info,status:"READY",message:"Plan disponible. Autoriza la suscripción para comenzar el mes de prueba."});
 if(!row&&action==="cancel")return respond({...info,status:"READY",message:"No hay suscripción para cancelar."});
 const api=env==="live"?"https://api-m.paypal.com":"https://api-m.sandbox.paypal.com";
 const oauth=await fetch(api+"/v1/oauth2/token",{method:"POST",headers:{Authorization:"Basic "+btoa(client+":"+secret),"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=client_credentials",signal:AbortSignal.timeout(9000)});if(!oauth.ok)throw Error("paypal_auth");const token=(await oauth.json()).access_token;
 async function pp(method:string,path:string,data?:any,id?:string){const r=await fetch(api+path,{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",...(id?{"PayPal-Request-Id":id}:{})},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("paypal_request");return r.status===204?{}:await r.json()}
 if(!row){
 const details=await pp("GET","/v1/billing/plans/"+plan);if(!validPlan(details))return respond({...info,status:"NOT_CONFIGURED",message:"El plan debe ser un mes gratis, sin cuota inicial ni impuestos añadidos, y US$11.15 mensuales."});
 await db("POST","?on_conflict=owner_id,environment",{owner_id:user.id,environment:env,plan_id:plan},"resolution=ignore-duplicates,return=representation");
 row=(await db("GET",filter))[0];if(!row)throw Error("registry");
 }
 if(!row.paypal_id){
 if(action!=="start")return respond({...info,status:"CREATING",message:"La solicitud está pendiente. Pulsa continuar para recuperar el proceso."});
 if(Date.now()-Date.parse(row.created_at)>5*3600000)return respond({...info,status:"REVIEW",message:"Solicitud anterior pendiente de revisión. Contacta al administrador para evitar una suscripción duplicada."});
 if(row.plan_id!==plan)return respond({...info,status:"REVIEW",message:"El plan cambió. Contacta al administrador."});
 if(!validPlan(await pp("GET","/v1/billing/plans/"+plan)))return respond({...info,status:"REVIEW",message:"El precio del plan cambió. No se creó la suscripción."});
 const back=base+"/functions/v1/pulpe-paypal-return";
 const s=await pp("POST","/v1/billing/subscriptions",{plan_id:plan,custom_id:user.id,application_context:{brand_name:"Dvolada Pulpe Go",locale:"es-HN",shipping_preference:"NO_SHIPPING",user_action:"SUBSCRIBE_NOW",return_url:back,cancel_url:back}},row.request_id);
 if(!/^I-[A-Z0-9-]+$/.test(s.id||""))throw Error("subscription_id");
 const approval=approvalURL(s,env);if(!approval)throw Error("approval_url");
 row=(await db("PATCH",filter,{paypal_id:s.id,approval_url:approval,status:s.status||"APPROVAL_PENDING",checked_at:new Date().toISOString()}))[0];
 }
 if(!row||!/^I-[A-Z0-9-]+$/.test(row.paypal_id))throw Error("registry");
 let s=await pp("GET","/v1/billing/subscriptions/"+row.paypal_id);
 if(s.custom_id!==user.id||s.plan_id!==row.plan_id||s.id!==row.paypal_id)return respond({...info,status:"REVIEW",message:"No se pudo verificar la titularidad de la suscripción."});
 if(action==="cancel"&&["ACTIVE","SUSPENDED","APPROVED"].includes(s.status)){await pp("POST","/v1/billing/subscriptions/"+s.id+"/cancel",{reason:"Cancelación solicitada por el titular de la cuenta"});s=await pp("GET","/v1/billing/subscriptions/"+s.id)}
 const billing=s.billing_info||{},last=billing.last_payment||{},next=billing.next_billing_time||null;
 await db("PATCH",filter,{status:s.status,checked_at:new Date().toISOString(),next_billing_at:next,last_payment_at:last.time||null,last_payment_amount:last.amount?.currency_code==="USD"?Number(last.amount.value):null});
 return respond({...info,status:s.status,nextBilling:next,lastPaymentAt:last.time||null,lastPaymentAmount:last.amount?.currency_code==="USD"?last.amount.value:null,approval:action==="start"&&s.status==="APPROVAL_PENDING"?row.approval_url:"",message:"Estado consultado directamente con PayPal.",checkedAt:new Date().toISOString()});
 }catch{return respond({status:"ERROR",message:"No se pudo verificar PayPal. Revisa la configuración o inténtalo de nuevo. No se ha confirmado ningún pago."})}
});