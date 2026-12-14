const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const weekdays=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const validPeriod=(period)=>Array.isArray(period)&&period.length===2&&period.every(hour=>typeof hour==='string'&&clock.test(hour))&&period[0]<period[1];
export function customerRestaurantProfile(row,id){
 if(!row||row.id!==id)return {liveProfile:true};
 let raw=row.hours;
 if(typeof raw==='string')try{raw=JSON.parse(raw)}catch{raw=null}
 const published=Array.isArray(raw)&&raw.length===7&&raw.every(p=>p===null||validPeriod(p));
 const hours=published?Object.fromEntries(raw.map((period,i)=>[(i+1)%7,period?{open:period[0],close:period[1]}:{closed:true}])):undefined;
 const records=published?raw.map((p,i)=>[weekdays[i],p?p[0]+' – '+p[1]:'Cerrado']):null;
 const valid=(n,bound)=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=bound;
 const location=valid(row.latitude,90)&&valid(row.longitude,180)?[row.latitude,row.longitude].join(','):null;
 const media='/api/v1/catalog/photos/'+encodeURIComponent(id)+'?storefront=';
 return {liveProfile:true,description:typeof row.description==='string'?row.description:'',address:typeof row.address==='string'?row.address:'',
  hours,hourRecords:records,mapUrl:location?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(location):null,
  logoImage:row.logoUrl===media+'logo'?row.logoUrl:null,coverImage:row.coverUrl===media+'cover'?row.coverUrl:null};
}
