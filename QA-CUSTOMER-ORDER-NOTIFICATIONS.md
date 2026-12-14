# Dvolada Cliente — preferencias candidatas en Pruebas

Sonidos y notificaciones reúne activación Android, sonido inmediato y preferencias de la cuenta. Fijos: aceptado, rechazado, recogido y repartidor afuera. Opcionales: preparación (apagado inicial), listo (encendido inicial) y en camino (apagado inicial). Android conserva su permiso global. No se modifican los avisos de restaurantes ni los de repartidores/Control. La entrega y cancelación existentes no se alteran. El aviso de rechazo tiene un título específico.

La actualización de una opción es atómica y el servidor decide si se envía al cliente; API autenticada para la cuenta actual, sin aceptar IDs ajenos ni cambios a eventos fijos. Solo QA. La migración es aditiva. Probado en SQLite aislado con dos cuentas y diferentes roles, sin llamadas a OneSignal; en Chromium 320/390/1366 se verificó permiso visible, guardado y error recuperable.

No desplegado. Antes de publicar: integrar sobre el Worker QA y los assets nativos activos, preservar la capa de mapa y Control, aplicar 0050 únicamente a D1 Pruebas y probar una cuenta ficticia con opt-ins y los avisos fijos. La capa de push Android 1.0.6 debe quedar única al integrar: no reutilizar el empaquetador sobre un Worker ya envuelto. El bip-bip para 1.0.7 es una rama separada; estas preferencias no requieren cambiar la firma APK.
