# Cuatro apps: solicitudes, activaciones e imágenes en Pruebas

Base de interfaz: `75e672ee5d41dac6ef6ab064aae259a2a7f065bd`, con la bandeja publicitaria de `39ccd9feb29eaab0380abd4cdca6e54a103ef79c`. No reemplazar la interfaz completa: el Worker actual conserva modificaciones posteriores publicadas por otros trabajos.

## Recorrido de Control

Abrir Control → **Revisar solicitudes y publicar anuncios**.

- **Repartidores:** pendientes → aprobar → copiar o abrir el mensaje de WhatsApp con correo, enlace y código de un uso. Caduca a las 24 horas. Las solicitudes aprobadas quedan en **Por activar**; se puede renovar un código. El repartidor activa su cuenta y después entra con correo y contraseña. El código permanece solamente en el diálogo actual y el borrador que el administrador decide enviar.
- **Publicidad:** pendientes → aceptar → contactar por WhatsApp para coordinar y recibir imágenes → **Añadir imagen y publicar**. Incluye vista previa, fechas de Honduras, ubicación, duración, enlace y precio. El pago registrado inicialmente es cero; los recibos siguen en el gestor existente. Las imágenes se preparan como WebP (lado máximo 960, base64 máximo 163840), manteniendo la validación del servidor.
- Una solicitud aceptada identifica un solo anuncio. Los reintentos y solicitudes simultáneas no crean dos anuncios ni reactivan uno pausado. Las imágenes ya agregadas se editan en **Spots publicitarios**.

Los mensajes de WhatsApp son borradores: no se envían automáticamente. Los datos y códigos no se incluyen en avisos públicos ni se guardan en almacenamiento del navegador.

## Servidor y aislamiento

Solo el origen `https://dvolada-qa.dvoladanexora.workers.dev` y `DVOLADA_QA_HOST` coincidente; el adaptador se desactiva si hay bindings de Beta. No modifica Oficial, sus bases, paquetes, firmas, APK ni credenciales.

El endpoint nuevo `POST /api/v1/admin/control/spot-requests/:id/publish` requiere origen propio, cabecera de Control y la sesión autorizada validada por el Worker existente. Además exige rol `platform_admin` con Google autorizado o passkey privilegiada. Reutiliza las validaciones, tabla, auditoría y catálogo de anuncios existentes. Una solicitud pendiente/rechazada no puede publicarse. La lista autorizada de solicitudes se complementa con el estado del anuncio asociado.

La mejora visual se agrega al HTML de las cuatro aplicaciones y conserva todas las funciones ya desplegadas, incluida la campana, avisos push, chat, perfiles, pedidos y navegación nativa. Incluye ajuste de bordes, formularios, foco, diálogos, áreas seguras, grillas pequeñas y el pie de los espacios de trabajo.

## Validación reproducible

```bash
node --experimental-sqlite --test backend/tests/worker.test.js staging/test-four-app-operations.mjs
node --experimental-sqlite staging/test-qa-spot-inbox.cjs
CHROMIUM_PATH=/ruta/al/chromium node scripts/check-four-app-operations-browser.mjs
CHROMIUM_PATH=/ruta/al/chromium node scripts/check-four-app-layout-browser.mjs
```

82 pruebas de servidor/adaptador; 16 verificaciones sintéticas de bandeja; navegador: aprobación, código, borrador WhatsApp, aceptación publicitaria, preparación de imagen, error/reintento, doble clic, desconexión y salida. Las interfaces reales se revisan con APIs simuladas, 320/390/768/1440 px y claro/oscuro, sin escribir datos ficticios en el servidor ni enviar WhatsApp.

La prueba preexistente de outbox omitía `DVOLADA_QA_HOST`; también fallaba en la base original. Se corrigió solo ese entorno de prueba para cumplir la restricción de Pruebas ya existente, sin cambiar el código de push.

## Empaquetado aditivo

```bash
node scripts/package-four-app-operations.mjs /ruta/worker-qa-actual.mjs /ruta/worker-qa-nuevo.mjs
node --check /ruta/worker-qa-nuevo.mjs
```

El empaquetador exige la bandeja publicitaria y el acceso por correo ya presentes y un único export principal. Renombra únicamente ese export y agrega el adaptador. Genera SHA-256 del origen/salida y controla el límite comprimido de 3 MiB.

Antes de subir, volver a leer el Worker y exigir coincidencia del SHA de origen para conservar trabajos concurrentes. Mantener todos los bindings y configuración actuales, incluidos el servicio de interfaz nativa, límites públicos y secretos con `keep_bindings`. No desplegar un bundle completo recompilado de Vite sobre este Worker.

## Pendiente presencial

La comprobación automatizada no sustituye abrir las cuatro APK en teléfonos reales: aprobar una solicitud real, enviar el borrador manualmente, activar al repartidor, elegir una imagen desde la galería de Control y comprobar su aparición dentro del período configurado. No se declara ausencia total de errores ni se dan por probados push, sonido o recepción en teléfono a partir de estas pruebas de interfaz.
