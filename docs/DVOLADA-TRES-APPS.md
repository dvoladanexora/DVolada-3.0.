# Dvolada Online: tres apps instalables
Estado: candidato local; no desplegado.

| App | Entrada | Qué puede hacer |
| --- | --- | --- |
| Dvolada Cliente | `/cliente/` | Explorar, pedir y seguir sus propios pedidos. Cuenta y carrito siguen dentro de `/cliente/cuenta/`. |
| Dvolada Restaurantes | `/restaurantes/` | Administrar menú, aceptar y preparar pedidos. Cada empleado conserva sus permisos y puede operar únicamente sus restaurantes asignados. |
| Dvolada Repartidores | `/repartidores/` | Solicitar acceso o gestionar sus entregas según su autorización. Una solicitud pendiente no abre el tablero. |

Las tres apps reutilizan la API y la base de Dvolada Online. No copian pedidos ni agregan bases, sincronizaciones paralelas o accesos directos a D1. El API sigue validando rol, negocio y pedido. En las nuevas pantallas no hay selector de rol. El Centro de Control administrativo conserva su acceso independiente por el recorrido existente. Los enlaces previos a `/cuenta` conservan compatibilidad; no se retiran hasta completar el piloto.

Cada app web tiene nombre, alcance, iconos y caché de interfaz propios. La caché offline no incluye respuestas de API, sesiones ni pedidos. Las apps del mismo dominio comparten la sesión del navegador: en un equipo compartido, cerrar sesión al pasar a otra cuenta. No son APK nativas ni se probó el aviso de instalación en equipos físicos.

## Validación y lanzamiento
- Ejecutar `VITE_DVOLADA_LIVE_MODE=true npm run build`, `node scripts/package-qa-worker.mjs`, `npm run test:all` y `node scripts/check-split-apps.mjs`.
- Para la prueba de navegador, ejecutar `node scripts/check-split-apps-browser.mjs` con Playwright y Chromium. Esa prueba usa sesiones ficticias y un servidor local que sirve el Worker empaquetado.
- Para el flujo funcional del Worker con D1 temporal, ejecutar `node scripts/check-local-qa-worker-order.mjs` con Wrangler local. No usa producción.
- Pruebas del producto: mantener los tres perfiles abiertos en distintos equipos, verificar el ciclo de un mismo pedido hasta su entrega y confirmar instalación/notificaciones en dispositivos reales. Probar también salida de sesión, reconexión y migración de accesos existentes.
- El Worker sirve las nuevas rutas en QA. Fuera de QA están desactivadas por defecto; para un piloto aprobado, usar `DVOLADA_SPLIT_APPS_ENABLED=true` en el entorno autorizado luego de validar el backend correspondiente. No cambiar las bases ni los roles existentes como parte de la publicación.
