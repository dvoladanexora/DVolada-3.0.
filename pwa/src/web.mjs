if('serviceWorker' in navigator && location.origin!=='null') {
 navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
}
