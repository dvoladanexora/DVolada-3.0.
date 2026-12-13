// Shared by the React build and the branding-only update of deployed app shells.
// This changes presentation only: no API requests, authentication or storage writes.
const version='v1.0.2';
const names={customer:'Dvolada Cliente',restaurant:'Dvolada Restaurantes',courier:'Dvolada Repartidores',control:'Dvolada Control'};
function roleAtLocation(){
 const path=location.pathname;
 if(/^\/restaurantes(?:\/|$)/.test(path))return 'restaurant';
 if(/^\/repartidores(?:\/|$)/.test(path))return 'courier';
 if(/^\/cuenta\/?$/.test(path)&&new URLSearchParams(location.search).get('panel')==='control')return 'control';
 return 'customer';
}
const directory='/branding/'+version+'/';
const iconFor=role=>role==='control'?directory+'control-icon.png':'/'+({customer:'cliente',restaurant:'restaurantes',courier:'repartidores'}[role])+'/icon-512.png';
const candidates='img.dvl-official-logo,img.dv-restaurant-welcome-logo,.dvl-admin-brand img,.brand img,img.dv-brand-full,.dv-brand-mark img,img[alt="Dvolada"],img[data-dvolada-brand]';
function applyImage(image,role){
 if(!image.matches(candidates))return;
 const kind=image.closest('.dv-brand-mark')?'icon':'logo';
 const src=kind==='icon'?iconFor(role):directory+role+'-logo.webp';
 if(image.getAttribute('src')!==src)image.setAttribute('src',src);
 image.dataset.dvoladaBrand=role;image.dataset.dvoladaBrandKind=kind;
 image.classList.add('dvolada-role-logo');image.alt=names[role];
 image.decoding='async';
}
function scan(root){
 const role=roleAtLocation();
 if(root instanceof HTMLImageElement)applyImage(root,role);
 if(root.querySelectorAll)for(const image of root.querySelectorAll(candidates))applyImage(image,role);
}
function install(){
 if(document.documentElement.dataset.dvoladaBranding===version)return;
 document.documentElement.dataset.dvoladaBranding=version;
 const role=roleAtLocation();document.title=names[role];
 let apple=document.querySelector('link[rel="apple-touch-icon"]');
 if(!apple){apple=document.createElement('link');apple.rel='apple-touch-icon';document.head.append(apple)}
 apple.href=iconFor(role);
 scan(document);
 const pending=new Set();let scheduled=false;
 const observer=new MutationObserver(changes=>{
  for(const change of changes){
   if(change.type==='attributes')pending.add(change.target);
   else for(const node of change.addedNodes)if(node.nodeType===1)pending.add(node);
  }
  if(!pending.size||scheduled)return;
  scheduled=true;queueMicrotask(()=>{scheduled=false;const nodes=[...pending];pending.clear();for(const node of nodes)if(node.isConnected)scan(node)});
 });
 observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
 window.addEventListener('popstate',()=>scan(document));
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
 else install();
}
