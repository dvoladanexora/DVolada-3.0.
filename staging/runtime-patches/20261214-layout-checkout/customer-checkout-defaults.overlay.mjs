function __dvCheckoutDefaults(base){
 const paths=/^\/qa-app-assets-20261214-r\d+\/(?:cw|cn)\/index-C28-hW_W\.js$/;
 const blocks=[
 ['function Oy({c:n,locked:i,editingLocked:o}){',
 `function __dvContactPhone(raw){const s=String(raw??"").trim();if(!/^[+0-9 ().-]*$/.test(s))return "";const d=s.replace(/\\D/g,"");return /^\\d{8}$/.test(d)?d:/^504\\d{8}$/.test(d)?d.slice(3):""}
 function __dvSavedAccountLocations({account}){const [open,setOpen]=m.useState(false),[ref,setRef]=m.useState(""),[pin,setPin]=m.useState(null);
 return e.createElement("details",{className:"dv-batch3-box",onToggle:ev=>setOpen(ev.currentTarget.open)},
 e.createElement("summary",null,"Mis ubicaciones (Casa, Trabajo y otras)"),
 open&&e.createElement(e.Fragment,null,e.createElement("p",null,"Estas ubicaciones se guardan en tu cuenta y aparecen al hacer pedidos."),
 e.createElement(Oy,{c:{deliveryAddress:ref,setDeliveryAddress:setRef,destination:pin,setDestination:setPin,loadDestinations:account.loadDestinations,saveDestination:account.saveDestination,deleteDestination:account.deleteDestination},locked:account.busy||account.offline,editingLocked:account.busy||account.offline,profileMode:true})))}
 function Oy({c:n,locked:i,editingLocked:o,profileMode:__dvLocationsProfile=false}){const [__dvMapOpen,__dvMapShow]=m.useState(false),[__dvMapCenter,__dvMapCenterSet]=m.useState(kf),[__dvMapZoom,__dvMapZoomSet]=m.useState(15);`],
 ['"aria-label":"Ubicación de entrega"},e.createElement("label"',
 `"aria-label":__dvLocationsProfile?"Ubicaciones de mi cuenta":"Ubicación de entrega"},
 p.length>0&&e.createElement("div",{className:"dv-address-quick",role:"group","aria-label":"Mis ubicaciones"},p.map(q=>e.createElement("button",{key:q.id,type:"button",disabled:o||P,className:u===q.id?"active":"", "aria-pressed":u===q.id,onClick:()=>{__dvMapShow(false);L(q.id)}},q.label))),
 e.createElement("label"`],
 ['"Usar mi ubicación"),e.createElement("details",null,e.createElement("summary",null,"Pegar coordenadas o enlace de mapa")',
 `"Usar mi ubicación"),
 e.createElement("button",{type:"button",className:"secondary",disabled:o||P,onClick:()=>{if(__dvMapOpen){__dvMapShow(false);return}__dvMapCenterSet(h||n.destination||kf);__dvMapZoomSet(h||n.destination?17:15);__dvMapShow(true)}},__dvMapOpen?"Cerrar mapa":"Elegir en el mapa"),
 __dvMapOpen&&e.createElement(sy,{center:__dvMapCenter,zoom:__dvMapZoom,setCenter:__dvMapCenterSet,setZoom:__dvMapZoomSet,draft:h||n.destination,setDraft:v,disabled:o}),
 e.createElement("details",null,e.createElement("summary",null,"Pegar coordenadas o enlace de mapa")`],
 ['j({latitude:h.latitude,longitude:h.longitude}),v(null),g("")',
  'j({latitude:h.latitude,longitude:h.longitude}),v(null),g(""),__dvMapShow(false)'],
 ['p.length>0&&e.createElement(e.Fragment,null,e.createElement("label",null,"Mis ubicaciones",e.createElement("select",{value:u,disabled:o||P,onChange:q=>L(q.target.value)},e.createElement("option",{value:""},"Elegí Casa, Trabajo u otra"),p.map(q=>e.createElement("option",{key:q.id,value:q.id},q.label)))),u&&e.createElement("button",{type:"button",className:"secondary",disabled:i||P,onClick:F},"Quitar de guardadas"))',
  '__dvLocationsProfile&&u&&e.createElement("button",{type:"button",className:"secondary",disabled:i||P,onClick:F},"Quitar de guardadas")'],
 ['n.destination&&e.createElement("details",null,e.createElement("summary",null,"Guardar este punto")',
  '__dvLocationsProfile&&n.destination&&e.createElement("details",{open:true},e.createElement("summary",null,"Guardar este punto")'],
 ['savedAddresses:ma,onSaveAddress:cl,onSelectAddress:ln,profile:rt,customerBudget:',
  'savedAddresses:ma,onSaveAddress:cl,onSelectAddress:ln,profile:Ke(v,{}),customerBudget:'],
 ['var L,x,F,q,B,ne;const[P,k]=m.useState(!1),I=n.busy||n.offline,R=I||!!n.pendingKey,T=n.subtotal',
 `var L,x,F,q,B,ne;const __dvCheckoutOpened=m.useRef(false),__dvCheckoutEdited=m.useRef(false);m.useEffect(()=>{__dvCheckoutOpened.current=false;__dvCheckoutEdited.current=false},[n.restaurantId,n.cart.length===0]);const[P,k]=m.useState(!1);m.useEffect(()=>{const p=__dvContactPhone(n.accountPhone);if(__dvCheckoutOpened.current&&!__dvCheckoutEdited.current&&!n.pendingKey&&p&&n.phone!==p)n.setPhone(p)},[n.accountPhone]);const I=n.busy||n.offline,R=I||!!n.pendingKey,T=n.subtotal`],
 ['n.pendingKey||(!n.phone&&(f!=null&&f.phone)&&n.setPhone(f.phone.replace(/\\D/g,"").slice(-8)),!n.deliveryAddress&&(f!=null&&f.address)&&n.setDeliveryAddress(f.address)),k(!0)',
 `if(!n.pendingKey&&!__dvCheckoutOpened.current){__dvCheckoutOpened.current=true;n.setPhone(__dvContactPhone(n.accountPhone)||__dvContactPhone(f?.phone));if(!n.deliveryAddress&&!n.destination&&f?.address)n.setDeliveryAddress(f.address)}k(!0)`],
 ['e.createElement("input",{inputMode:"numeric",autoComplete:"tel-national",value:n.phone,disabled:I,onChange:J=>n.setPhone(J.target.value.replace(/\\D/g,"").slice(0,8))})),n.deliveryMethod',
  'e.createElement("input",{type:"tel",inputMode:"numeric",autoComplete:"tel-national",value:n.phone,disabled:I,onChange:J=>{__dvCheckoutEdited.current=true;n.setPhone(J.target.value.replace(/\\D/g,"").slice(0,8))}}),e.createElement("small",null,"Si lo cambiás aquí, se aplica solo a este pedido.")),n.deliveryMethod'],
 ['En,phone:Hr,setPhone:cs,deliveryAddress:Hs',
  'En,phone:Hr,accountPhone:__dvVerifiedContact?.id===lt?__dvVerifiedContact.phone:re.user.phone,setPhone:cs,deliveryAddress:Hs'],
 ['Xn(""),Ce([]),Yn(""),Vs(""),zo(null),Aa(null),ha(p?"Pedido de prueba confirmado."',
  'Xn(""),Ce([]),Yn(""),Vs(""),cs(""),vn(""),zo(null),Aa(null),ha(p?"Pedido de prueba confirmado."'],
 ['e.createElement("div",{className:"dv-address-manager"},e.createElement("h3",null,"Mis direcciones guardadas")',
  'c&&c.accountPhone&&e.createElement("p",{className:"disclaimer"},"Teléfono de la cuenta para pedidos: ",c.accountPhone),c&&e.createElement(__dvSavedAccountLocations,{account:c}),e.createElement("div",{className:"dv-address-manager"},e.createElement("h3",null,"Mis direcciones de este dispositivo")'],
 ['"Personalizá tus datos y preferencias. El nombre se sincroniza con tu cuenta; la foto y las direcciones se guardan en este dispositivo."',
  '"Tu nombre y las ubicaciones con pin se sincronizan con tu cuenta. Tu foto y las direcciones solo de texto se guardan en este dispositivo."'],
 [",n.deliveryMethod===\"delivery\"&&e.createElement(e.Fragment,null,e.createElement(\"label\",null,\"Direcciones guardadas\",e.createElement(\"select\",{disabled:R,value:c.includes(n.deliveryAddress)?n.deliveryAddress:\"\",onChange:J=>{J.target.value&&(n.setDestination(null),v(J.target.value))}},e.createElement(\"option\",{value:\"\"},\"Elegí una dirección\"),c.map(J=>e.createElement(\"option\",{key:J,value:J},J)))),e.createElement(\"button\",{className:\"secondary\",disabled:R||n.deliveryAddress.trim().length<8,onClick:()=>h(n.deliveryAddress)},\"Guardar dirección\"),e.createElement(\"div\",{className:\"dv-address-quick\"},c.slice(0,4).map((J,O)=>e.createElement(\"button\",{type:\"button\",disabled:R,className:n.deliveryAddress===J?\"active\":\"\",key:J,onClick:()=>{n.setDestination(null),v(J)}},O===0?\"Casa\":O===1?\"Trabajo\":\"Otra dirección\",\" · \",J))))",""],
 ['rt.phone&&(wr(rt.phone),c&&c.setPhone(rt.phone.replace(/\\D/g,"").slice(-8)))','rt.phone&&wr(rt.phone)'],
 ['?re.user.id:null;m.useEffect(()=>{lt&&Po(lt,',
  `?re.user.id:null;const [__dvVerifiedContact,__dvSetVerifiedContact]=m.useState(null);
  m.useEffect(()=>{if(!lt||te||!ae||__dvVerifiedContact?.id===lt)return;let active=true;ae.clientProfile().then(result=>{if(active)__dvSetVerifiedContact({id:lt,phone:result?.phone??result?.profile?.phone??re.user.phone??""})}).catch(()=>{});return ()=>{active=false}},[lt,te,ae]);
  m.useEffect(()=>{lt&&Po(lt,`],

 ];
 return {...base,async fetch(req,env,ctx){
  const out=await base.fetch(req,env,ctx);
  const u=new URL(req.url);
  if(u.hostname!=="dvolada-qa.dvoladanexora.workers.dev"||req.method!=="GET"||!paths.test(u.pathname)||!out.ok||!out.headers.get("content-type")?.includes("javascript"))return out;
  const body=await out.text();
  const h=new Headers(out.headers);for(const k of ["content-length","content-encoding"])h.delete(k);
  if(!blocks.every(([prev])=>body.split(prev).length===2))return new Response(body,{status:out.status,headers:h});
  let next=body;
  for(const [prev,replacement] of blocks)next=next.replace(prev,()=>replacement);
  for(const k of ["etag","last-modified"])h.delete(k);
  h.set("cache-control","no-store");
  return new Response(next,{status:out.status,headers:h});
 }};
}
