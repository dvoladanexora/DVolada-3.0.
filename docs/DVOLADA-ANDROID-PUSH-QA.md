# Dvolada Android 1.0.5 — piloto de push en QA

Parte de `ffbf710` e incorpora `091228c` (destinos GPS). No modifica Oficial.
Los paquetes y el certificado son los mismos de las versiones 1.0.3 y 1.0.4.

## Compilación

- Proyecto Gradle: `mobile-push-android`.
- JDK 21, Gradle 8.13, Android SDK/build-tools 36, AGP 8.10.1.
- Ejecutar `python3 mobile-push-android/prepare.py` para copiar los iconos y
  logos originales desde `public/branding/v1.0.2`.
- Variables privadas: `DVOLADA_ANDROID_KEYSTORE`, `DVOLADA_ANDROID_KEY_PASSWORD`.
- `gradle --no-daemon assembleRelease` produce los tres sabores firmados.
- OneSignal `core` y `notifications` 5.11.1. No se incluyen módulos de publicidad,
  ubicación de OneSignal ni mensajes dentro de la app. El GPS de Dvolada usa
  sus permisos y flujos existentes.
- `DVOLADA_FIREBASE_CLIENT_CONFIG` admite un `google-services.json` de cliente
  para aplicar el plugin de Google Services. En este piloto no se logró obtener
  ese archivo por CLI; usa el registro FCM compatible del SDK OneSignal. Queda
  pendiente incorporar la configuración cliente propia para el registro FID.
  El JSON de cuenta de servicio es secreto y se carga solo en OneSignal.

## Consentimiento e identidad

El SDK se inicializa en `PushApplication` y requiere consentimiento. El permiso
se solicita al pulsar Activar notificaciones, dentro de una sesión autenticada.
La identidad se obtiene del servidor de QA y utiliza JWT ES256 temporal.
Solo se guarda la preferencia de la cuenta, nunca su JWT en localStorage.

El puente AndroidX acepta únicamente el frame principal del origen HTTPS exacto
QA. Rechaza identidades de otro rol. Un contador invalida el resultado de un
permiso que termine después de desactivar o cambiar de sesión. Desactivar
hace opt-out, borra avisos y desvincula esta instalación; no afecta otros equipos.
El clic de un aviso abre la actividad propia, sin aceptar URL arbitraria.

## Despliegue de Pruebas

El Worker `dvolada-qa-native-ui` contiene únicamente archivos estáticos de la
interfaz del piloto. Se conecta desde `dvolada-qa` mediante el binding de servicio
`DVOLADA_QA_NATIVE_UI`; la URL de la app sigue siendo la misma de QA.

`QA_NATIVE_PUSH_IDENTITY_ENABLED=true` permite vincular la instalación sin
activar envíos de pedidos. El adaptador consulta `/api/v1/auth/me` en el Worker
vigente y deriva usuario, rol y pertenencia desde esa respuesta autenticada.
Rechaza Control, cambios de audiencia y orígenes ajenos.

La interfaz nueva se entrega solo al User-Agent `DvoladaAndroid/1.0.5`. Las API,
el frontend del navegador, los secretos, los límites y Control se conservan.
El empaquetador comprueba el hash de la versión existente antes de publicar.
`package-native-push-worker.mjs` debe ejecutarse contra la descarga vigente del
Worker, no contra una copia vieja. Si ya existe un adaptador push, revisarlo;
no volver a envolverlo automáticamente.

Compilar la interfaz del piloto con:

```
VITE_DVOLADA_LIVE_MODE=true VITE_DVOLADA_API_URL='' VITE_DVOLADA_ASSET_BASE=/native/push-ui/v1.0.5/ npm run build
```

El SDK también requiere un Android System WebView con WebMessageListener.
Si falta, se conserva el control de permiso y prueba local de la versión anterior.
La app no activa Web Push dentro de WebView.

## Estado de la entrega

- Compilación release y lint vital correctos para las tres APK.
- Certificado, paquetes, versión, alineación, iconos, logos y presencia del SDK
  OneSignal/FCM comprobados en las APK generadas.
- 75 pruebas del backend y 16 pruebas de consentimiento, identidad y GPS aprobadas.
- Interfaz simulada: activar/desactivar avisos en tres roles, chats en seis
  direcciones, botón flotante móvil, reportes y cola de Control aprobados.
- Estas simulaciones no ejecutan Android ni reciben una notificación FCM.
- Pendiente recepción real con APK cerrada en teléfono y comprobación del clic.
- `QA_ORDER_PUSH_ENABLED` permanece desactivado y falta el secreto de envío
  `QA_ONESIGNAL_REST_API_KEY`. No se declara probado el push de pedidos.

Para el piloto: actualizar sobre la APK anterior, iniciar sesión, abrir los
ajustes de notificaciones y activarlas. En Clientes: Mi cuenta → Preferencias
 de notificaciones. Comprobar la suscripción Android en OneSignal y enviar solo
un aviso de prueba al dispositivo seleccionado. Cerrar normalmente la app y
registrar recepción en el teléfono; después verificar que tocarlo abre su APK.

No activar los envíos transaccionales hasta completar la configuración del
secreto REST y las pruebas de destinatarios, logout, reasignación y duplicados.
