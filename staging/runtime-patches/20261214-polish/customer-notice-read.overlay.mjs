function __dvCustomerNoticeRead(base) {
 const clientPath=/^\/qa-app-assets-20261214-r1\/(?:cw|cn)\/index-C28-hW_W\.js$/;
 const hook=String.raw`
function __dvNoticeObserve(panel,record) {
 if(!panel||typeof IntersectionObserver!=="function"||typeof MutationObserver!=="function")return;
 const seen=new Set(), observed=new Set();
 const selector='button.dv-notification-item.unread[data-dv-notice-id]';
 const observer=new IntersectionObserver(entries=>{
  if(document.hidden||!panel.isConnected)return;
  const ids=[];
  for(const entry of entries){
   const el=entry.target,id=el.dataset.dvNoticeId;
   if(!entry.isIntersecting||entry.intersectionRatio<.6||!panel.contains(el)||!el.matches(selector)||!id||seen.has(id))continue;
   seen.add(id);ids.push(id);observer.unobserve(el);
  }
  if(ids.length)record(ids);
 },{threshold:.6});
 const sync=()=>{
  const visible=new Set(panel.querySelectorAll(selector));
  for(const el of observed)if(!visible.has(el)){observer.unobserve(el);observed.delete(el)}
  if(document.hidden)return;
  for(const el of visible)if(!observed.has(el)&&!seen.has(el.dataset.dvNoticeId)){observed.add(el);observer.observe(el)}
 };
 const visibility=()=>{observer.disconnect();observed.clear();sync()};
 const changes=new MutationObserver(sync);
 changes.observe(panel,{childList:true,subtree:true});
 document.addEventListener("visibilitychange",visibility);
 sync();
 return ()=>{observer.disconnect();changes.disconnect();document.removeEventListener("visibilitychange",visibility)};
}
`;
 const stateEnd='[Bn,dr]=m.useState(()=>typeof Notification<"u"?Notification.permission:"unsupported");';
 const entry='key:l.id,className:"dv-notification-item "+(ks.includes(l.id)?"":"unread")';
 const panel='className:"dv-notification-panel",role:"region"';
 const individual=/const N=\[\.\.\.new Set\(\[\.\.\.ks,l\.id\]\)\];Xo\(N\);try\{localStorage\.setItem\("dv_read_notifications",JSON\.stringify\(N\)\)\}catch\{\}/g;
 const states=stateEnd+`const __dvNoticePanel=m.useRef(null),__dvReadMemo=m.useRef(ks);
 function __dvMarkVisible(ids){const past=__dvReadMemo.current,next=[...new Set([...past,...ids])];if(next.length===past.length)return;__dvReadMemo.current=next;Xo(next);try{localStorage.setItem("dv_read_notifications",JSON.stringify(next))}catch{}}
 m.useEffect(()=>oo?__dvNoticeObserve(__dvNoticePanel.current,__dvMarkVisible):undefined,[oo]);`;
 return {...base,async fetch(req,env,ctx){
  const out=await base.fetch(req,env,ctx);
  const url=new URL(req.url);
  if(url.hostname!=='dvolada-qa.dvoladanexora.workers.dev'||req.method!=='GET'||!clientPath.test(url.pathname)||!out.ok||!out.headers.get('content-type')?.includes('javascript'))return out;
  const input=await out.text();
  const headers=new Headers(out.headers);
  for(const h of ['content-length','content-encoding'])headers.delete(h);
  const n=(part)=>input.split(part).length-1;
  if(n(stateEnd)!==1||n(panel)!==1||n(entry)!==2||[...input.matchAll(individual)].length!==2)return new Response(input,{status:out.status,headers});
  const next=hook+input.replace(stateEnd,states).replace(panel,'ref:__dvNoticePanel,'+panel)
   .replaceAll(entry,'key:l.id,"data-dv-notice-id":l.id,className:"dv-notification-item "+(ks.includes(l.id)?"":"unread")')
   .replace(individual,'__dvMarkVisible([l.id]);');
  for(const h of ['etag','last-modified'])headers.delete(h);
  headers.set('cache-control','no-store');
  return new Response(next,{status:out.status,headers});
 }};
}
