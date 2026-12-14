(()=>{'use strict';
 if(location.pathname!=='/repartidores/'||!window.visualViewport||!window.MutationObserver)return;
 const v=window.visualViewport,media=matchMedia('(max-width:760px)');let active=null,frame=0;
 function clear(d){if(!d)return;d.removeAttribute('data-pin-visible');d.style.removeProperty('--dv-pin-top');d.style.removeProperty('--dv-pin-height');}
 function update(){frame=0;const next=media.matches?document.querySelector('dialog.dvl-courier-pin-dialog[open]'):null;
 if(active!==next)clear(active);active=next;if(!active)return;
 // Allow deliberate accessibility zoom and do not force the global page scale.
 if(Math.abs(v.scale-1)>.025){clear(active);return;}
 const h=Math.round(v.height),top=Math.round(v.offsetTop);if(h<100){clear(active);return;}
 active.style.setProperty('--dv-pin-height',h+'px');active.style.setProperty('--dv-pin-top',top+'px');active.setAttribute('data-pin-visible','');
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(update);}
 new MutationObserver(changes=>{if(changes.some(c=>c.type==='attributes'?c.target.matches?.('dialog.dvl-courier-pin-dialog'):Array.from(c.addedNodes).concat(Array.from(c.removedNodes)).some(n=>n.nodeType===1&&(n.matches('dialog.dvl-courier-pin-dialog')||n.querySelector('dialog.dvl-courier-pin-dialog')))))schedule();}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
 v.addEventListener('resize',schedule,{passive:true});v.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});schedule();
})();