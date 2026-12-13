import React from 'react';
import {dvoladaOffer,hnPrice} from '../dvolada-pricing.js';

export default function RestaurantOffer(){
 const {commissionPercent,trialDays,activation,reference}=dvoladaOffer;
 return <details className="surface dv-restaurant-offer">
  <summary><strong>{commissionPercent}% de comisión en Online</strong> · Ver planes y comparación</summary>
  {globalThis.location?.hostname==='dvolada-qa.dvoladanexora.workers.dev'&&<p role="note">Precios anunciados para el lanzamiento. No se aplican a los cobros de este entorno de pruebas.</p>}
  <p>Por cada L 100 en ventas por Dvolada Online, la comisión es de L {commissionPercent}.</p>
  <ul>
   <li><strong>Dvolada Cloud / Online:</strong> {hnPrice(activation.ONLINE)} de activación.</li>
   <li><strong>Dvolada Local:</strong> {hnPrice(activation.LOCAL)} de activación.</li>
   <li><strong>Dvolada Plus:</strong> {hnPrice(activation.PLUS)} de activación. El {commissionPercent}% aplica a las ventas por Online.</li>
  </ul>
  <p><strong>{trialDays} días de prueba gratis</strong> en cualquiera de los tres planes.</p>
  <p>Solo para comparar la comisión: Dvolada Online anuncia {commissionPercent}%, y <a href={reference.url} target="_blank" rel="noopener noreferrer">{reference.name}</a> anuncia una promoción de {reference.promotionalPercent}%. Los planes, cargos y condiciones pueden variar.</p>
 </details>;
}
