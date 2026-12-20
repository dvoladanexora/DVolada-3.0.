import RestaurantProfilePanel from './RestaurantProfilePanel.jsx';
import RestaurantNavigation from './RestaurantNavigation.jsx';
import CommunicationHub from './CommunicationHub.jsx';
import ControlReportBell from './ControlReportBell.jsx';
import AppFailureQueue from './AppFailureQueue.jsx';
import CustomerPinDialog from './CustomerPinDialog.jsx';
import AutoCourierOffer from './AutoCourierOffer.jsx';
import {dispatchable,orderPollDelay,visiblePoll} from './request-budget.js';
import {CourierEmailApplicationQueue} from './CourierEmailOnboarding.jsx';
import CourierWelcome from './CourierWelcome.jsx';
import RestaurantWelcome from './RestaurantWelcome.jsx';
import InstallWorkspace from './InstallWorkspace.jsx';
import {OrderTransfer,BankAccountForm,TransferQueue} from './BankTransfers.jsx';
import FinanceSummary from './FinanceSummary.jsx';
import {ManualCourier} from './CourierCommercial.jsx';
import {RestaurantApplicationQueue} from './RestaurantApplications.jsx';
import {RestaurantActivationForm} from './RestaurantActivation.jsx';
import RestaurantKitchenDisplay from '../RestaurantKitchenDisplay.jsx';
import {openKitchenTicket,reconcileKitchenOrders} from '../kitchen-operations.js';
import SlideConfirm from '../SlideConfirm.jsx';
import {playOrderChirp} from '../order-chirp.js';
import {ControlNavigation,ControlSubnavigation,ControlOverview,ControlWorkspace,CourierDirectory} from './ControlWorkspace.jsx';
import {CourierConsole,CourierApplication,CourierApplications} from './CourierWorkspace.jsx';
import {CustomerLocation,duringRoute} from './DeliveryTracking.jsx';
import {StaffSignIn,StaffSecret,ManageStaffAccess,SettlementPanel} from './RestaurantCommercial.jsx';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ShoppingBag,Store,Bike,ShieldCheck,ShoppingCart,History,Users,Home,LogOut,RefreshCw,WifiOff,ArrowRight,Package,CheckCircle2,Sun,Moon,UserRound,Settings,Bell,BellOff,List,LayoutGrid} from 'lucide-react';
import {createLiveApi,LiveApiError} from './live-api.js';
import './live.css';
import { enableQaPush, disableQaPush, hasQaPushPreference, QA_PUSH_PREFERENCE, androidPushShell } from './onesignal-push.js';
import {nativePushAvailable,hasNativePushPreference,enableNativePush,disableNativePush,refreshNativePush} from './native-push.js';
import {applyDvoladaTheme,isDarkTheme} from '../theme-policy.js';
import ClientAccess,{ClientCodes} from './ClientAccess.jsx';
import GoogleAdminSignIn from './GoogleAdminSignIn.jsx';
import {CustomerGoogleButton,PasswordAccess,AccountBiometrics} from './PublicAccountAccess.jsx';
import {SpotManager,RestaurantContract} from './CommercialControl.jsx';
import {FlashAdmin,FlashOffers} from './FlashCampaigns.jsx';
import RestaurantCash from './RestaurantCash.jsx';
import {RestaurantProfile,RestaurantStaff,ProductDetails} from './RestaurantSettings.jsx';
import ClientSupport from './ClientSupport.jsx';
import CatalogSearch from './CatalogSearch.jsx';
import FoodFeed from './FoodFeed.jsx';
import PublishFood from './PublishFood.jsx';
import {readCart,writeCart,updateQuantity} from './cart-draft.js';

const legacyQaView=['/pruebas','/pruebas/'].includes(window.location.pathname);
const legacyControlView=['/cuenta','/cuenta/'].includes(window.location.pathname)&&new URLSearchParams(window.location.search).get('panel')==='control';
const accountParams=new URLSearchParams(window.location.search);
const legacyCourierIntent=accountParams.get('intent')==='courier';
const legacyRestaurantIntent=accountParams.get('intent')==='restaurant'||(location.hostname==='dvolada-beta.dvoladanexora.workers.dev'&&accountParams.get('beta_rol')==='restaurant');
const apiOrigin=import.meta.env.VITE_DVOLADA_API_URL||window.location.origin;
const optionPrice=options=>(options||[]).reduce((total,option)=>total+option.price_minor,0);
const optionsFromReceipt=item=>{try{return JSON.parse(item.options_json||'[]')}catch{return []}};
const price=n=>'L '+(Number(n||0)/100).toLocaleString('es-HN',{minimumFractionDigits:2,maximumFractionDigits:2});
const orderLabel={Pendiente:'Pendiente',Aceptado:'Aceptado',Preparando:'Preparando',Listo:'Listo',
 Recogido:'Recogido','En camino':'En camino','En ubicación':'En ubicación',
 Entregado:'Entregado',Cancelado:'Cancelado',Rechazado:'Rechazado'};
const staffTransitions={Pendiente:['Aceptado','Rechazado'],Aceptado:['Preparando','Cancelado'],
 Preparando:['Listo','Cancelado']};

const auditLabels={restaurant_created:'Alta de negocio',restaurant_updated:'Cambio de negocio',
 membership_assigned:'Vinculación de personal',courier_enrolled:'Alta de repartidor'};
