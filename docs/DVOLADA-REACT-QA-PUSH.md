# Web Push en React QA

El origen exacto es https://dvolada-qa.dvoladanexora.workers.dev. La app OneSignal de Pages sigue vinculada a https://dvolada-web-staging.pages.dev.

Para activar suscripciones en React QA, crear una app OneSignal de prueba para el origen React, habilitar Token Identity Verification para External ID y guardar su clave ES256 en el secreto Worker `QA_ONESIGNAL_SIGNING_KEY`. Configurar `QA_ONESIGNAL_APP_ID`, `QA_ONESIGNAL_ORIGIN` y confirmar la verificación en el panel antes de poner `QA_ONESIGNAL_IDENTITY_VERIFIED=true`. Las rutas de diagnóstico usan HTTPS. Sin esa configuración `/push-config` devuelve `enabled:false` y el cliente no inicializa el SDK.

El service worker de empuje tiene scope `/push/onesignal/`. El de la aplicación conserva el scope `/`. Las identidades se firman a partir de la sesión autenticada, caducan en cinco minutos y están separadas por cuenta. El navegador recibe únicamente el App ID público y un JWT temporal. El permiso del navegador se revoca desde la configuración del sitio. La acción Desactivar en React también desuscribe y desvincula la sesión de la app OneSignal.

Antes de activar envíos transaccionales, vincular cada evento de pedido con su audiencia obtenida de D1. Verificar en dos perfiles de navegador separados que un destinatario recibe una sola notificación, que los demás perfiles no la reciben y que en el dispositivo que revocó el permiso no se entrega. Mantener desactivados los envíos de pedidos mientras falte esa evidencia.

## Avisos de pedidos y Android

- Para habilitar la interfaz web, además de verificar identidad, deben estar configurados el canal web en OneSignal, el secreto Worker `QA_ONESIGNAL_REST_API_KEY` y los interruptores QA `QA_PUSH_ALLOWED` y `QA_ORDER_PUSH_ENABLED`. Mantener separados QA, beta y Oficial. No guardar claves privadas en el repositorio, la APK o el chat.
- Los avisos salen de cambios de pedido confirmados. El servidor deriva cuenta y rol del destinatario, descarta ofertas de reparto obsoletas y conserva la clave de deduplicación al reintentar. El mensaje de pantalla bloqueada no incluye datos del pedido ni del cliente.
- La próxima APK de prueba incluye el permiso nativo de Android y una notificación **local**, no el transporte remoto. Aún hay que integrar el SDK Android de OneSignal con identidad verificada, configurar FCM para los identificadores de las tres apps y compilar con las firmas ya usadas. La APK no debe activar Web Push en WebView. Control no recibe avisos de pedidos en este alcance.
- Piloto: pedido sintético; comprador, otro comprador sin vínculo, restaurante, repartidor asignado y otro repartidor. Probar activado/desactivado, salida de sesión, reasignación, un solo aviso por evento, bloqueo de pantalla y que tocar el aviso no lance Chrome desde la APK.
