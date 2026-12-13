// Public commercial offer, separate from account-specific contracts and settlements.
export const dvoladaOffer=Object.freeze({
 commissionPercent:4,
 trialDays:15,
 activation:Object.freeze({ONLINE:1000,LOCAL:1000,PLUS:1500}),
 reference:Object.freeze({name:'PedidosYa Honduras',promotionalPercent:10,url:'https://socios.pedidosya.com.hn/es'})
});
export const hnPrice=value=>'L '+Number(value).toLocaleString('en-US',{maximumFractionDigits:0});