const newKey=()=>crypto.randomUUID();
function errorLabel(error){
 if(error?.name==='NotAllowedError')return 'No se completó la llave de acceso. Revisá que tu dispositivo tenga PIN, huella o desbloqueo configurado y volvé a intentarlo. Si cancelaste la ventana, podés abrirla otra vez.';
 if(error?.name==='InvalidStateError')return 'Esta llave ya está registrada. Probá Ingresar o Recuperar acceso con tu código.';
 if(error?.name==='SecurityError')return 'No se pudo utilizar la llave de acceso en esta dirección. Abrí Dvolada desde su enlace HTTPS autorizado.';
 if(error?.name==='AbortError')return 'Se canceló la operación. Podés intentarlo de nuevo.';
 if(!(error instanceof LiveApiError))return error?.message||'No fue posible completar la acción.';
 const lookup={
  PUBLIC_CREDENTIAL_INVALID:'Usuario, contraseña o código de recuperación incorrecto.',PUBLIC_PASSWORD_FORMAT:'La contraseña debe tener entre 12 y 128 caracteres.',PUBLIC_REAUTH_REQUIRED:'Por seguridad, cerrá sesión y volvé a ingresar para activar la huella.',
  SIN_CONEXION:'Sin conexión con el servidor. No se confirmó la operación; revisá el estado antes de intentar nuevamente.',
  ORDER_CHANGED:'Otro usuario modificó el pedido. Actualizá la lista antes de actuar.',
  SESSION_REQUIRED:'No hay una sesión válida. Iniciá sesión nuevamente.',
  SESSION_INVALID:'La sesión venció o fue revocada. Volvé a iniciar sesión.',
  SETTLEMENT_RULE_MISSING:'Falta una regla comercial vigente para una o más ventas del período.',
  SETTLEMENT_SHIFT_OPEN:'Cerrá las jornadas de caja incluidas en este período.',
  SETTLEMENT_OVERLAP:'El período se cruza con una liquidación existente.',
  SETTLEMENT_STATE:'Revisá el estado actual. La transición requiere un período con movimientos.',
  SETTLEMENT_ADJUSTMENT_INVALID:'El ajuste no corresponde a este período o excede el saldo del pedido.',
  SETTLEMENT_RULE_EXISTS:'Ya hay otra regla registrada con esa fecha de vigencia.',
  STAFF_CODE_INVALID:'El código es incorrecto, venció o fue revocado.',
  STAFF_ACTIVATION_REQUIRES_CLAIM:'El acceso requiere una invitación válida antes de activarse.',
  ROLE_FORBIDDEN:'Tu cuenta no tiene permiso para esta acción.',
  RESTAURANT_FORBIDDEN:'No tenés acceso a ese restaurante.',
  ORDER_CREATION_DISABLED:'Los pedidos reales siguen bloqueados hasta aprobar el lanzamiento.',
  RESTAURANT_NOT_ACCEPTING:'Este restaurante no acepta pedidos en este momento.',
  PRODUCT_UNAVAILABLE:'Cambió un producto o su precio. Volvé a revisar tu carrito.',
  CHECKOUT_TOTAL_CHANGED:'Cambió el precio del pedido. Actualizá el menú y revisá el total antes de confirmar.',
  CHECKOUT_NOT_FOUND:'Aún no encontramos una confirmación. Podés reintentar con los mismos datos.',
  IDEMPOTENCY_KEY_REUSED:'Verificá el pedido anterior antes de intentar una nueva compra.',
  OFFER_EXPIRED:'La oferta venció. Actualizá la lista de pedidos.',
  NO_COURIER_AVAILABLE:'No hay repartidores disponibles con espacio. Podés volver a intentar o asignar manualmente.',
  COURIER_UNAVAILABLE:'El repartidor ya no está disponible.',
  COURIER_INACTIVE:'Esta cuenta de repartidor está inactiva.',
  SPOT_FINANCIAL_HISTORY:'No se puede eliminar un anuncio con valor contratado. Pausalo para conservar su historial financiero.',
  COURIER_INVITE_UNAVAILABLE:'La invitación ya fue utilizada o la cuenta está inactiva.',
  LAUNCH_PRICING_FIXED:'El contrato de este negocio todavía usa las tarifas anteriores. Revisá sus condiciones antes de cambiar los cobros.',
  FINANCE_BALANCE_CHANGED:'El saldo cambió o el abono supera lo pendiente. Actualizá antes de registrar otro pago.',
  SPOT_USE_RECEIPT:'Registrá los abonos desde Pagos e historial.',
  CONTRACT_PARTIAL_LOCK:'Completá la cuota parcialmente abonada antes de modificar el contrato.',
  SPOT_PAYMENT_REDUCTION:'No se puede reducir un importe ya registrado como pagado sin una corrección auditada.',
  ADMIN_ACCOUNT_CHANGED:'La cuenta cambió o la acción está restringida. Actualizá la lista.',
  ADMIN_CLAIM_CHANGED:'El reclamo cambió, ya está resuelto o el responsable no puede atenderlo.',
  ADMIN_COUPON_EXISTS:'El código ya existe o el restaurante no admite cupones.',
  ADMIN_RATE_EXISTS:'Ya hay una regla para esa zona y vigencia o el restaurante no admite esa tarifa.',
  ADMIN_RATE_MISSING:'No existe una tarifa para la zona y fecha indicadas.',
  ADMIN_RATE_RETROACTIVE:'La vigencia no puede alterar períodos ya calculados.',
  COURIER_LIMIT:'Este repartidor ya tiene dos pedidos activos.',
  PIN_INVALID:'El PIN no coincide. Confirmalo con el cliente.',
  PIN_LOCKED:'Demasiados intentos. Se requiere intervención autorizada.',
  FIREBASE_IDENTITY_UNVERIFIED:'Verificá tu correo antes de ingresar.',
  FIREBASE_NOT_CONFIGURED:'Todavía no se configuró Firebase para Dvolada.',
  FLASH_UNAVAILABLE:'La promoción terminó, se agotó o dejó de aplicar. Revisá el carrito.',
  PROMOTIONS_EXCLUSIVE:'Elegí un cupón o una promoción Flash.',
  INVALID_FLASH_REWARD:'Elegí un regalo o un descuento.',
  INVALID_FLASH_CATALOG:'Revisá los productos elegidos para el restaurante.',
  INVALID_LOCATION:'Ingresá ambas coordenadas válidas o dejá las dos vacías.',
  INVALID_HOURS:'Revisá que cada cierre sea posterior a su apertura.',
  INVALID_PAYMENT_METHOD:'Elegí un método de pago habilitado.',
  INVALID_PHOTO:'Elegí una imagen JPG, PNG o WebP de hasta 120 KB.',
  SHIFT_ALREADY_OPEN:'Ya existe una jornada abierta en este negocio.',
  SHIFT_NOT_OPEN:'La jornada ya se cerró o pertenece a otro negocio.',
  SALE_NOT_ALLOWED:'La venta requiere un pedido entregado, jornada abierta y método habilitado.',
  SALE_ALREADY_RECORDED:'El pedido ya tiene una venta registrada.',
  STAFF_CHANGE_FORBIDDEN:'No se puede cambiar el rol o acceso de esa cuenta.',
  INVALID_COUPON:'Revisá el formato del cupón.',
  COUPON_UNAVAILABLE:'Cupón vencido, ya utilizado o ajeno a este restaurante.',
  PASSKEY_INVALID:'No pudimos verificar tu llave. Elegí la llave de tu cuenta de cliente; las llaves del Centro de Control no sirven para este ingreso.',
  TRANSFER_CANCELLATION_REQUIRES_REVIEW:'El pago quedó en revisión o confirmado. Coordiná con el restaurante antes de cancelar.',
  TRANSFER_NOT_CONFIRMED:'Confirmá la transferencia en Caja antes de aceptar este pedido.',
  PASSKEY_CHALLENGE_INVALID:'La solicitud venció o ya fue usada. Iniciá un intento nuevo.',
  PASSKEY_ALREADY_REGISTERED:'La llave elegida ya pertenece a otra cuenta.',
  CLIENT_CODE_INVALID:'La clave o el código no es válido.',
  CLIENT_CREDENTIAL_FORMAT:'Revisá el usuario y la contraseña.',
  CLIENT_LOGIN_UNAVAILABLE:'Ese usuario ya está en uso.',
  LOGIN_RATE_LIMITED:'Demasiados intentos de acceso. Intentá más tarde.'
 };
 return lookup[error.code]||error.code||'Error de conexión';
}
function Action({children,onClick,disabled=false,kind='primary'}){return <button type="button" className={'dvl-action '+kind} disabled={disabled} onClick={onClick}>{children}</button>}
function WaitOrError({message,warning=false}){return message?<div role={warning?'alert':'status'} className={'dvl-notice '+(warning?'warn':'')}>{message}</div>:null}
function OrderCard({order,children,kitchen=false}){
 return <article className="dvl-order"><div className="dvl-order-head"><strong>#{order.orderNumber||order.id?.slice(0,8)}</strong><span>{orderLabel[order.status]||order.status}</span></div>
 <div className="dvl-order-foot">{!kitchen&&<span>{price(order.totalMinor)}</span>}<span>Versión {order.version}</span><span>{order.deliveryMethod==='delivery'?'Envío':'Recoger'}</span></div>{children}</article>
}
const audienceShells={
 customer:{name:'Dvolada Cliente',description:'Accedé para hacer y seguir pedidos.',home:'/cliente/'},
 restaurant:{name:'Dvolada Restaurantes',description:'Ingresá con el acceso de tu restaurante.',home:'/restaurantes/'},
 courier:{name:'Dvolada Repartidores',description:'Ingresá para entregar pedidos o solicitar acceso.',home:'/repartidores/'}
};
const staffRoles=new Set(['owner','manager','kitchen','cashier']);
function scopedSession(me,audience){
 // UI boundary only. The original API still enforces permissions on every request.
 const role=me.user.role;
 const members=Array.isArray(me.restaurants)?me.restaurants:[];
 const staff=members.filter(item=>item?.restaurant_id&&staffRoles.has(item.staff_role));
 if(role==='platform_admin'||me.user.googleAdmin)return {scope:null,restaurants:[]};
 switch(audience){
  case 'restaurant':return me.user.sessionAudience==='restaurant'&&staff.length?{scope:'restaurant',restaurants:staff}:{scope:null,restaurants:[]};
  case 'courier':return {scope:role==='courier'?'courier':role==='customer'&&!members.length&&!me.user.privilegedPasskey?'courier-application':null,restaurants:[]};
  case 'customer':return {scope:role==='customer'&&!members.length&&!me.user.privilegedPasskey?'customer':null,restaurants:[]};
  default:return {scope:null,restaurants:[]};
 }
}
export default function LiveApp({CustomerHome,audience}){
 const audienceShell=Object.hasOwn(audienceShells,audience)?audienceShells[audience]:null;
 const qaView=!audienceShell&&legacyQaView;
 const controlView=!audienceShell&&legacyControlView;
 const courierIntent=!audienceShell&&legacyCourierIntent;
 const restaurantIntent=audience==='restaurant'||(!audienceShell&&legacyRestaurantIntent);
 const [customerSection]=useState(()=>['#carrito','#mis-pedidos'].includes(window.location.hash)?window.location.hash.slice(1):null);
 const sessionRef=useRef(null),alive=useRef(true),checkoutInFlight=useRef(false),menuRequest=useRef(0);
 const [pushConfig,setPushConfig]=useState(null),[pushEnabled,setPushEnabled]=useState(false);
 const [commercial,setCommercial]=useState(false),[staffCredential,setStaffCredential]=useState(null);
 const [accountEnabled,setAccountEnabled]=useState(false),[accessReady,setAccessReady]=useState(false);
 const [tracking,setTracking]=useState(false);
 const [publicAuth,setPublicAuth]=useState(false),[googleCustomer,setGoogleCustomer]=useState(false);
 const [newCodes,setNewCodes]=useState(null),[support,setSupport]=useState(null);
 const [flashEnabled,setFlashEnabled]=useState(false),[flashOffers,setFlashOffers]=useState([]),[flashSelection,setFlashSelection]=useState(null);
 const [favoriteIds,setFavoriteIds]=useState([]),[onlyFavorites,setOnlyFavorites]=useState(false);
 const [session,setSession]=useState(null),[accessCode,setAccessCode]=useState('');
 const pushOwner=audienceShell&&['customer','restaurant','courier'].includes(audience)&&session?.user?.id?audience+':'+session.user.id:null;
 const pushOwnerRef=useRef(null);
 pushOwnerRef.current=pushOwner;
 useEffect(()=>{
  const read=()=>setPushEnabled(nativePushAvailable()?hasNativePushPreference(pushOwner):Boolean(pushConfig?.enabled&&hasQaPushPreference(pushOwner,pushConfig)));
  const changed=event=>{if(event.key===QA_PUSH_PREFERENCE||event.key===null)read()};
  read();window.addEventListener('storage',changed);window.addEventListener('focus',read);
  return()=>{window.removeEventListener('storage',changed);window.removeEventListener('focus',read)};
 },[pushOwner,pushConfig]);
 const [status,setStatus]=useState(''),[error,setError]=useState(''),[refreshWarning,setRefreshWarning]=useState('');
 const [scope,setScope]=useState(audienceShell?null:'customer'),[restaurants,setRestaurants]=useState([]),[products,setProducts]=useState([]);
 const [shoppingRestaurant,setShoppingRestaurant]=useState(''),[cart,setCart]=useState([]),[catalogTerm,setCatalogTerm]=useState('');
 const [catalogView,setCatalogView]=useState('food');
 const [optionsByProduct,setOptionsByProduct]=useState({}),[appliedCoupon,setAppliedCoupon]=useState(null),[couponText,setCouponText]=useState('');
 const [pendingKey,setPendingKey]=useState(null),[replaceCart,setReplaceCart]=useState(null);
 const [cartRestaurantId,setCartRestaurantId]=useState('');
 const [restaurantTab,setRestaurantTab]=useState('active'),[historyCursor,setHistoryCursor]=useState(null),[nextHistory,setNextHistory]=useState(null);
 const [orderNote,setOrderNote]=useState(''),[printReceipt,setPrintReceipt]=useState(false);
 const [phone,setPhone]=useState('');
 const [destination,setDestination]=useState(null);
 const [deliveryAddress,setDeliveryAddress]=useState(''),[deliveryMethod,setDeliveryMethod]=useState('delivery');
 const [orders,setOrders]=useState([]),[selectedRestaurantId,setSelectedRestaurantId]=useState('');
 const [orderDetail,setOrderDetail]=useState(null);
 const [couriers,setCouriers]=useState([]),[courierChoice,setCourierChoice]=useState({});
 const [manageProducts,setManageProducts]=useState([]);
 const [editPrices,setEditPrices]=useState({}),[restaurantCapabilities,setRestaurantCapabilities]=useState(null);
 const [newRestaurantName,setNewRestaurantName]=useState(''),[newRestaurantPlan,setNewRestaurantPlan]=useState('ONLINE');
 const [controlSection,setControlSection]=useState('summary');
 const [controlReport,setControlReport]=useState(null);
 const [courierEmailOnboarding,setCourierEmailOnboarding]=useState(false);
 const [adminBusinessSearch,setAdminBusinessSearch]=useState(''),[adminCreateOpen,setAdminCreateOpen]=useState(false);
 const [adminCreatedBusiness,setAdminCreatedBusiness]=useState(null);
 const [adminSelectedId,setAdminSelectedId]=useState(''),[adminMemberId,setAdminMemberId]=useState(''),[adminStaffRole,setAdminStaffRole]=useState('owner');
 const [adminCourierId,setAdminCourierId]=useState('');
 const [adminFee,setAdminFee]=useState(''),[audit,setAudit]=useState(null);
 const [selectedPin,setSelectedPin]=useState(null),[courierProfile,setCourierProfile]=useState(null),[availableOrders,setAvailableOrders]=useState([]);
 const [adminStats,setAdminStats]=useState(null),[adminRestaurants,setAdminRestaurants]=useState([]);
 const [busy,setBusy]=useState(false),[offline,setOffline]=useState(!navigator.onLine);
 const [theme,setTheme]=useState(()=>{try{return JSON.parse(localStorage.getItem('dv_theme'))||(audience==='restaurant'?'system':'light')}catch{return 'system'}});
 const [systemDark,setSystemDark]=useState(()=>window.matchMedia('(prefers-color-scheme: dark)').matches);
 const [restOrderLayout,setRestOrderLayout]=useState('list');
 const restaurantAccountMenu=useRef(null);
 useEffect(()=>{
  if(audience!=='restaurant')return;
  const close=e=>{const menu=restaurantAccountMenu.current;if(menu?.open&&!menu.contains(e.target))menu.open=false};
  const escape=e=>{const menu=restaurantAccountMenu.current;if(e.key==='Escape'&&menu?.open){menu.open=false;menu.querySelector('summary')?.focus()}};
  document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape)};
 },[audience]);
 useEffect(()=>{
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  const update=()=>{setSystemDark(media.matches);applyDvoladaTheme({root:document.documentElement,
   themeColorMeta:document.querySelector('meta[name="theme-color"]'),
   theme,internalPreview:false,prefersDark:media.matches,hour:new Date().getHours()});};
  update();
  media.addEventListener?.('change',update);
  try{localStorage.setItem('dv_theme',JSON.stringify(theme))}catch{}
  return()=>media.removeEventListener?.('change',update);
 },[theme]);
 const configured=Boolean(apiOrigin);
 const api=useMemo(()=>{
  if(!configured)return null;
  try{return createLiveApi({baseUrl:apiOrigin,getSessionToken:()=>sessionRef.current?.sessionToken,
   getClientAccount:()=>sessionRef.current?.clientAccount,controlAccess:controlView,restaurantAccess:audience==='restaurant'})}
  catch{return null}
 },[configured,controlView,audience]);

 const endLocalSession=useCallback(()=>{
  pushOwnerRef.current=null;
  sessionRef.current=null;menuRequest.current++;
  setNewCodes(null);setSupport(null);setFlashOffers([]);setFlashSelection(null);setFavoriteIds([]);setOnlyFavorites(false);
  setSession(null);setScope(audienceShell?null:'customer');setSelectedRestaurantId('');
  setOrders([]);setOrderDetail(null);setPrintReceipt(false);setRestaurantTab('active');setHistoryCursor(null);setNextHistory(null);setManageProducts([]);setRestaurantCapabilities(null);
  setCouriers([]);setCourierChoice({});setAdminStats(null);setAdminRestaurants([]);
  setControlSection('summary');setControlReport(null);setAdminBusinessSearch('');setAdminCreateOpen(false);setAdminFee('');setAdminSelectedId('');setAdminCourierId('');setAdminMemberId('');setAudit(null);
  setNewRestaurantName('');setNewRestaurantPlan('ONLINE');setAdminStaffRole('owner');
  setEditPrices({});
  setCart([]);setCartRestaurantId('');setShoppingRestaurant('');setProducts([]);setCatalogTerm('');
  setOptionsByProduct({});setAppliedCoupon(null);setCouponText('');
  setPendingKey(null);setReplaceCart(null);setDeliveryMethod('delivery');
  setSelectedPin(null);setCourierProfile(null);setAvailableOrders([]);setPhone('');setDeliveryAddress('');setDestination(null);setOrderNote('');
  setStaffCredential(null);setPushEnabled(false);setRefreshWarning('');setStatus('');
 },[audienceShell]);
 const openSession=useCallback((me,clientAccount=false)=>{
  if(clientAccount)sessionRef.current={clientAccount:me.user.id};
  const selected=audienceShell?scopedSession(me,audience):null;
  const visible=selected?{...me,restaurants:selected.restaurants}:me;
  const first=visible.restaurants?.[0]?.restaurant_id||'';
  const next=selected?selected.scope:me.user.role==='platform_admin'?'admin':me.user.role==='courier'?'courier':first?'restaurant':'customer';
  setSelectedRestaurantId(first);
  setScope(next);
  if(next==='customer'){
   const draft=readCart(me.user.id);
   setCart(draft.items);setCartRestaurantId(draft.restaurantId);setPendingKey(draft.pendingKey);setAppliedCoupon(draft.coupon||null);setCouponText(draft.coupon?.code||'');setFlashSelection(draft.flash||null);
  }
  setSession(visible);
 },[audience,audienceShell]);
 useEffect(()=>{
  if(!api||offline||accessReady)return;
  let active=true;
  async function restore(){
   try{
    const config=await api.clientAccess();
    if(!active)return;
    setCourierEmailOnboarding(config.courierEmailOnboarding===true);setAccountEnabled(config.enabled);setCommercial(Boolean(config.commercial));setPublicAuth(Boolean(config.publicAuth));setGoogleCustomer(Boolean(config.googleCustomer));setTracking(config.orderTracking===true);
    if(config.enabled||controlView||audience==='restaurant'){
     const me=await api.me(true);
     if(controlView&&!me.user.googleAdmin)return;
     if(active&&!sessionRef.current)openSession(me,true);
    }
   }catch(error){
    if(active&&error.status!==401)setError(errorLabel(error));
   }finally{if(active)setAccessReady(true)}
  }
  restore();
  return()=>{active=false};
 },[api,offline,accessReady,openSession,controlView,audience]);
 const handleSessionError=useCallback(error=>{
  if(!(error instanceof LiveApiError)||error.status!==401)return false;
  endLocalSession();
  setError('La sesión venció. Iniciá sesión nuevamente.');
  if(pushConfig?.enabled)disableQaPush(pushConfig,pushOwner).catch(()=>{});
  if(!controlView&&nativePushAvailable())disableNativePush().catch(()=>{});
  return true;
 },[endLocalSession,pushConfig,pushOwner,controlView]);

 const panelRef=useRef(null),latestRead=useRef(0);
 if(panelRef.current?.scope!==scope||panelRef.current?.restaurantId!==selectedRestaurantId){
  panelRef.current={scope,restaurantId:selectedRestaurantId};
 }

 const pollingBusy=useRef(false),pollDelay=useRef(15000),poller=useRef(null);
 pollingBusy.current=busy;
 const interval=orderPollDelay({role:scope,orders,profile:courierProfile,tab:restaurantTab,
  staffRole:session?.restaurants?.find(r=>r.restaurant_id===selectedRestaurantId)?.staff_role});
 pollDelay.current=interval;
 const load=useCallback(async (view=scope,restaurantId=selectedRestaurantId,poll=false)=>{
  const activeSession=sessionRef.current;
  if(!api||!activeSession||!navigator.onLine)return;
  const panel=panelRef.current;
  const request=++latestRead.current;
  const canApply=()=>alive.current&&sessionRef.current===activeSession&&panelRef.current===panel&&latestRead.current===request;
  if(view==='customer'){const result=await api.customerOrders();if(canApply())setOrders(result.orders||[])}
  if(view==='restaurant'&&restaurantId){
   const assignment=session?.restaurants?.find(item=>item.restaurant_id===restaurantId)?.staff_role;
   const manages=['owner','manager'].includes(assignment);
   const board=assignment==='cashier'||restaurantTab==='cash'?'unrecorded':restaurantTab==='history'?'history':restaurantTab==='kitchen'?'kitchen':'active';
   const showsOrders=assignment==='cashier'||assignment==='kitchen'||['active','cash','kitchen','history'].includes(restaurantTab);
   const [result,menu,capabilities]=await Promise.all([
    showsOrders?api.restaurantOrders(restaurantId,board==='history'&&restaurantTab==='history'?historyCursor:undefined,board):null,
    manages&&!poll&&restaurantTab==='menu'?api.restaurantProducts(restaurantId):null,
    !poll?api.restaurantCapabilities(restaurantId):null
   ]);
   if(canApply()){
    if(result){const incoming=result.orders||[];setOrders(previous=>board==='kitchen'?reconcileKitchenOrders(previous,incoming):incoming);setNextHistory(result.nextCursor||null)}
    if(menu)setManageProducts(menu.products||[]);
    if(capabilities)setRestaurantCapabilities(capabilities);
   }
   if(manages&&board==='active'&&result?.orders?.some(dispatchable)&&canApply()){
    const eligible=await api.eligibleCouriers(restaurantId);
    if(canApply())setCouriers(eligible.couriers||[]);
   }
  }
  if(view==='courier'){const r=await api.courierOrders();if(canApply()){setOrders(r.orders||[]);setCourierProfile(r.profile);setAvailableOrders(r.available||[])}}
  if(view==='admin'){
   const [overview,managed]=await Promise.all([api.adminOverview(),poll?null:api.adminRestaurants()]);
   if(canApply()){setAdminStats(overview);if(managed)setAdminRestaurants(managed.restaurants||[])}
  }
 },[api,scope,selectedRestaurantId,session,restaurantTab,historyCursor]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 const androidAlerts=androidPushShell();
 useEffect(()=>{
  if(!pushOwner||!nativePushAvailable())return;
  let active=true;
  const refresh=()=>refreshNativePush(()=>api.pushIdentity(pushOwner.split(':')[0]),pushOwner,()=>active&&pushOwnerRef.current===pushOwner).catch(error=>{
   if(error.status===401){disableNativePush().catch(()=>{});setPushEnabled(false);}
  });
  const stop=visiblePoll({task:refresh,delay:()=>240000,minResumeMs:60000});
  return()=>{active=false;stop()};
 },[pushOwner,api]);
 const pushActions=!pushOwner?null:nativePushAvailable()?<>
  <Action kind="secondary" disabled={busy||offline} onClick={()=>setQaPush(!pushEnabled)}>{pushEnabled?'Desactivar notificaciones':'Activar notificaciones de Android'}</Action>
  <small className="dvl-muted">Avisos push de pedidos para esta cuenta. La recepción debe comprobarse en el teléfono.</small>
 </>:androidAlerts==='settings'?<>
  <a className="dvl-action secondary" href="dvolada-native:notification-settings">Permiso y prueba de Android</a>
  <small className="dvl-muted">Prueba local del teléfono. Los avisos de pedidos aún no están activados en Android.</small>
 </>:androidAlerts==='upgrade'?<small className="dvl-muted">Notificaciones de Android: disponible en una próxima APK.</small>
  :pushConfig?.enabled?<Action kind="secondary" disabled={busy||offline} onClick={()=>setQaPush(!pushEnabled)}>{pushEnabled?'Desactivar notificaciones':'Activar notificaciones'}</Action>:null;
 const cartAccount=session&&(audienceShell?scope==='customer':session.user?.role==='customer'&&!session.restaurants?.length)?session.user.id:null;
 useEffect(()=>{
  if(cartAccount)writeCart(cartAccount,{restaurantId:cartRestaurantId,items:cart,pendingKey,coupon:appliedCoupon,flash:flashSelection});
 },[cartAccount,cartRestaurantId,cart,pendingKey,appliedCoupon,flashSelection]);
 useEffect(()=>{
  const on=()=>setOffline(false),off=()=>setOffline(true);
  window.addEventListener('online',on);window.addEventListener('offline',off);
  return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off)}
 },[]);
 useEffect(()=>{
  if(!api||offline)return;
  let stopped=false;
  if(!controlView)fetch('/push-config',{cache:'no-store'}).then(r=>r.ok?r.json():null)
   .then(config=>{if(!stopped)setPushConfig(config)}).catch(()=>{});
  if(!audienceShell||audience==='customer')api.publicFlash().then(result=>{if(!stopped)setFlashEnabled(result.enabled)}).catch(()=>{});
  if(!controlView&&(!audienceShell||audience==='customer'))api.restaurants().then(r=>{if(!stopped)setRestaurants(r.restaurants||[])}).catch(()=>{});
  return()=>{stopped=true};
 },[api,offline,audience,audienceShell,controlView]);
 useEffect(()=>{
  if(!session||!api||offline||(audienceShell&&!['customer','restaurant','courier'].includes(scope)))return;
  let live=true;
  const stop=visiblePoll({delay:()=>pollDelay.current,task:async poll=>{
   if(!live||(poll&&pollingBusy.current))return;
   try{await load(scope,selectedRestaurantId,poll)}
   catch(error){if(live&&!handleSessionError(error))setError(errorLabel(error))}
  }});
  poller.current=stop;
  return()=>{live=false;stop();if(poller.current===stop)poller.current=null};
 },[session,api,scope,selectedRestaurantId,load,offline,handleSessionError,audienceShell]);
 useEffect(()=>{poller.current?.rearm()},[interval]);

 useEffect(()=>{
  if(!cartAccount||offline)return;
  let active=true;
  api.favorites().then(data=>{if(active)setFavoriteIds(data.ids)})
   .catch(error=>{if(active&&!handleSessionError(error))setError(errorLabel(error))});
  return()=>{active=false};
 },[api,cartAccount,offline,handleSessionError]);

 useEffect(()=>{
  if(!cartAccount||offline||!flashEnabled)return;
  let active=true;
  const refresh=()=>api.customerFlash().then(data=>{if(active)setFlashOffers(data.campaigns)})
   .catch(error=>{if(active&&error.status===401)handleSessionError(error)});
  const stop=visiblePoll({task:refresh,delay:()=>30000});
  return()=>{active=false;stop()};
 },[api,cartAccount,offline,flashEnabled,handleSessionError]);
 async function toggleFavorite(id){
  const result=await run(()=>api.setFavorite(id,!favoriteIds.includes(id)),{refresh:false});
  if(result)setFavoriteIds(ids=>result.favorite?[...new Set([...ids,id])]:ids.filter(item=>item!==id));
 }
 async function authenticateStaff(mode,code){
  if(busy||offline||!accessReady)return;
  setBusy(true);setError('');
  try{
   const result=await api.staffAuthenticate(mode,code);
   if(result.credential)setStaffCredential(result.credential);
   openSession(await api.me(true),true);
  }catch(error){setError(errorLabel(error))}
  finally{setBusy(false)}
 }
 async function authenticateRestaurant(mode,body){
  await api.restaurantPassword(mode,body);
  let me;
  try{me=await api.me(true)}
  catch(error){if(mode==='activate'&&error.status===401)return 'activated';throw error}
  if(scopedSession(me,'restaurant').scope!=='restaurant'){
   if(mode==='activate')return 'activated';
   throw new LiveApiError('ROLE_FORBIDDEN',403);
  }
  setError('');setStatus('');openSession(me,true);
 }
 async function authenticatePassword(mode,body){
  if(busy||offline||!accessReady)return;setBusy(true);setError('');try{const codes=await api.clientPassword(mode,body);if(codes.recovery)setNewCodes(codes);openSession(await api.me(true),true)}catch(error){setError(errorLabel(error))}finally{setBusy(false)}
 }
 async function authenticateClient(mode,body){
  if(busy||offline||!accessReady)return;
  setBusy(true);setError('');
  try{
   if(!window.PublicKeyCredential)throw new Error('Este navegador no admite llaves de acceso. Usá un navegador compatible.');
   const {startAuthentication,startRegistration}=await import('@simplewebauthn/browser');
   const {id,options}=await api.clientAuthenticate(mode,'begin',body);
   const response=mode==='login'?await startAuthentication({optionsJSON:options}):await startRegistration({optionsJSON:options});
   const codes=await api.clientAuthenticate(mode,'finish',{id,response});
   if(codes.recovery)setNewCodes(codes);
   const me=await api.me(true);
   openSession(me,true);
  }catch(error){setError(errorLabel(error))}
  finally{setBusy(false)}
 }
 async function run(fn,{refresh=true}={}){
  if(busy||offline)return;
  setBusy(true);setError('');setRefreshWarning('');
  try{
   const result=await fn();
   if(refresh){
    try{await load(scope,selectedRestaurantId)}
    catch(error){if(!handleSessionError(error))setRefreshWarning('El cambio se guardó. Tocá Actualizar para volver a cargar los datos.')}
   }
   return result;
  }
  catch(e){if(!handleSessionError(e)){setError(errorLabel(e));if(e instanceof LiveApiError&&e.status===409){load(scope,selectedRestaurantId).catch(()=>{})}}}
  finally{if(alive.current)setBusy(false)}
 }
 async function signIn(event){
  event.preventDefault();
  const token=accessCode.trim();
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)||busy||offline)return;
  setBusy(true);
  setError('');
  try{
   sessionRef.current={sessionToken:token};
   const me=await api.me();
   openSession(me);
  }catch(error){
   sessionRef.current=null;
   setError(errorLabel(error));
  }finally{
   setAccessCode('');
   setBusy(false);
  }
 }
 async function setQaPush(enabled){
  if(busy||offline||!pushOwner)return;
  const owner=pushOwner;
  setBusy(true);setError('');
  try{
   if(nativePushAvailable()){
    if(!enabled){await disableNativePush();setPushEnabled(false);setStatus('Notificaciones desactivadas en esta app.');}
    else{
     const result=await enableNativePush(()=>api.pushIdentity(owner.split(':')[0]),owner,()=>pushOwnerRef.current===owner);
     setPushEnabled(['enabled','pending'].includes(result.status));
     setStatus({enabled:'Avisos activados para tu cuenta. Falta comprobar la recepción en el teléfono.',pending:'Permiso activo; Android está registrando este teléfono.',blocked:'Android no tiene permiso de notificaciones. Revisá los ajustes de la app.','session-changed':'Tu sesión cambió. Volvé a activar los avisos.'}[result.status]);
    }
   }else if(!enabled){
    await disableQaPush(pushConfig,owner);
    setPushEnabled(false);setStatus('Notificaciones desactivadas en este navegador.');
   }else{
    const result=await enableQaPush(pushConfig,()=>api.pushIdentity(),owner,()=>pushOwnerRef.current===owner);
    setPushEnabled(result.status==='enabled');
    setStatus({
     enabled:'Notificaciones activadas para tu cuenta.',
     pending:'Suscripción pendiente. Revisá el permiso del navegador.',
     blocked:'Permiso de notificaciones denegado en el navegador.',
     unsupported:'Este navegador no admite notificaciones.',
     'install-ios':'En iPhone, elegí Compartir → Añadir a pantalla de inicio y activá los avisos desde esa app.',
     'session-changed':'Tu sesión cambió. Volvé a activar las notificaciones si las necesitás.',
    }[result.status]||'Notificaciones aún no configuradas.');
   }
  }catch(e){setError(errorLabel(e))}
  finally{setBusy(false)}
 }
 async function logout(everywhere=false){
  const owner=pushOwner;pushOwnerRef.current=null;
  setBusy(true);
  try{
   let pushFailure=false;
   if(pushOwner&&nativePushAvailable()){
    // Do not end the authenticated session until Android acknowledges opt-out.
    await disableNativePush();setPushEnabled(false);
   }
   if(pushConfig?.enabled){
    try{await disableQaPush(pushConfig,owner)}catch{pushFailure=true}
    setPushEnabled(false);
   }
   if(sessionRef.current)await (everywhere?api.revokeAccessSessions():api.logout());
   const customer=session?.user.role==='customer'&&!session.restaurants?.length&&!controlView&&!qaView;
   endLocalSession();
   if(customer&&(!audienceShell||audience==='customer')){window.location.replace(audienceShell?.home||'/');return}
   if(pushFailure)setStatus('Sesión cerrada. Revisá el permiso de notificaciones de este sitio en el navegador.');
  }catch(e){if(!handleSessionError(e))setError(errorLabel(e))}
  finally{setBusy(false)}
 }
 async function viewProducts(restaurantId){
  setError('');
  const request=++menuRequest.current;
  try{
   const r=await api.products(restaurantId);
   if(request!==menuRequest.current)return;
   setShoppingRestaurant(restaurantId);
   setProducts(r.products||[]);
   setRestaurants(current=>current.some(item=>item.id===restaurantId)
    ?current.map(item=>item.id===restaurantId?r.restaurant:item):[...current,r.restaurant]);
   if(cartRestaurantId===restaurantId&&!pendingKey){
    const latest=new Map(r.products.map(product=>[product.id,product]));
    setCart(current=>current.filter(item=>latest.has(item.productId)).map(item=>{
     const product=latest.get(item.productId);
     const options=(item.options||[]).map(old=>product.options?.find(option=>option.id===old.id)).filter(Boolean);
     if(options.length!==(item.options||[]).length)return item;
     return {...item,name:product.name,options,priceMinor:product.price_minor+optionPrice(options)};
    }));
   }
  }catch(e){if(request===menuRequest.current)setError(errorLabel(e))}
 }
 function putCart(restaurantId,items){
  if(cart.length&&cartRestaurantId!==restaurantId){
   setReplaceCart({restaurantId,items});return;
  }
  if(restaurantId!==cartRestaurantId){setAppliedCoupon(null);setCouponText('');setFlashSelection(null)}
  setCartRestaurantId(restaurantId);setCart(items);
 }
 function addProduct(p){
  if(pendingKey)return;
  const current=cartRestaurantId===shoppingRestaurant?cart:[];
  const selected=optionsByProduct[p.id]||[];
  const existing=current.find(item=>item.productId===p.id);
  const options=existing?.options||(existing?[]:(p.options||[]).filter(option=>selected.includes(option.id)));
  putCart(shoppingRestaurant,updateQuantity(current,{productId:p.id,name:p.name,options,
   priceMinor:p.price_minor+optionPrice(options)},1));
 }
 function removeProduct(id){
  if(!pendingKey)setCart(current=>{
   const product=current.find(item=>item.productId===id);
   return product?updateQuantity(current,product,-1):current;
  });
 }
 function confirmCheckout(result){
  if(!sessionRef.current)return;
  writeCart(cartAccount,{items:[]});
  setAppliedCoupon(null);setCouponText('');setFlashSelection(null);setPendingKey(null);setCart([]);setCartRestaurantId('');setProducts([]);setShoppingRestaurant('');
  setOrderNote('');setDestination(null);setSelectedPin(null);
  setStatus(qaView?'Pedido de prueba confirmado.':'Pedido confirmado.');
  load().catch(e=>{if(!handleSessionError(e))setRefreshWarning('Actualizá la lista para ver el pedido.')});
 }
 async function checkout(){
  if(!cartRestaurantId||!cart.length||!cartAccount||checkoutInFlight.current||busy||offline||!restaurant)return;
  if(flashSelection&&!activeFlash)return setError('Revisá la promoción Flash antes de confirmar.');
  if(deliveryMethod==='delivery'&&!destination&&deliveryAddress.trim().length<8)return setError('Ingresá una dirección o confirmá un pin para la entrega.');
  if(!/^[0-9]{8}$/.test(phone))return setError('Ingresá los ocho dígitos del teléfono.');
  const key=pendingKey||newKey();
  checkoutInFlight.current=true;
  writeCart(cartAccount,{restaurantId:cartRestaurantId,items:cart,pendingKey:key,coupon:appliedCoupon,flash:flashSelection});
  setPendingKey(key);
  const intent={restaurantId:cartRestaurantId,deliveryMethod,deliveryAddress,phone:'+504'+phone,
   ...(deliveryMethod==='delivery'&&destination?{deliveryDestination:destination}:{}),
   expectedTotalMinor:subtotal+fee-discount,
   ...(orderNote.trim()?{note:orderNote.trim()}:{}),
   ...(appliedCoupon?{coupon:appliedCoupon.code}:{}),
   ...(activeFlash?{flashId:activeFlash.id}:{}),
   items:cart.map(({productId,quantity,options})=>({productId,quantity,...(options?.length?{optionIds:options.map(option=>option.id)}:{})}))};
  try{
   const result=await run(async()=>{
    try{return await api.createOrder(intent,key)}
    catch(error){
     if(!pendingKey&&error instanceof LiveApiError&&([400,403,422].includes(error.status)||
        ['RESTAURANT_NOT_ACCEPTING','PRODUCT_UNAVAILABLE','CHECKOUT_TOTAL_CHANGED','COUPON_UNAVAILABLE','FLASH_UNAVAILABLE'].includes(error.code))){
      setPendingKey(null);
     }
     throw error;
    }
   },{refresh:false});
   if(!result||!sessionRef.current)return false;
   confirmCheckout(result);
   try{if(JSON.parse(localStorage.getItem('dv_local_profile')||'{}').sound!==false)playOrderChirp()}catch{}
   return true;
  }finally{checkoutInFlight.current=false}
 }
 async function recoverCheckout(){
  const result=await run(()=>api.checkoutStatus(pendingKey),{refresh:false});
  if(result){confirmCheckout(result);return true}return false;
 }
 async function reorder(order){
  if(pendingKey)return false;
  return run(async()=>{
   const [receipt,menu]=await Promise.all([api.customerOrder(order.id),api.products(order.restaurantId)]);
   const available=new Map(menu.products.map(product=>[product.id,product]));
   const items=receipt.order.items.filter(item=>available.has(item.product_id)).map(item=>{
    const product=available.get(item.product_id);
    const requested=optionsFromReceipt(item);
    const options=requested.map(old=>product.options?.find(option=>option.id===old.id)).filter(Boolean);
    if(options.length!==requested.length)return null;
    return {productId:product.id,name:product.name,options,priceMinor:product.price_minor+optionPrice(options),quantity:item.quantity};
   }).filter(Boolean);
   if(!items.length)throw new Error('Los productos de este pedido ya no están disponibles.');
   if(cart.length)setReplaceCart({restaurantId:order.restaurantId,items});
   else putCart(order.restaurantId,items);
   setStatus(items.length===receipt.order.items.length?'Revisá los precios actuales antes de hacer tu pedido.'
    :'Algunos productos ya no están disponibles. Revisá el carrito antes de continuar.');
   return true;
  },{refresh:false});
 }
 async function showCustomerOrder(order){
  return run(async()=>{
   const data=await api.customerOrder(order.id);
   setSelectedPin({id:order.id,status:data.order.status,receipt:data.order});
  },{refresh:false})
 }
 async function showRestaurantOrder(order){
  return run(async()=>{
   const result=await api.restaurantOrder(selectedRestaurantId,order.id);
   setOrderDetail({restaurantId:selectedRestaurantId,orderId:order.id,orderNumber:result.order.orderNumber,
    items:result.order.items,note:result.order.note,receipt:result.order});
   setPrintReceipt(false);
  },{refresh:false});
 }
 async function action(fn){const result=await run(fn);if(result)setStatus('Cambio confirmado en el servidor.');return result}
 const userRole=session?.user?.role;
 const availableScopes=[
  ...(userRole==='customer'&&!session?.restaurants?.length?['customer']:[]),
  ...(session?.restaurants?.length?['restaurant']:[]),
  ...(userRole==='courier'?['courier']:[]),
  ...(userRole==='platform_admin'?['admin']:[])
 ];
 const roles={customer:'Cliente',restaurant:'Restaurante',courier:'Repartidor',admin:'Centro de Control'};
 const selectedBusiness=session?.restaurants?.find(x=>x.restaurant_id===selectedRestaurantId);
 const subtotal=cart.reduce((sum,p)=>sum+p.priceMinor*p.quantity,0);
 const restaurant=restaurants.find(r=>r.id===cartRestaurantId);
 const eligibleFlash=flashOffers.filter(item=>item.restaurantId===cartRestaurantId&&
  (!item.productId||cart.some(line=>line.productId===item.productId)));
 const availableSelection=eligibleFlash.find(item=>item.id===flashSelection?.id);
 const activeFlash=pendingKey?flashSelection:availableSelection;
 const eligibleSubtotal=activeFlash?.productId?cart.filter(line=>line.productId===activeFlash.productId)
  .reduce((sum,line)=>sum+line.priceMinor*line.quantity,0):subtotal;
 const discount=activeFlash?Math.min(eligibleSubtotal,activeFlash.discountMinor):Math.min(subtotal,appliedCoupon?.discountMinor||0);
 const fee=deliveryMethod==='delivery'?restaurant?.delivery_fee_minor??0:0;
 const canManage=['owner','manager'].includes(selectedBusiness?.staff_role);
 const kitchenRole=selectedBusiness?.staff_role==='kitchen';
 const cashRole=selectedBusiness?.staff_role==='cashier';
 const restaurantSettingsOpen=audience==='restaurant'&&restaurantTab==='settings';
 const kitchenView=!restaurantSettingsOpen&&(kitchenRole||(canManage&&restaurantTab==='kitchen'));
 const boardOrders=orders;
 const kitchenOrders=useMemo(()=>kitchenView?orders.map(order=>({...order,kind:'food',placeId:selectedRestaurantId,orderNo:order.orderNumber,
  delivery:order.deliveryMethod,createdAt:order.createdAt*1000,acceptedAt:order.stageAt*1000,preparingAt:order.stageAt*1000,
  readyAt:order.stageAt*1000,notes:[order.note,order.flashGiftName&&('Regalo: '+order.flashGiftName)].filter(Boolean).join(' · ')})):[],[orders,kitchenView,selectedRestaurantId]);
 const kitchenActions=useRef(null);
 kitchenActions.current={
  change:(order,next)=>action(()=>api.restaurantStatus(selectedRestaurantId,order,next,newKey())),
  print:order=>{if(!openKitchenTicket(order,selectedBusiness?.name))setError('Permití abrir la comanda para imprimirla.')},
  detail:showRestaurantOrder
 };
 const kitchenChange=useCallback((...args)=>kitchenActions.current.change(...args),[]);
 const kitchenPrint=useCallback((...args)=>kitchenActions.current.print(...args),[]);
 const kitchenDetail=useCallback((...args)=>kitchenActions.current.detail(...args),[]);
 const setBoard=tab=>{setRestaurantTab(tab);setHistoryCursor(null);setNextHistory(null);setOrderDetail(null);setSupport(null);setOrders([])};
 const formattedUserId=session?.user?.id||'';
 const adminMode=Boolean(session&&scope==='admin');
 const workspace=Boolean(session&&(!audienceShell||scope===audience));
 const restaurantShell=workspace&&audience==='restaurant'&&scope==='restaurant';
 const darkRestaurant=isDarkTheme(theme,{prefersDark:systemDark,hour:new Date().getHours()});
 const applicant=Boolean(session&&audience==='courier'&&scope==='courier-application');
 useEffect(()=>{
  if(!adminMode)return;
  const link=new URL(location.href);
  if(link.searchParams.get('notice')!=='app-report')return;
  const id=link.searchParams.get('report');
  setControlReport(id&&/^[0-9a-f-]{36}$/i.test(id)?id:null);setControlSection('appReports');
  link.searchParams.delete('notice');link.searchParams.delete('report');history.replaceState(history.state,'',link);
 },[adminMode]);
 const selectControlSection=section=>{setControlReport(null);if(section==='newBusiness'){setAdminCreateOpen(true);setControlSection('business')}else setControlSection(section);window.scrollTo({top:0,behavior:'auto'})};
 const selectedAdminBusiness=adminRestaurants.find(r=>r.id===adminSelectedId)||(adminCreatedBusiness?.id===adminSelectedId?adminCreatedBusiness:null);
 const mayActivateRestaurant=Boolean(adminMode&&(session.user.privilegedPasskey||session.user.googleAdmin));
 const jump=id=>document.getElementById(id)?.scrollIntoView({block:'start'});
 const sectionAction=(change,value,id)=>()=>{change(value);requestAnimationFrame(()=>jump(id))};
 const selectRestaurant=e=>{setBoard('active');setManageProducts([]);setRestaurantCapabilities(null);setCouriers([]);setEditPrices({});setCourierChoice({});setSelectedRestaurantId(e.target.value)};
 const closeRestaurantMenu=()=>{if(restaurantAccountMenu.current)restaurantAccountMenu.current.open=false};
 const restaurantSettings=(id='restaurant-preferences')=>{closeRestaurantMenu();sectionAction(setBoard,'settings',id)()};
 const shortcuts=workspace?[
  ...(!audienceShell?[['Inicio',Home,()=>window.location.assign('/')]]:[]),
  ...(scope==='customer'?[
   ['Catálogo',Store,()=>jump('catalogo')],['Carrito',ShoppingCart,()=>jump('carrito')],['Pedidos',Package,()=>jump('mis-pedidos')]
  ]:scope==='restaurant'?[
   ['Pedidos',Package,sectionAction(setBoard,'active','negocio')],
   ...(canManage?[['Menú',Store,sectionAction(setBoard,'menu','menu-negocio')],['Caja',ShoppingCart,sectionAction(setBoard,'cash','negocio')]]:[])
  ]:scope==='courier'?[['Entregas',Bike,()=>jump('entregas')],['Historial',History,()=>jump('historial-entregas')]]:[
   ['Resumen',ShieldCheck,()=>jump('control')],['Negocios',Store,sectionAction(setControlSection,'business','control-secciones')],
   ['Accesos',Users,sectionAction(setControlSection,'accounts','control-secciones')]
  ])
 ]:[];
 useEffect(()=>{
  if(cartAccount&&customerSection)document.getElementById(customerSection)?.scrollIntoView();
 },[cartAccount,customerSection]);
 if(audience==='restaurant'&&!workspace)return <RestaurantWelcome api={api} offline={offline} checking={Boolean(api&&!accessReady&&!offline)}
  authenticate={authenticateRestaurant} notice={error}/>;
 if(audience==='courier'&&!session)return <CourierWelcome api={api} offline={offline} busy={busy} error={error}
  accountEnabled={accountEnabled} accessReady={accessReady} publicAuth={publicAuth} googleCustomer={googleCustomer}
  courierEmailOnboarding={courierEmailOnboarding} onCourierEmailLogin={async()=>{const me=await api.me(true);if(me.user.role!=='courier')throw new LiveApiError('ROLE_FORBIDDEN',403);openSession(me,true)}}
  authenticatePassword={authenticatePassword} authenticateClient={authenticateClient}
  onGoogle={(me,codes)=>{if(codes.recovery)setNewCodes(codes);openSession(me,true)}}/>;
 if(controlView&&!session)return <div className="dvl-app dvl-account-shell"><main className="dvl-main">{!accessReady&&!offline?<p role="status">Verificando acceso…</p>:<GoogleAdminSignIn api={api} offline={offline} onSuccess={me=>openSession(me,true)}/>}</main></div>;
 if(courierIntent&&cartAccount&&!qaView)return <div className="dvl-app"><main className="dvl-main">
  <h1>Afiliación de repartidores</h1>
  <p>Completá tus datos y consultá el estado de tu solicitud.</p>
  <WaitOrError message={error} warning/>
  <CourierApplication api={api} busy={busy} offline={offline} account={cartAccount} run={run} standalone onApproved={openSession}/>
  <a className="dvl-action secondary" href="/">Volver a Dvolada</a>
 </main></div>;
 if(CustomerHome&&cartAccount&&!qaView){
  const resetDiscount=()=>{setAppliedCoupon(null);setCouponText('');setFlashSelection(null)};
  const changeDraft=(draft)=>{
   if(busy||offline||pendingKey)return false;
   if(!writeCart(cartAccount,{restaurantId:draft.restaurantId,items:draft.items}))return false;
   setCartRestaurantId(draft.restaurantId);setCart(draft.items);resetDiscount();return true;
  };
  const hashPage=window.location.hash.slice(1);
  const initialPage=customerSection==='carrito'?'cart':customerSection==='mis-pedidos'?'orders':
   ['home','cart','orders','account','restaurants','favorites','invite','install'].includes(hashPage)?hashPage:
   courierIntent?'account':'home';
  const liveCustomer={
   pinView:order=><CustomerPinDialog api={api} order={order} offline={offline}/>,
   trackingView:tracking?order=>duringRoute(order)?<CustomerLocation api={api} orderId={order.id} offline={offline}/>:null:null,
   transferView:commercial?order=><OrderTransfer api={api} order={order} offline={offline}/>:null,
   cart,restaurantId:cartRestaurantId,restaurant,restaurants,orders,subtotal,fee,discount,money:price,
   busy,offline,pendingKey,replaceCart,deliveryMethod,setDeliveryMethod,phone,setPhone,deliveryAddress,setDeliveryAddress,destination,setDestination,
   loadDestinations:()=>api.customerDestinations(),saveDestination:body=>api.saveCustomerDestination(body),deleteDestination:id=>api.deleteCustomerDestination(id),
   eligibleFlash,activeFlash,flashSelection,couponText,orderNote,setOrderNote,error,checkout,recoverCheckout,
   changeDraft,favoriteIds,toggleFavorite,flashOffers:offline?[]:flashOffers,
   quantity:(id,delta)=>{if(pendingKey||busy||offline)return;setCart(current=>{const item=current.find(p=>p.productId===id);return item?updateQuantity(current,item,delta):current});resetDiscount()},
   keepCart:()=>setReplaceCart(null),
   replace:()=>{if(replaceCart&&changeDraft(replaceCart))setReplaceCart(null)},
   importGuest:()=>{const draft=readCart('guest');if(!cart.length&&draft.items.length&&changeDraft(draft))writeCart('guest',{items:[]})},
   selectFlash:id=>{setFlashSelection(eligibleFlash.find(item=>item.id===id)||null);setAppliedCoupon(null);setCouponText('')},
   changeCoupon:value=>{setCouponText(value);setAppliedCoupon(null);setFlashSelection(null)},
   applyCoupon:async()=>{const result=await run(()=>api.coupon(cartRestaurantId,couponText),{refresh:false});if(result){setAppliedCoupon(result);setFlashSelection(null)}},
   selectedPin,showOrder:showCustomerOrder,hidePin:()=>setSelectedPin(null),reorder,
   rateCourier:(order,stars)=>action(()=>api.rateCourier(order.id,stars)),
   support:(order,mode)=>setSupport({id:order.id,mode,order}),
   cancelOrder:o=>action(()=>api.cancelOrder(o,newKey())),
   supportView:null,communicationHub:true,
   displayName:session.user.displayName,rename:async name=>{const data=await run(()=>api.renameClient(name),{refresh:false});if(data)setSession(old=>({...old,user:{...old.user,displayName:name}}));return Boolean(data)},
   logout:()=>logout(),application:accountEnabled?<>{!audienceShell&&<CourierApplication api={api} busy={busy} offline={offline} account={cartAccount} run={run}/>} {publicAuth&&<AccountBiometrics api={api} busy={busy} offline={offline} run={run} errorLabel={errorLabel}/>}</>:null,
   notifications:pushActions?<div className="dvl-inline">{pushActions}</div>:null,
   notificationOffer:Boolean(pushOwner&&(nativePushAvailable()||pushConfig?.enabled)),notificationsEnabled:pushEnabled,enableNotifications:()=>setQaPush(true),
   loadOrderNotifications:()=>api.customerOrderNotifications(),
   saveOrderNotifications:p=>api.saveCustomerOrderNotifications(p),
   notice:<><ClientCodes codes={newCodes} close={()=>setNewCodes(null)}/>{offline&&<WaitOrError message="Sin conexión. No se pueden enviar pedidos." warning/>}<WaitOrError message={error} warning/><WaitOrError message={status}/><WaitOrError message={refreshWarning}/></>
  };
  return <><CustomerHome key={cartAccount} connected customerId={cartAccount} initialPage={initialPage} liveCustomer={liveCustomer} onSignOut={()=>logout()}/>{support&&(support.order||orders.some(o=>o.id===support.id))&&<ClientSupport key={support.id+support.mode} mode={support.mode} order={support.order||orders.find(o=>o.id===support.id)} api={api} offline={offline} close={()=>setSupport(null)} onSessionError={handleSessionError}/>}<CommunicationHub key={'comms-'+cartAccount} role="customer" orders={orders} api={api} offline={offline} openChat={(order,mode)=>setSupport({id:order.id,order,mode})} chatOpen={Boolean(support)} onSessionError={handleSessionError}/></>;
 }
 return <div className={adminMode?"dvl-app dvl-account-shell dvl-admin-shell":session?("dvl-app dvl-account-shell"+(restaurantShell?" dvl-restaurant-shell":"")+(restaurantShell&&kitchenView?" dvl-restaurant-kitchen":"")):publicAuth&&!restaurantIntent&&!qaView?"dvl-app dvl-customer-auth":"dvl-app"}>
  {adminMode?<header className="dvl-header dvl-admin-header">
   <a className="dvl-admin-brand" href="/" aria-label="Inicio de Dvolada"><img src={import.meta.env.BASE_URL+'logo.png'} alt="Dvolada"/><span><strong>Dvolada</strong><small>Centro de Control</small></span></a>
   <div className="dvl-admin-header-actions">
    <label className="dvl-theme"><span className="dvl-admin-visually-hidden">Tema</span><select aria-label="Tema visual" value={theme} onChange={e=>setTheme(e.target.value)}><option value="light">Claro</option><option value="dark">Oscuro</option><option value="system">Automático</option></select></label>
    <button type="button" className="dvl-admin-icon-button" aria-label="Actualizar Centro de Control" title="Actualizar" disabled={busy||offline} onClick={()=>run(()=>load(scope,selectedRestaurantId),{refresh:false})}><RefreshCw size={18}/></button>
    {api&&session.user.id&&<ControlReportBell key={session.user.id} api={api} offline={offline} accountId={session.user.id} activeReportId={controlReport}
     onOpen={id=>{selectControlSection('appReports');setControlReport(id)}}/>}
    <button type="button" className="dvl-admin-icon-button" aria-label="Mi acceso" title="Mi acceso" onClick={()=>selectControlSection('security')}><Users size={19}/></button>
   </div>
  </header>:restaurantShell?<header className="dvl-header dvl-restaurant-header">
   <div className="dvl-brand"><img className="dvl-official-logo" src={import.meta.env.BASE_URL+'logo.png'} alt="Dvolada Restaurantes"/></div>
   <div className="dvl-rest-name">
    <strong>{selectedBusiness?.name||session.restaurants?.[0]?.name||'Restaurantes'}</strong>
   </div>
   <div className="dvl-rest-header-actions">
    <button type="button" className="dvl-rest-header-icon" aria-label={darkRestaurant?'Cambiar a modo claro':'Cambiar a modo oscuro'}
     title={darkRestaurant?'Cambiar a modo claro':'Cambiar a modo oscuro'} onClick={()=>setTheme(darkRestaurant?'light':'dark')}>
     {darkRestaurant?<Moon size={19} aria-hidden="true"/>:<Sun size={20} aria-hidden="true"/>}
    </button>
    <details ref={restaurantAccountMenu} className="dvl-rest-account"><summary className="dvl-rest-header-icon" aria-label="Opciones de cuenta" title="Cuenta"><UserRound size={21} aria-hidden="true"/></summary>
     <div className="dvl-rest-account-panel"><strong>{session.user.displayName}</strong>
      <button type="button" className="dvl-restaurant-more-link" onClick={()=>restaurantSettings()}><Settings size={17} aria-hidden="true"/> Configuración</button>
      <button type="button" className="dvl-restaurant-more-link" onClick={()=>{if(canManage){closeRestaurantMenu();sectionAction(setBoard,'profile','negocio')()}else{closeRestaurantMenu();const profile=document.getElementById('restaurant-account-profile');if(profile)profile.open=true;jump('restaurant-account-profile')}}}><UserRound size={17} aria-hidden="true"/> Mi perfil</button>
      <button type="button" className="dvl-restaurant-more-link" disabled={busy||offline} onClick={()=>{closeRestaurantMenu();logout()}}><LogOut size={17} aria-hidden="true"/> Cerrar sesión</button>
     </div>
    </details>
   </div>
  </header>:<header className="dvl-header"><div className="dvl-brand"><img className="dvl-official-logo" src={import.meta.env.BASE_URL+'logo.png'} alt="Dvolada" /><div><strong>Dvolada</strong><small>{audienceShell?.name||'Pedí fácil, que te llega de volada'}</small></div></div>
   <div className="dvl-head-actions">{(audience==='restaurant'||audience==='courier')&&<InstallWorkspace/>}{(!audienceShell||audience==='customer')&&<a className="dvl-action secondary" href={audienceShell?.home||'/'}>Inicio</a>}<label className="dvl-theme">Tema<select aria-label="Tema visual" value={theme} onChange={e=>setTheme(e.target.value)}><option value="light">Claro</option><option value="dark">Oscuro</option><option value="system">Automático</option></select></label>{session&&<span>{session.user.displayName}</span>}{session&&<Action kind="secondary" disabled={busy||offline} onClick={()=>logout()}><LogOut size={15}/> Salir</Action>}</div></header>}
  {adminMode?<ControlNavigation api={api} offline={offline} section={controlSection} setSection={selectControlSection} flash={flashEnabled} commercial={commercial}/>:workspace&&!(scope==='restaurant'&&canManage)&&<nav className="dvl-shortcuts" aria-label="Navegación principal">{shortcuts.map(([label,Icon,action])=>
   <button type="button" key={label} onClick={action}><Icon size={20} aria-hidden="true"/>{label}</button>)}</nav>}
  <main className="dvl-main">
  {!restaurantShell&&<div className="dvl-intro"><span className="dvl-kicker">NEXORA SYSTEMS · DVOLADA ONLINE</span>
   <h1>{audienceShell&&!(workspace&&scope==='restaurant'&&kitchenRole)?audienceShell.name:session?(scope==='restaurant'&&selectedBusiness?.staff_role==='kitchen'?'Cocina':roles[scope]) :(qaView?'Dvolada · Entorno de pruebas':restaurantIntent?'Acceso de restaurantes':customerSection==='mis-pedidos'?'Mis pedidos':customerSection==='carrito'?'Tu carrito':'Dvolada · Mi cuenta')}</h1>
   <p>{audienceShell&&!workspace?audienceShell.description:adminMode?'Administrá tu red de negocios y entregas.':session?'Gestioná tu actividad en Dvolada.':restaurantIntent?'Ingresá con el acceso de tu negocio.':customerSection==='mis-pedidos'?'Iniciá sesión para consultar tus pedidos y su seguimiento.':customerSection==='carrito'?'Iniciá sesión para continuar tu pedido.':'Accedé para hacer y seguir pedidos con seguridad.'}</p></div>}
  {offline&&<div className="dvl-offline" role="alert"><WifiOff size={19}/> Sin conexión. Los pedidos se muestran como potencialmente desactualizados; las acciones están bloqueadas.</div>}
  <WaitOrError message={status}/>
  <WaitOrError message={error} warning/>
  <WaitOrError message={refreshWarning}/>
  {workspace&&(!restaurantShell||restaurantSettingsOpen)&&(!adminMode||controlSection==='security')&&<details className={adminMode?'dvl-panel dvl-admin-details':restaurantShell?'dvl-rest-linkage':undefined}><summary>Datos de vinculación</summary><div className="dvl-id-note"><span>ID de vinculación: <code>{formattedUserId}</code></span><Action kind="text"
   onClick={()=>navigator.clipboard?.writeText(formattedUserId).catch(()=>{})}>Copiar</Action></div></details>}
    {workspace&&(!restaurantShell||restaurantSettingsOpen)&&(session?.user.privilegedPasskey||session?.user.googleAdmin)&&(!adminMode||controlSection==='security')&&<Action kind="text" disabled={busy||offline}
   onClick={()=>{if(window.confirm('¿Cerrar todas las sesiones de esta cuenta?'))logout(true)}}>Cerrar todas mis sesiones</Action>}
  {staffCredential&&<StaffSecret code={staffCredential} close={()=>setStaffCredential(null)} issued/>}
  {!session&&commercial&&accountEnabled&&(restaurantIntent||qaView)&&<StaffSignIn authenticate={authenticateStaff} disabled={busy||offline}/>}
  <ClientCodes codes={newCodes} close={()=>setNewCodes(null)}/>
  {!session&&!accessReady&&!offline&&<p role="status">Verificando acceso…</p>}
  {!session&&accountEnabled&&<>{publicAuth&&!restaurantIntent&&!qaView?<>
   <PasswordAccess authenticate={authenticatePassword} busy={busy} offline={offline} initialMode={['register','recover'].includes(accountParams.get('mode'))?accountParams.get('mode'):'login'} onBack={null}/>
   <section className="dvl-panel dvl-stack" aria-label="Otras opciones de acceso">{googleCustomer&&<CustomerGoogleButton api={api} offline={offline} onSuccess={(me,codes)=>{if(codes.recovery)setNewCodes(codes);openSession(me,true)}}/>}
    <button type="button" className="dvl-action secondary" disabled={busy||offline} onClick={()=>authenticateClient('login',{login:''})}>Ingresar con huella o Face ID</button>
    <p className="dvl-muted">Usá la huella, el rostro o el PIN del dispositivo si ya activaste una llave de acceso.</p>
    {audience!=='courier'&&<a href={(audienceShell?.home||'/')+'?guest=1'}>Continuar como invitado</a>}
   </section></>:<ClientAccess audience={audience} authenticate={authenticateClient} busy={busy} offline={offline}/>}</>}
  {qaView&&!session&&(accessReady||offline)&&<form className="dvl-panel dvl-login" onSubmit={signIn}>
   <h2>Ingresá con tu acceso de pruebas</h2>
   <label>Código de acceso<input type="password" autoComplete="off" value={accessCode}
    onChange={e=>setAccessCode(e.target.value)} required /></label>
   <button type="submit" className="dvl-action" disabled={busy||offline||accessCode.trim().length!==43}>Iniciar sesión</button>
   <a href="/">Explorar catálogo sin iniciar sesión</a>
  </form>}
  {audienceShell&&!session&&accessReady&&!accountEnabled&&<WaitOrError message="El acceso a esta aplicación no está habilitado por el momento." warning/>}
  {applicant&&<section className="dvl-stack" aria-label="Afiliación de repartidores">
   <CourierApplication key={session.user.id} api={api} busy={busy} offline={offline} account={session.user.id} run={run} standalone onApproved={openSession}/>
  </section>}
  {audienceShell&&session&&!workspace&&!applicant&&<section className="dvl-panel" aria-label="Acceso no autorizado">
   <h2>Esta cuenta no tiene acceso a esta aplicación</h2>
   <p>{audience==='restaurant'?'Para entrar, tu cuenta necesita una asignación al restaurante. Pedile al propietario que revise tu acceso.':audience==='courier'?'Ingresá con tu cuenta de repartidor o con una cuenta personal para solicitar acceso.':'Ingresá con tu cuenta personal de cliente.'}</p>
  </section>}
  {workspace&&<>
   {(!adminMode||availableScopes.length>1)&&<nav className="dvl-roles" aria-label={audienceShell?'Acciones de esta aplicación':'Paneles autorizados'}>{!audienceShell&&availableScopes.map(s=><button key={s} className={scope===s?'active':''}
    onClick={()=>{setScope(s);setError('');setSupport(null);setSelectedPin(null);setOrderDetail(null)}}>{s==='customer'?<ShoppingBag size={17}/>:s==='restaurant'?<Store size={17}/>:s==='courier'?<Bike size={17}/>:<ShieldCheck size={17}/>} {roles[s]}</button>)}
    {!adminMode&&!restaurantShell&&<Action kind="secondary" disabled={busy||offline} onClick={()=>run(()=>load(scope,selectedRestaurantId),{refresh:false})}><RefreshCw size={15}/> Actualizar</Action>}
    {!restaurantShell&&pushActions}
   </nav>}
    {session&&['customer','restaurant','courier'].includes(scope)&&<CommunicationHub key={session.user.id+scope} role={scope} orders={orders} api={api} offline={offline} restaurantId={selectedRestaurantId} canChat={scope!=='restaurant'||canManage} openChat={(order,mode)=>setSupport({id:order.id,order,mode})} chatOpen={Boolean(support)} onSessionError={handleSessionError}/>}
    {support&&(support.order||orders.some(order=>order.id===support.id))&&<ClientSupport key={support.id+support.mode}
     mode={support.mode} counterpart={support.mode==='dispatch'?(scope==='courier'?'Restaurante':'Repartidor'):scope!=='customer'?'Cliente':null} order={support.order||orders.find(order=>order.id===support.id)} api={api} offline={offline}
     close={()=>setSupport(null)} onSessionError={handleSessionError}/>}
   {scope==='customer'&&<div className="dvl-columns">
    {!audienceShell&&accountEnabled&&<CourierApplication api={api} busy={busy} offline={offline} account={session.user.id} run={run}/>}
    <FlashOffers campaigns={offline?[]:flashOffers} money={price} open={viewProducts}/>
    <section className="dvl-panel" id="catalogo"><h2>Restaurantes afiliados</h2>
     {!shoppingRestaurant?<div className="dvl-stack">
      <div className="dv-catalog-switch" role="group" aria-label="Cómo explorar Dvolada">
       <button type="button" aria-pressed={catalogView==='food'} className={catalogView==='food'?'active':''} onClick={()=>setCatalogView('food')}><ShoppingBag size={17}/> Ver comida</button>
       <button type="button" aria-pressed={catalogView==='restaurants'} className={catalogView==='restaurants'?'active':''} onClick={()=>setCatalogView('restaurants')}><Store size={17}/> Ver restaurantes</button>
      </div>{catalogView==='food'?<><label>Buscar comida o restaurante<input type="search" maxLength={60} value={catalogTerm} onChange={e=>setCatalogTerm(e.target.value)} placeholder="¿Qué se te antoja?"/></label>
      <FoodFeed api={api} offline={offline} term={catalogTerm} money={price} openRestaurant={viewProducts}/></>:<>
      <label className="dvl-favorite-filter"><input type="checkbox" checked={onlyFavorites} onChange={event=>setOnlyFavorites(event.target.checked)}/> Solo mis favoritos</label>
      <CatalogSearch api={api} offline={offline} term={catalogTerm} onChange={setCatalogTerm} openRestaurant={viewProducts} money={price}/>
      {restaurants.filter(r=>(!onlyFavorites||favoriteIds.includes(r.id))&&r.name.toLowerCase().includes(catalogTerm.trim().toLowerCase())).map(r=><div className="dvl-row" key={r.id}><div><strong>{r.name}</strong><small>{r.online_state==='open'?'Aceptando pedidos':'En pausa'}</small></div>
      <div className="dvl-inline dvl-client-modes">
      <button className="dvl-action secondary" type="button" disabled={busy||offline} aria-pressed={favoriteIds.includes(r.id)}
       onClick={()=>toggleFavorite(r.id)}>{favoriteIds.includes(r.id)?'Quitar favorito':'Guardar favorito'}</button>
      <Action disabled={offline||r.online_state!=='open'} kind="secondary" onClick={()=>viewProducts(r.id)}>Ver menú</Action></div></div>)}
      {!restaurants.length&&<p>Próximamente encontrarás los restaurantes afiliados aquí.</p>}</>}</div>:
      <><Action kind="text" onClick={()=>{menuRequest.current++;setShoppingRestaurant('');setProducts([])}}>Volver al catálogo</Action>
       {cart.length>0&&<a className="dvl-cart-link" href="#carrito">Volver al carrito</a>}
       <div className="dvl-stack">{products.map(p=><div className="dvl-row" key={p.id}><div>{p.photoUrl&&<img className="dvl-menu-photo" src={p.photoUrl} alt={p.name} loading="lazy"/>}<strong>{p.name}</strong>{p.description&&<small className="dv-dish-description">{p.description}</small>}<small>{p.category&&p.category+' · '}{price(p.price_minor)}</small>
        {p.options?.length>0&&!(cartRestaurantId===shoppingRestaurant&&cart.some(item=>item.productId===p.id))&&
         <fieldset className="dvl-options" disabled={offline||busy||Boolean(pendingKey)}><legend>Personalizá {p.name}</legend>
          {p.options.some(option=>option.kind==='variant')&&<label>Variante<select
           value={p.options.find(option=>option.kind==='variant'&&(optionsByProduct[p.id]||[]).includes(option.id))?.id||''}
           onChange={event=>{const id=event.target.value;setOptionsByProduct(current=>({...current,[p.id]:[
             ...(current[p.id]||[]).filter(selected=>p.options.some(option=>option.id===selected&&option.kind==='extra')),...(id?[id]:[])]}))}}>
           <option value="">Presentación base</option>{p.options.filter(option=>option.kind==='variant').map(option=>
            <option key={option.id} value={option.id}>{option.name} + {price(option.price_minor)}</option>)}
          </select></label>}
          {p.options.filter(option=>option.kind==='extra').map(option=><label key={option.id} className="dvl-favorite-filter">
           <input type="checkbox" disabled={(optionsByProduct[p.id]||[]).length>=7&&!(optionsByProduct[p.id]||[]).includes(option.id)} checked={(optionsByProduct[p.id]||[]).includes(option.id)}
            onChange={event=>{const checked=event.target.checked;setOptionsByProduct(current=>({...current,[p.id]:checked?
             [...(current[p.id]||[]),option.id]:(current[p.id]||[]).filter(id=>id!==option.id)}))}}/>{option.name} + {price(option.price_minor)}
          </label>)}
         </fieldset>}
       </div>
        <Action kind="secondary" disabled={offline||busy||Boolean(pendingKey)} onClick={()=>addProduct(p)}>Agregar</Action></div>)}
       {!products.length&&<p>Este local todavía no tiene productos disponibles.</p>}</div></>}
    </section>
    <section className="dvl-panel" id="carrito"><h2>Carrito</h2>
     {replaceCart&&<div className="dvl-cart-confirm" role="group" aria-label="Cambiar carrito">
      <p>Cada pedido corresponde a un solo restaurante. ¿Querés reemplazar el carrito actual?</p>
      <div className="dvl-inline">
       <Action onClick={()=>{setCart(replaceCart.items);setCartRestaurantId(replaceCart.restaurantId);setAppliedCoupon(null);setCouponText('');setFlashSelection(null);setReplaceCart(null)}}>Reemplazar</Action>
       <Action kind="secondary" onClick={()=>setReplaceCart(null)}>Conservar carrito</Action>
      </div>
     </div>}
     {!cart.length&&readCart('guest').items.length>0&&<Action kind="secondary" disabled={busy||offline} onClick={()=>{
      const draft=readCart('guest');
      if(draft.items.length){putCart(draft.restaurantId,draft.items);writeCart('guest',{items:[]})}
     }}>Usar carrito de invitado</Action>}
     {!cart.length?<p>Seleccioná un restaurante y agregá productos.</p>:<><div className="dvl-stack">
      {cart.map(p=><div className="dvl-row" key={p.productId}><div><strong>{p.name}</strong><small>{p.quantity} × {price(p.priceMinor)}</small>{p.options?.length>0&&<small>{p.options.map(option=>option.name).join(' · ')}</small>}</div>
       <Action kind="secondary" disabled={busy||Boolean(pendingKey)} onClick={()=>removeProduct(p.productId)}>Quitar uno</Action></div>)}</div>
      <div className="dvl-row"><strong>Productos</strong><strong>{price(subtotal)}</strong></div>
      <div className="dvl-row"><strong>Envío estimado</strong><strong>{price(fee)}</strong></div>
      {eligibleFlash.length>0&&<label>Promoción Flash<select value={activeFlash?.id||''} disabled={busy||offline||Boolean(pendingKey)}
       onChange={event=>{setFlashSelection(eligibleFlash.find(item=>item.id===event.target.value)||null);setAppliedCoupon(null);setCouponText('')}}>
       <option value="">Sin promoción Flash</option>{eligibleFlash.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
      {flashSelection&&!activeFlash&&<div className="dvl-notice warn" role="status">La promoción seleccionada ya no está disponible.
       <Action kind="secondary" disabled={busy||Boolean(pendingKey)} onClick={()=>setFlashSelection(null)}>Quitar promoción</Action></div>}
      {activeFlash?.giftName&&<p>Regalo: {activeFlash.giftName}</p>}
      {activeFlash&&discount>0&&<p>Descuento Flash: −{price(discount)}</p>}
      <label>Cupón<input value={couponText} maxLength={24} disabled={busy||Boolean(pendingKey)}
       onChange={event=>{setCouponText(event.target.value);setAppliedCoupon(null);setFlashSelection(null)}}/></label>
      <Action kind="secondary" disabled={busy||offline||Boolean(pendingKey)||couponText.trim().length<4}
       onClick={async()=>{const result=await run(()=>api.coupon(cartRestaurantId,couponText),{refresh:false});if(result){setAppliedCoupon(result);setFlashSelection(null)}}}>Aplicar cupón</Action>
      {appliedCoupon&&<div className="dvl-row"><strong>Descuento {appliedCoupon.code}</strong><strong>−{price(discount)}</strong></div>}
      <div className="dvl-row dvl-total"><strong>Total preliminar</strong><strong>{price(subtotal+fee-discount)}</strong></div>
      <label>Teléfono de Honduras (+504)<input inputMode="numeric" autoComplete="tel-national" value={phone}
       onChange={e=>setPhone(e.target.value.replace(/\D/g,'').slice(0,8))} /></label>
      <label>Modalidad<select value={deliveryMethod} onChange={e=>setDeliveryMethod(e.target.value)}>
       <option value="delivery">Entrega a domicilio</option><option value="pickup">Recoger en restaurante</option></select></label>
      {deliveryMethod==='delivery'&&<label>Dirección completa<textarea rows={3} value={deliveryAddress}
       maxLength={300} onChange={e=>setDeliveryAddress(e.target.value)} placeholder="Barrio, calle, casa y referencia"/></label>}
      <label>Observaciones para el restaurante<textarea value={orderNote} maxLength={300} rows={2}
       onChange={event=>setOrderNote(event.target.value)} placeholder="Instrucciones para preparar tu pedido"/></label>
      <p className="dvl-muted">El servidor verificará precios y disponibilidad. Los cobros por tarjeta todavía no están habilitados.</p>
      {pendingKey&&<><p>Hay un intento pendiente. Buscá su confirmación o reintentá con los mismos datos.</p>
       <Action kind="secondary" disabled={busy||offline} onClick={recoverCheckout}>Buscar confirmación</Action></>}
      <SlideConfirm disabled={busy||offline||!restaurant||Boolean(replaceCart)} onConfirm={checkout}
       label={pendingKey?'Deslizá para reintentar el mismo pedido':'Deslizá para confirmar'}
       amount={price(subtotal+fee-discount)}/>
      </>}
    </section>
    <section className="dvl-panel dvl-span" id="mis-pedidos"><h2>Mis pedidos</h2>
      {orders.length?<div className="dvl-grid">{orders.map(o=><OrderCard key={o.id} order={o}>
      {tracking&&duringRoute(o)&&<CustomerLocation api={api} orderId={o.id} offline={offline}/>}
      <Action kind="secondary" disabled={busy||offline} onClick={()=>showCustomerOrder(o)}>Ver detalle</Action>
      <CustomerPinDialog api={api} order={o} offline={offline}/>
      <Action kind="secondary" disabled={offline} onClick={()=>setSupport({id:o.id,mode:'restaurant'})}>Chat con restaurante</Action>
      {o.courierResponse==='accepted'&&<Action kind="secondary" disabled={offline}
       onClick={()=>setSupport({id:o.id,mode:'courier'})}>Chat con repartidor</Action>}
      <Action kind="text" disabled={offline} onClick={()=>setSupport({id:o.id,mode:'claim'})}>Reclamo</Action>
      {o.status==='Entregado'&&<Action kind="text" disabled={busy||offline||Boolean(pendingKey)} onClick={()=>reorder(o)}>Volvé a pedir</Action>}
      {o.status==='Pendiente'&&<Action kind="text" disabled={busy||offline} onClick={()=>action(()=>api.cancelOrder(o,newKey()))}>Cancelar pedido</Action>}
      </OrderCard>)}</div>:<p>Tus pedidos confirmados aparecerán aquí.</p>}
      {selectedPin&&<div className="dvl-pin" role="status"><strong>Pedido {selectedPin.receipt?.orderNumber||selectedPin.id.slice(0,8)}</strong>
       {selectedPin.receipt&&<>{selectedPin.receipt.flashGiftName&&<p>Regalo: {selectedPin.receipt.flashGiftName}</p>}<ul>{selectedPin.receipt.items.map(item=><li key={item.product_id}>
        {item.quantity} × {item.name_snapshot}{(item.optionNames||optionsFromReceipt(item).map(option=>option.name)).map(name=>' · '+name)}
       </li>)}</ul><span>Total: {price(selectedPin.receipt.totalMinor)}</span></>}
       <Action kind="text" onClick={()=>setSelectedPin(null)}>Ocultar</Action></div>}
    </section>
   </div>}
   {scope==='restaurant'&&<div className={'dvl-stack'+(canManage?' dvl-restaurant-workspace':'')}>
    <section className={restaurantShell?'dvl-rest-workspace-head':'dvl-panel'} id="negocio">
     {!restaurantShell&&<div className="dvl-row"><h2>{kitchenRole?'Pantalla de cocina':cashRole?'Caja del restaurante':'Centro de pedidos'}</h2>
      <label>Negocio<select value={selectedRestaurantId} onChange={selectRestaurant}>
       {session.restaurants?.map(r=><option key={r.restaurant_id} value={r.restaurant_id}>{r.name}</option>)}</select></label></div>}
     {restaurantShell&&<div className="dvl-rest-utility">
      <Action kind="secondary" disabled={busy||offline} onClick={()=>run(()=>load(scope,selectedRestaurantId),{refresh:false})}><RefreshCw size={15} aria-hidden="true"/> Actualizar</Action>
      {nativePushAvailable()&&pushOwner?<Action kind="secondary" disabled={busy||offline} onClick={()=>setQaPush(!pushEnabled)}>
       {pushEnabled?<BellOff size={15} aria-hidden="true"/>:<Bell size={15} aria-hidden="true"/>}
       <span>{pushEnabled?'Desactivar':'Activar'} avisos</span></Action>:pushActions}
     </div>}
     {canManage&&<RestaurantNavigation tab={restaurantTab} busy={busy} commercial={commercial}
      onSelect={tab=>sectionAction(setBoard,tab,'negocio')()}/>}
     {!restaurantShell&&canManage&&restaurantTab==='active'&&<Action onClick={()=>setBoard('menu')} disabled={busy}>Subir comida</Action>}
     {kitchenRole&&!restaurantSettingsOpen&&<p>Comandas aceptadas, de la más antigua a la reciente.</p>}
     {restaurantShell&&!canManage&&<details className="dvl-rest-linkage" id="restaurant-account-profile"><summary>Mi perfil</summary>
      <p>{session.user.displayName} · {selectedBusiness?.name}</p></details>}
    </section>
    {restaurantShell&&restaurantSettingsOpen&&<section id="restaurant-preferences" className="dvl-panel dvl-stack"><h2>Configuración</h2>
      {session.restaurants?.length>1&&<label>Cambiar restaurante<select aria-label="Cambiar restaurante" value={selectedRestaurantId} onChange={selectRestaurant}>
       {session.restaurants.map(r=><option key={r.restaurant_id} value={r.restaurant_id}>{r.name}</option>)}</select></label>}
      {!canManage&&<Action kind="secondary" onClick={()=>setBoard('active')}>{kitchenRole?'Volver a Cocina':cashRole?'Volver a Caja':'Volver a Pedidos'}</Action>}
      <button className="dvl-action secondary" type="button" aria-pressed={theme==='system'} onClick={()=>setTheme('system')}>Usar apariencia del teléfono</button>
      <InstallWorkspace/>
     </section>}
    {canManage&&restaurantTab==='settings'&&<>
     {commercial&&selectedBusiness.staff_role==='owner'&&<BankAccountForm key={'bank-'+selectedRestaurantId} api={api} id={selectedRestaurantId} offline={offline}/>}
     {!restaurantShell&&<RestaurantProfile key={selectedRestaurantId} api={api} id={selectedRestaurantId} run={run} busy={busy} offline={offline}/>}
     <RestaurantStaff key={'staff-'+selectedRestaurantId} api={api} id={selectedRestaurantId} owner={selectedBusiness.staff_role==='owner'}
      run={run} busy={busy} offline={offline}/>
     {commercial&&selectedBusiness.staff_role==='owner'&&<ManageStaffAccess key={'access-'+selectedRestaurantId}
      api={api} restaurant={selectedRestaurantId} run={run} busy={busy} offline={offline} errorLabel={errorLabel}/>}
    </>}
    {canManage&&restaurantTab==='profile'&&<RestaurantProfilePanel key={selectedRestaurantId} id={selectedRestaurantId}
     name={selectedBusiness?.name} api={api} run={run} busy={busy} offline={offline} money={price}
     openMenu={()=>sectionAction(setBoard,'menu','menu-negocio')()}/>}
    {commercial&&canManage&&restaurantTab==='settlements'&&<SettlementPanel key={selectedRestaurantId}
     api={api} restaurant={selectedRestaurantId} run={run} busy={busy} offline={offline} money={price} errorLabel={errorLabel}/>}
    {commercial&&((cashRole&&!restaurantSettingsOpen)||(canManage&&restaurantTab==='cash'))&&<TransferQueue key={'transfer-'+selectedRestaurantId} api={api} id={selectedRestaurantId} offline={offline} money={price}/>}
    {((cashRole&&!restaurantSettingsOpen)||(canManage&&restaurantTab==='cash'))&&<RestaurantCash key={'cash-'+selectedRestaurantId}
     api={api} id={selectedRestaurantId} orders={orders} offline={offline} busy={busy} run={run} money={price} refreshOrders={load}/>}
    {canManage&&['active','menu'].includes(restaurantTab)&&<section className="dvl-panel">
     <h2>Disponibilidad del restaurante</h2><div className="dvl-inline dvl-control-actions">
      <span>Estado: <strong>{restaurantCapabilities?.onlineState||'Desconocido'}</strong></span>
      {['open','paused','closed'].map(state=><Action key={state} kind="secondary"
       disabled={busy||offline||restaurantCapabilities?.onlineState===state}
       onClick={()=>action(()=>api.updateAvailability(selectedRestaurantId,state))}>
       {state==='open'?'Abrir':state==='paused'?'Pausar':'Cerrar'}</Action>)}
     </div>
    </section>}
    {canManage&&restaurantTab==='menu'&&<section className="dvl-panel" id="menu-negocio"><h2>Menú del restaurante</h2>
     <PublishFood key={selectedRestaurantId} api={api} restaurantId={selectedRestaurantId} run={run} busy={busy} offline={offline}/>
     <div className="dvl-stack dvl-manage-menu">{manageProducts.map(p=><div className="dvl-stack" key={p.id}><div className="dvl-row">
      <div><strong>{p.name}</strong><small>{p.available?'Disponible':'Agotado'} · {price(p.price_minor)}</small></div>
      <div className="dvl-inline">
       <input aria-label={'Nuevo precio '+p.name} type="number" min="0" step=".01" placeholder="Nuevo precio" className="dvl-price-input"
        value={editPrices[p.id]??''} onChange={e=>setEditPrices(x=>({...x,[p.id]:e.target.value}))}/>
       <Action kind="secondary" disabled={busy||offline||!editPrices[p.id]||!Number.isFinite(Number(editPrices[p.id]))}
        onClick={async()=>{const saved=await action(()=>api.updateProduct(selectedRestaurantId,p.id,{priceMinor:Math.round(Number(editPrices[p.id])*100)}));
         if(saved)setEditPrices(v=>({...v,[p.id]:''}))}}>Guardar precio</Action>
       <Action kind="secondary" disabled={busy||offline} onClick={()=>action(()=>api.updateProduct(selectedRestaurantId,p.id,{available:!Boolean(p.available)}))}>
        {p.available?'Agotar':'Habilitar'}</Action>
      </div>
     </div>
     <ProductDetails api={api} id={selectedRestaurantId} product={p} run={run} busy={busy} offline={offline}
      onSaved={()=>load().catch(error=>setError(errorLabel(error)))}/>
     </div>)}</div>
    </section>}
    {kitchenView&&<RestaurantKitchenDisplay key={selectedRestaurantId} layoutControls={restaurantShell} serverBacked connected={!offline} busy={busy}
     restaurantId={selectedRestaurantId} restaurantName={selectedBusiness.name}
     orders={kitchenOrders} onChange={kitchenChange} onPrint={kitchenPrint} onDetail={kitchenDetail}
     detail={orderDetail?.restaurantId===selectedRestaurantId&&<section className="dvl-panel" aria-label="Detalle de la comanda">
     <h2>Comanda {orderDetail.orderNumber}</h2>
     <ul>{orderDetail.items.map((item,i)=><li key={i}>{item.quantity} × {item.name_snapshot}{(item.optionNames||optionsFromReceipt(item).map(option=>option.name)).map(name=>' · '+name)}</li>)}</ul>
     {orderDetail.note&&<p>{orderDetail.note}</p>}<Action kind="secondary" onClick={()=>setOrderDetail(null)}>Cerrar detalle</Action>
    </section>}/>}
    {!cashRole&&!kitchenRole&&['active','history'].includes(restaurantTab)&&<>
    {restaurantShell&&<div className="dvl-rest-orders-heading"><h1>{restaurantTab==='history'?'Historial':'Pedidos'}</h1>
     <div className="dvl-rest-view" role="group" aria-label="Vista de pedidos">
      <button type="button" className="dvl-rest-header-icon" aria-pressed={restOrderLayout==='list'} aria-label="Ver en lista" onClick={()=>setRestOrderLayout('list')}><List size={18} aria-hidden="true"/></button>
      <button type="button" className="dvl-rest-header-icon" aria-pressed={restOrderLayout==='grid'} aria-label="Ver en cuadrícula" onClick={()=>setRestOrderLayout('grid')}><LayoutGrid size={18} aria-hidden="true"/></button>
     </div></div>}
    <div className={'dvl-grid'+(restaurantShell?' dvl-rest-orders dvl-rest-orders-'+restOrderLayout:'')}>{boardOrders.map(o=><OrderCard key={o.id} order={o} kitchen={kitchenRole}>
      {o.flashGiftName&&<p>Regalo: {o.flashGiftName}</p>}
      <Action kind="secondary" disabled={busy||offline} onClick={()=>showRestaurantOrder(o)}>Ver comanda</Action>
      {canManage&&<Action kind="secondary" disabled={offline} onClick={()=>setSupport({id:o.id,mode:'restaurant'})}>Chat con cliente</Action>}
      {canManage&&o.courierResponse==='accepted'&&<Action kind="secondary" disabled={offline}
       onClick={()=>setSupport({id:o.id,mode:'dispatch'})}>Chat con repartidor</Action>}
      {orderDetail?.orderId===o.id&&orderDetail.restaurantId===selectedRestaurantId&&<>
       <ul aria-label="Artículos de la comanda">{orderDetail.items.map((item,index)=><li key={index}>{item.quantity} × {item.name_snapshot}{(item.optionNames||optionsFromReceipt(item).map(option=>option.name)).map(name=>' · '+name)}</li>)}</ul>
       {orderDetail.note&&<p>Observaciones: {orderDetail.note}</p>}
       <Action kind="secondary" onClick={()=>{setPrintReceipt(false);setTimeout(()=>window.print(),0)}}>Imprimir comanda</Action>
       {canManage&&o.status==='Entregado'&&<Action kind="secondary" onClick={()=>{setPrintReceipt(true);setTimeout(()=>window.print(),0)}}>Imprimir comprobante</Action>}
       {createPortal(<section className="dvl-print-sheet">
        <h1>{selectedBusiness?.name}</h1><h2>{printReceipt?'Comprobante':'Comanda'} #{orderDetail.orderNumber}</h2>{o.flashGiftName&&<p>Regalo: {o.flashGiftName}</p>}
        <ul>{orderDetail.items.map((item,index)=><li key={index}>{item.quantity} × {item.name_snapshot}{(item.optionNames||optionsFromReceipt(item).map(option=>option.name)).map(name=>' · '+name)}</li>)}</ul>
        {orderDetail.note&&<p>Observaciones: {orderDetail.note}</p>}
        {printReceipt&&<dl><dt>Productos</dt><dd>{price(o.subtotalMinor)}</dd><dt>Descuento</dt><dd>{price(o.discountMinor)}</dd>
         <dt>Envío</dt><dd>{price(o.deliveryFeeMinor)}</dd><dt>Total</dt><dd>{price(o.totalMinor)}</dd></dl>}
       </section>,document.body)}
      </>}
      <div className="dvl-inline">{(staffTransitions[o.status]||[]).filter(next=>canManage||
       (selectedBusiness?.staff_role==='kitchen'&&['Preparando','Listo'].includes(next))).map(next=><Action key={next} disabled={busy||offline}
        onClick={()=>action(()=>api.restaurantStatus(selectedRestaurantId,o,next,newKey()))}>{{Aceptado:'Aceptar pedido',Rechazado:'Rechazar pedido',Preparando:'Preparar pedido',Listo:'Marcar listo',Cancelado:'Cancelar pedido'}[next]||next}</Action>)}</div>
      {canManage&&o.status==='Listo'&&o.deliveryMethod==='pickup'&&<Action disabled={busy||offline} onClick={()=>action(()=>api.restaurantStatus(selectedRestaurantId,o,'Entregado',newKey()))}>Entregar en mostrador</Action>}
      {canManage&&dispatchable(o)&&
       <div className="dvl-stack"><AutoCourierOffer order={o} restaurantId={selectedRestaurantId} api={api} busy={busy} offline={offline} run={run}
        onSent={()=>setStatus('Oferta enviada. Esperá a que el repartidor la acepte.')}/>
       <div className="dvl-assign"><label>Elegir repartidor<select value={courierChoice[o.id]||''} onChange={e=>setCourierChoice(x=>({...x,[o.id]:e.target.value}))}>
        <option value="">Seleccioná repartidor</option>{couriers.map(c=><option key={c.id} value={c.id}>{c.name} ({c.active_orders}/{c.max_orders})</option>)}</select></label>
       <Action kind="secondary" disabled={busy||offline||!courierChoice[o.id]} onClick={()=>action(()=>api.assignCourier(selectedRestaurantId,o,courierChoice[o.id],newKey()))}>Asignar manualmente</Action></div></div>}
    </OrderCard>)}{!orders.length&&<div className="dvl-panel"><Package size={27}/><p>{kitchenRole?'Sin comandas pendientes.':'Aún no hay pedidos en esta vista.'}</p></div>}</div>
    {restaurantTab==='history'&&<div className="dvl-inline">
     {historyCursor&&<Action kind="secondary" disabled={busy||offline} onClick={()=>{setHistoryCursor(null);setOrderDetail(null)}}>Más recientes</Action>}
     {nextHistory&&<Action kind="secondary" disabled={busy||offline} onClick={()=>{setHistoryCursor(nextHistory);setOrderDetail(null)}}>Pedidos anteriores</Action>}
    </div>}
    </>}
    </div>}
   {scope==='courier'&&<CourierConsole api={api} tracking={tracking} profile={courierProfile} orders={orders} availableOrders={availableOrders} busy={busy} offline={offline}
    action={action} run={run} money={price} errorLabel={errorLabel} endSession={endLocalSession}
    openChat={(order,mode)=>setSupport({id:order.id,order,mode})}/>}
   {scope==='admin'&&<div className="dvl-stack dvl-admin-content" id="control-secciones">
    <ControlSubnavigation section={controlSection} setSection={selectControlSection} flash={flashEnabled} commercial={commercial}/>
    {controlSection==='summary'&&<ControlOverview stats={adminStats} setSection={selectControlSection}/>}
    {['operations','accounts','claims','coupons','rates','reports','audit'].includes(controlSection)&&<ControlWorkspace key={controlSection} section={controlSection}
     api={api} restaurants={adminRestaurants} offline={offline} busy={busy} run={run} money={price} errorLabel={errorLabel} setSection={selectControlSection}/>}
    {controlSection==='appReports'&&<AppFailureQueue api={api} offline={offline} selectedId={controlReport} onClearSelection={()=>setControlReport(null)}/>}
    {controlSection==='security'&&<section className="dvl-panel dvl-stack">
     <h2>Mi acceso</h2><div className="dvl-admin-identity"><span className="dvl-admin-avatar"><ShieldCheck size={23}/></span><div><strong>{session.user.displayName}</strong><small>Administrador global</small></div></div>
     <p className="dvl-muted">Administrá tu sesión y tus preferencias de acceso.</p>
     {pushConfig?.enabled&&<Action kind="secondary" disabled={busy||offline} onClick={()=>setQaPush(!pushEnabled)}>{pushEnabled?'Desactivar notificaciones':'Activar notificaciones'}</Action>}
     <Action kind="secondary" disabled={busy||offline} onClick={()=>logout()}><LogOut size={17}/> Cerrar sesión</Action>
     <a className="dvl-action secondary" href="/">Ir a Dvolada</a>
    </section>}
    {controlSection==='restaurantApplications'&&<RestaurantApplicationQueue api={api} mayActivate={mayActivateRestaurant} offline={offline}/>}
    {controlSection==='owners'&&<section className="dvl-panel dvl-stack"><h2>Invitar propietario</h2>
      <p className="dvl-muted">Seleccioná el restaurante y generá una invitación privada para su propietario.</p>
      <label>Restaurante<select value={adminSelectedId} onChange={e=>setAdminSelectedId(e.target.value)}>
       <option value="">Seleccionar</option>{adminRestaurants.filter(r=>r.plan!=='LOCAL').map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
       {adminCreatedBusiness?.plan!=='LOCAL'&&adminCreatedBusiness&&!adminRestaurants.some(r=>r.id===adminCreatedBusiness.id)&&<option value={adminCreatedBusiness.id}>{adminCreatedBusiness.name}</option>}</select></label>
     {mayActivateRestaurant&&selectedAdminBusiness&&selectedAdminBusiness.plan!=='LOCAL'&&<RestaurantActivationForm key={adminSelectedId}
      restaurantId={adminSelectedId} disabled={busy||offline} api={api}/>}
    </section>}
    {controlSection==='finance'&&<FinanceSummary api={api} money={price} offline={offline}/>}
    {controlSection==='courierDirectory'&&<CourierDirectory api={api} money={price} run={run} busy={busy} offline={offline} errorLabel={errorLabel} setSection={selectControlSection}/>}
    {controlSection==='advertising'&&<SpotManager api={api} run={run} busy={busy} offline={offline} money={price} errorLabel={errorLabel}/>}
    {controlSection==='couriers'&&<>
     {courierEmailOnboarding&&mayActivateRestaurant&&<CourierEmailApplicationQueue api={api} offline={offline}/>}
     <ManualCourier api={api} run={run} busy={busy} offline={offline}/>
     <CourierApplications api={api} run={run} busy={busy} offline={offline} errorLabel={errorLabel}/>
     <details className="dvl-panel dvl-admin-details"><summary>Vincular repartidor registrado</summary>
      <div className="dvl-grid dvl-editor"><label>ID de repartidor<input value={adminCourierId} onChange={e=>setAdminCourierId(e.target.value)} placeholder="UUID de usuario verificado"/></label>
      <Action disabled={busy||offline||adminCourierId.length<32} onClick={()=>action(()=>api.adminEnrollCourier(adminCourierId.trim()))}>Habilitar repartidor</Action></div>
     </details>
    </>}
    {controlSection==='staff'&&<section className="dvl-panel dvl-stack"><h2>Personal de restaurantes</h2>
     <label>Negocio para administrar<select value={adminSelectedId} onChange={e=>setAdminSelectedId(e.target.value)}><option value="">Seleccionar</option>{adminRestaurants.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
     <div className="dvl-grid dvl-editor">
      <label>ID de usuario registrado<input value={adminMemberId} onChange={e=>setAdminMemberId(e.target.value)} placeholder="UUID del usuario"/></label>
      <label>Rol del empleado<select value={adminStaffRole} onChange={e=>setAdminStaffRole(e.target.value)}>
       {Object.entries({owner:'Propietario',manager:'Encargado',kitchen:'Cocina',cashier:'Caja'}).map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label>
      <Action disabled={busy||offline||!selectedAdminBusiness||adminMemberId.length<32}
       onClick={()=>action(()=>api.adminAssignMember(adminSelectedId,{userId:adminMemberId.trim(),staffRole:adminStaffRole}))}>Vincular empleado</Action>
     </div></section>}
    {controlSection==='business'&&<>
     <section className="dvl-panel dvl-stack">
      <div className="dvl-admin-section-heading"><h2>Negocios afiliados</h2><button type="button" className="dvl-action" aria-expanded={adminCreateOpen} onClick={()=>setAdminCreateOpen(v=>!v)}>{adminCreateOpen?'Cerrar formulario':'+ Nuevo negocio'}</button></div>
      {adminCreateOpen&&<div className="dvl-admin-form-box"><h3>Registrar negocio</h3><p className="dvl-muted">El negocio se crea cerrado e inactivo. Podés activarlo después de verificar su afiliación.</p>
       <div className="dvl-grid dvl-editor">
        <label>Nuevo restaurante<input value={newRestaurantName} maxLength={160} onChange={e=>setNewRestaurantName(e.target.value)} placeholder="Nombre comercial"/></label>
        <label>Plan<select value={newRestaurantPlan} onChange={e=>setNewRestaurantPlan(e.target.value)}>
         <option value="ONLINE">Dvolada Cloud</option><option value="LOCAL">Dvolada Local</option><option value="PLUS">Dvolada Plus</option></select></label>
        <Action disabled={busy||offline||newRestaurantName.trim().length<2}
         onClick={async()=>{const result=await action(()=>api.adminCreateRestaurant({name:newRestaurantName,plan:newRestaurantPlan}));
          if(result){setAdminCreatedBusiness({...result.restaurant,subscription_status:result.restaurant.subscriptionStatus,online_state:result.restaurant.onlineState});setAdminSelectedId(result.restaurant.id);setAdminFee('');setNewRestaurantName('');setAdminCreateOpen(false);setAdminBusinessSearch('')}}}>Crear negocio</Action>
       </div></div>}
      <label className="dvl-admin-search">Buscar negocio<input type="search" value={adminBusinessSearch} onChange={e=>setAdminBusinessSearch(e.target.value)} placeholder="Nombre del restaurante"/></label>
      <div className="dvl-admin-business-list">{adminRestaurants.filter(r=>r.name.toLowerCase().includes(adminBusinessSearch.trim().toLowerCase())).map(r=>
       <button className={'dvl-admin-business-row '+(r.id===adminSelectedId?'selected':'')} type="button" key={r.id} aria-pressed={r.id===adminSelectedId} onClick={()=>{setAdminSelectedId(r.id);setAdminFee('');requestAnimationFrame(()=>document.getElementById('control-business-detail')?.scrollIntoView({block:'start'}))}}>
        <span className="dvl-admin-business-icon"><Store size={20}/></span><span className="dvl-admin-business-name"><strong>{r.name}</strong><small>{{ONLINE:'Cloud',LOCAL:'Local',PLUS:'Plus'}[r.plan]||r.plan} · {r.order_count??0} pedidos</small></span>
        <span className={'dvl-admin-state '+(r.subscription_status==='active'?'is-active':'')}>{r.subscription_status==='active'?'Activo':'Inactivo'}</span><ArrowRight size={16} aria-hidden="true"/>
       </button>)}
       {!adminRestaurants.some(r=>r.name.toLowerCase().includes(adminBusinessSearch.trim().toLowerCase()))&&<p className="dvl-muted">No hay negocios para esta búsqueda.</p>}
      </div>
     </section>
     {selectedAdminBusiness&&<section className="dvl-panel dvl-stack dvl-admin-business-detail" id="control-business-detail">
      <div className="dvl-admin-section-heading"><h2>{selectedAdminBusiness.name}</h2><button className="dvl-action secondary" type="button" onClick={()=>{setAdminSelectedId('');setAdminFee('')}}>Cerrar</button></div>
      <div className="dvl-admin-business-meta"><span>Plan: {{ONLINE:'Cloud',LOCAL:'Local',PLUS:'Plus'}[selectedAdminBusiness.plan]||selectedAdminBusiness.plan}</span><span>Suscripción: {selectedAdminBusiness.subscription_status==='active'?'Activa':'Inactiva'}</span><span>Operación: {{open:'Abierto',paused:'En pausa',closed:'Cerrado'}[selectedAdminBusiness.online_state]||selectedAdminBusiness.online_state}</span></div>
      <div className="dvl-inline dvl-control-actions">
       {selectedAdminBusiness.subscription_status!=='active'?<Action disabled={busy||offline} onClick={()=>action(()=>api.adminUpdateRestaurant(selectedAdminBusiness.id,{subscriptionStatus:'active'}))}>Activar suscripción</Action>:
        <Action kind="secondary" disabled={busy||offline} onClick={()=>{if(window.confirm('¿Suspender la suscripción de '+selectedAdminBusiness.name+'?'))action(()=>api.adminUpdateRestaurant(selectedAdminBusiness.id,{subscriptionStatus:'inactive'}))}}>Suspender</Action>}
       {mayActivateRestaurant&&selectedAdminBusiness.plan!=='LOCAL'&&<Action kind="secondary" onClick={()=>selectControlSection('owners')}>Invitar propietario</Action>}
       <Action kind="secondary" onClick={()=>selectControlSection('staff')}>Personal</Action>
      </div>
      {mayActivateRestaurant&&selectedAdminBusiness.plan!=='LOCAL'&&<details className="dvl-panel dvl-admin-details" open={adminCreatedBusiness?.id===selectedAdminBusiness.id||undefined}>
       <summary>Activar cuenta del propietario</summary>
       <p className="dvl-muted">Generá un código para que el propietario ingrese en Dvolada Restaurantes con su correo.</p>
       <RestaurantActivationForm key={selectedAdminBusiness.id} restaurantId={selectedAdminBusiness.id} disabled={busy||offline} api={api}/>
      </details>}
      <RestaurantContract key={selectedAdminBusiness.id} restaurant={selectedAdminBusiness} api={api} run={run} busy={busy} offline={offline} money={price} errorLabel={errorLabel} onSaved={()=>load(scope,selectedRestaurantId)}/>
      <details className="dvl-admin-details"><summary>Tarifa de envío</summary>
       <div className="dvl-grid dvl-editor">
        <label>Tarifa de envío (L)<input value={adminFee} type="number" min="0" max="1000000" step=".01"
         placeholder={(Number(selectedAdminBusiness.delivery_fee_minor||0)/100).toFixed(2)} onChange={event=>setAdminFee(event.target.value)}/></label>
        <Action disabled={busy||offline||!/^\d{1,7}(?:\.\d{1,2})?$/.test(adminFee)||Number(adminFee)>1000000}
         onClick={async()=>{if(await action(()=>api.adminUpdateRestaurant(selectedAdminBusiness.id,{deliveryFeeMinor:Math.round(Number(adminFee)*100)})))setAdminFee('')}}>Guardar tarifa</Action>
       </div>
      </details>
     </section>}
    </>}
    {controlSection==='flash'&&flashEnabled&&<FlashAdmin api={api} restaurants={adminRestaurants} busy={busy} offline={offline} run={run}/>}
    {controlSection==='settlements'&&commercial&&<section className="dvl-panel"><label>Restaurante para liquidaciones
     <select value={adminSelectedId} onChange={event=>setAdminSelectedId(event.target.value)}><option value="">Seleccionar</option>
      {adminRestaurants.filter(r=>r.plan!=='LOCAL').map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
     </select></label></section>}
    {controlSection==='settlements'&&commercial&&adminRestaurants.some(r=>r.id===adminSelectedId&&r.plan!=='LOCAL')&&
     <SettlementPanel key={'central-'+adminSelectedId} api={api} restaurant={adminSelectedId} central
      run={run} busy={busy} offline={offline} money={price} errorLabel={errorLabel}/>}
    {controlSection==='affiliationAudit'&&<section className="dvl-panel"><h2>Actividad de afiliación</h2>
     <Action kind="secondary" disabled={busy||offline}
      onClick={()=>run(async()=>{const data=await api.adminAudit();setAudit(data.events)},{refresh:false})}>Consultar actividad</Action>
     {audit&&<ul className="dvl-search-results">{audit.map(event=><li className="dvl-row" key={event.id}>
      <div><strong>{auditLabels[event.action]||event.action}</strong><small>{[event.actor_name,event.restaurant_name].filter(Boolean).join(' · ')}</small></div>
      <time dateTime={new Date(event.created_at*1000).toISOString()}>{new Date(event.created_at*1000).toLocaleString('es-HN')}</time>
     </li>)}</ul>}
     {audit?.length===0&&<p>Aún no hay actividad administrativa.</p>}
    </section>}
    </div>}
   <footer className="dvl-footer"><span className="dvl-powered">Powered by <img src={import.meta.env.BASE_URL+'file_00000000e77081fd8cf8ee8349e461b6.png'} alt="Nexora Systems" /></span><span>Acceso seguro · Dvolada Online</span></footer>
  </>}
  </main></div>;
}
