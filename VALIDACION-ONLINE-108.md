# Validación de Dvolada Online 1.0.8

Revisión del 15 de diciembre de 2026, sobre release/dvolada-online-1.0.8-pruebas-20261215.

- 353/353 pruebas de backend y tests generales aprobadas.
- 6/6 pruebas del overlay de restaurantes aprobadas.
- Compilación Vite completada con VITE_DVOLADA_LIVE_MODE=true y API relativa.
- Corregida una expectativa obsoleta del test de sonidos: el texto actual es «Sonidos y notificaciones». Sin cambios de comportamiento de la aplicación.
- Dvolada Local: test-purchases.cjs aprobó planificación, aislamiento de actores, inventario, atomicidad e idempotencia usando Miniflare.

## Publicación pendiente

Esta revisión no publicó Workers ni APK. El entorno no pudo arrancar Chromium y su descarga devolvió 403: falta validación visual. No se verificaron binarios APK ni su firma en esta revisión. El destino Oficial no quedó identificado; la configuración de producción del repositorio contiene un dominio placeholder. No desplegar main antiguo ni sustituir el runtime QA compuesto por una compilación sin sus overlays y bindings.

La versión QA 1.0.8 ya existía antes de esta revisión; eso no constituye una nueva publicación de esta revisión.
