export const DVOLADA_APPS = Object.freeze([
  Object.freeze({audience:'customer', path:'/cliente/', name:'Dvolada Cliente', shortName:'Dvolada Cliente', description:'Pedí comida y seguí tu entrega.', color:'#f26732', icon:'bag'}),
  Object.freeze({audience:'restaurant', path:'/restaurantes/', name:'Dvolada Restaurantes', shortName:'Restaurantes', description:'Administrá el menú y atendé los pedidos de tu restaurante.', color:'#b74722', icon:'store'}),
  Object.freeze({audience:'courier', path:'/repartidores/', name:'Dvolada Repartidores', shortName:'Repartidores', description:'Recibí, recogé y entregá tus pedidos asignados.', color:'#224d63', icon:'bike'}),
]);
export const CUSTOMER_ACCOUNT='/cliente/cuenta/';
export function appAt(pathname){
 return DVOLADA_APPS.find(a=>pathname===a.path||pathname===a.path.slice(0,-1)||
  (a.audience==='customer'&&[CUSTOMER_ACCOUNT,CUSTOMER_ACCOUNT.slice(0,-1)].includes(pathname)))||null;
}

// External role links lead to separate installable app scopes, never to the legacy multipanel.
const businessPages=new Set(['affiliate','partner-login','business','partner-plus','partner-hub']);
const courierPages=new Set(['courier','courier-login','delivery-panel','driver']);
export function dvoladaRoleDestination(page){
 if(businessPages.has(page))return '/restaurantes/?mode='+(page==='affiliate'?'affiliate':'login');
 if(courierPages.has(page))return '/repartidores/?mode='+(page==='courier'?'register':'login');
 return null;
}
