# Alta de repartidores por correo: Pruebas
1. Repartidores > Quiero ser repartidor. Solicitar con correo, WhatsApp de Honduras, nombre, zona y transporte. No crea una sesión ni habilita entregas.
2. Control > Repartidores > Solicitudes > Solicitudes nuevas de repartidores. Aprobar y generar un código de un solo uso. El operador abre WhatsApp al contacto guardado, copia y envía el mensaje manualmente. El código no va en la URL de WhatsApp y no se envía por correo.
3. Repartidores > Activar mi cuenta, mismo correo, código y contraseña nueva. El código vence en 24 horas; regenerarlo invalida el anterior. Luego inicia sesión con correo y contraseña. La cuenta queda sin disponibilidad hasta que el repartidor se conecte.
4. Las cuentas anteriores conservan su acceso por usuario, llave o recuperación. La cuenta nueva no reutiliza ni transforma otras cuentas existentes. La introducción de correo no equivale a verificar su buzón; el canal de activación es el WhatsApp de la solicitud.

La API se limita al origen QA y la configuración existente de acceso público. Antes de desplegar, aplicar la migración 0046 solamente en D1 de Pruebas y validar que la versión preserve el adaptador, el servicio separado de la APK 1.0.5, sus bindings y los logos transparentes. El Worker de UI nativa 1.0.5 necesita integrar los cambios antes de anunciar disponibilidad dentro de esa APK. No cambiar Oficial.
