const coord=/^(-?\d{1,3}(?:\.\d{1,12})?)\s*,\s*(-?\d{1,3}(?:\.\d{1,12})?)$/;
export function validDeliveryPoint(point){
 return Number.isFinite(point?.latitude)&&Number.isFinite(point?.longitude)&&Math.abs(point.latitude)<=90&&Math.abs(point.longitude)<=180;
}
export function parseDeliveryPoint(input){
 const v=String(input??'').trim();
 if(!v||v.length>700)return null;
 let pair=v;
 if(!coord.test(pair)){
  try{
   const url=new URL(v);
   if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
   if(['www.google.com','maps.google.com','google.com'].includes(url.hostname)&&/^\/maps(?:\/|$)/.test(url.pathname)){
    pair=url.searchParams.get('query')??url.searchParams.get('q')??url.searchParams.get('destination')??url.pathname.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/)?.slice(1,3).join(',')??'';
   }else if(url.hostname==='www.openstreetmap.org'&&url.searchParams.has('mlat')&&url.searchParams.has('mlon')){
    pair=url.searchParams.get('mlat')+','+url.searchParams.get('mlon');
   }else return null;
  }catch{return null;}
 }
 const m=coord.exec(pair);if(!m)return null;
 const point={latitude:Number(m[1]),longitude:Number(m[2])};
 return validDeliveryPoint(point)?point:null;
}
export function googleDestinationUrl(destination) {
 return 'https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination:validDeliveryPoint(destination)?destination.latitude+','+destination.longitude:destination});
}
