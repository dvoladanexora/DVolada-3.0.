# Dvolada Online 1.0.8 — Pruebas

## Integración

ZIP de Restaurantes leído directamente y revisado. Cuatro parches web aplicados a 13c0b0c; dos Android aplicados a 620e5d2 (el trabajo de firma de 1.0.7). Inventario de ramas: staging/online-108-reviewed-branches.json. No se mezclaron productos Local, NexPunto ni simulador. El modo compilado es VITE_DVOLADA_LIVE_MODE=true.

Se conserva íntegro el Worker QA anterior SHA-256 6c9908965a8f175e588477ef8c20739ed4dbf9d83467e1fab3fa75218ff19c81, incluido el cierre de horarios, perfil/reputación, direcciones/GPS, ofertas abiertas, PIN, push, permisos, Control y spots. La capa nueva reemplaza solo las referencias al bundle de Restaurantes y añade eliminación de imágenes con sesión y negocio autorizados. Las otras tres interfaces conservan sus bundles. Todas llevan marcador 1.0.8-pruebas.

La nueva interfaz reside en dvolada-qa-restaurants-108, servicio de recursos estáticos de QA (sin base de datos ni secretos), enlazado como DVOLADA_QA_RESTAURANT_108. No se reemplaza DVOLADA_QA_NATIVE_UI. El Worker resultante tiene SHA-256 7950b06d181402a7133ba8500a21d08c11c4dab4177f667d0a1778e31d702522. Empaquetadores en scripts/package-restaurant-service.mjs y scripts/package-online-release.mjs. Exigir coincidencia del SHA de origen antes de subir; conservar todos los bindings y secretos.

## Comprobaciones

- 76 pruebas backend, incluida afiliación y activación por código, reporte de fallos, acceso de Control, PIN, tenant, perfil y eliminación de imágenes. El fixture antiguo de push omitía QA_HOST: se corrigió únicamente el entorno de prueba, como en la corrección QA anterior.
- 7 pruebas de navegación, estabilidad de tarjetas al refrescar y política de consultas; 6 pruebas del adaptador nuevo, origen y permisos de eliminación.
- Worker candidato completo ejecutado en Miniflare con D1 temporal y usuarios ficticios: creación de pedido con cuenta/cookie, reintentos sin duplicado, total, estados, entrega solo con PIN correcto; difusión a disponibles y carrera de dos repartidores, uno solo ganador; GPS con permisos por pedido, frescura, límites, suspensión y cierre. Se bloquearon conexiones salientes: no envía pushes reales ni mensajes externos. No se escribe en D1 de usuarios.
- Chromium con HTML y scripts publicados de QA, APIs simuladas: perfil, vista cliente, navegación, un negocio frente a dos, Cocina lista/columnas, ampliación, scroll y estabilidad al refrescar; 320/390/1280, claro/oscuro. También chat bidireccional, flotante movible, reporte con mismo identificador al reintentar y recepción en la bandeja de Control.
- Verificados por HTTP los 4 enlaces web y sus 4 variantes de encabezado nativo; los nuevos JS/CSS responden correctamente. Secretos y flags push existentes se conservaron.

## APK

Cuatro APK 1.0.8, versionCode 9, origin Pruebas. Paquetes y certificados originales, iconos/logos comparados contra 1.0.7 de las tres apps y 1.0.6 de Control. Repartidores conserva el logo publicado, sin bocetos. Firebase cliente de Pruebas validado por paquete y recursos finales, firma criptográfica y alineación comprobadas. Los tres APK de pedidos mantienen el WAV bip bip original y su extensión de notificación. Control conserva alias control-session, canal Fallos de apps, acceso exclusivo y apertura del reporte al tocar.

El protocolo WebView permanece 1.0.6 deliberadamente para conservar la compatibilidad de las capas del servidor. La versión instalable real es 1.0.8. El ajuste de barras y rotación de Cocina se limita a Restaurantes. Se verifican los requisitos estructurales de instalación encima (paquete, certificado, versionCode superior); no se declara prueba física de actualización.

## Pendiente / Oficial

No hay teléfonos Android/iPhone ni emulador Android conectados en este entorno. Pendiente instalación encima, dos cuentas/dispositivos, push con pantalla bloqueada, sonido real bip bip, navegación gestual/tres botones y fluidez real de WebView. Los ensayos de Chromium y la emulación de encabezados no sustituyen esas pruebas.

En iPhone se distinguen Safari/navegador normal y web app agregada a Inicio: Web Push requiere iOS/iPadOS 16.4+ e instalación en Inicio, con permiso solicitado tras una acción del usuario. Fuente oficial: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ . No se probó físicamente ninguno de los dos escenarios.

Oficial no se publicó. En la cuenta revisada no hay un Worker identificado como Oficial; backend/cloudflare.config.ts aún declara dvolada-api con origen de ejemplo https://dvolada.example.invalid y pedidos desactivados, y no está desplegado en dicha cuenta. Se solicitó al usuario identificar el enlace de Oficial para revisar su servidor y configuración autorizada sin adivinar ni reemplazar Beta. No se cambian planes, credenciales, datos de usuarios ni configuración de producción.
