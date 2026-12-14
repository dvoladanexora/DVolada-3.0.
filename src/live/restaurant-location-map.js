export const MAP_LAT=85.05112878;
export const HONDURAS_MAP_START={latitude:14.41,longitude:-88.96};
export function mapPoint(v){
 if(typeof v?.latitude!=='number'||typeof v?.longitude!=='number'||!Number.isFinite(v.latitude)||!Number.isFinite(v.longitude)||
    Math.abs(v.latitude)>90||Math.abs(v.longitude)>180)return null;
 return {latitude:Math.round(v.latitude*1e6)/1e6,longitude:Math.round(v.longitude*1e6)/1e6};
}
export function projectPin(point,zoom){
 const n=256*2**zoom,phi=Math.max(-MAP_LAT,Math.min(MAP_LAT,point.latitude))*Math.PI/180;
 return {x:(point.longitude+180)/360*n,y:(1-Math.asinh(Math.tan(phi))/Math.PI)*n/2};
}
export function unprojectPin(x,y,zoom){
 const n=256*2**zoom,wrap=((x%n)+n)%n;
 return mapPoint({longitude:360*wrap/n-180,latitude:180/Math.PI*Math.atan(Math.sinh(Math.PI*(1-2*Math.max(0,Math.min(n,y))/n)))});
}
export function visibleTiles(point,zoom,width,height){
 if(!width||!height)return [];
 const {x,y}=projectPin(point,zoom),left=x-width/2,top=y-height/2,n=2**zoom,out=[];
 for(let i=Math.floor(left/256);i<=Math.floor((left+width-1)/256);i++)for(let j=Math.floor(top/256);j<=Math.floor((top+height-1)/256);j++){
  if(j>=0&&j<n)out.push({id:zoom+'/'+i+'/'+j,x:i*256-left,y:j*256-top,url:'https://tile.openstreetmap.org/'+zoom+'/'+((i%n+n)%n)+'/'+j+'.png'});
 }
 return out;
}
