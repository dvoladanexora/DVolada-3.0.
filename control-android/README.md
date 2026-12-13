# Dvolada Control · Android 1.0.2

APK dedicada para abrir el Centro de Control existente por HTTPS. La actividad nativa abre una pestaña del navegador (Chrome Custom Tab; navegador predeterminado como alternativa). No es una WebView ni contiene credenciales, tokens, claves API o una lista local que conceda permisos. El inicio de sesión Google y las sesiones de ocho horas se resuelven en el servidor y en el navegador. No brinda administración sin Internet ni notificaciones nativas en segundo plano.

El servidor debe tener `GOOGLE_ADMIN_ONLY=true` y `GOOGLE_ADMIN_EMAILS` con exactamente las dos cuentas autorizadas, mediante un secreto de Cloudflare. La configuración previa permite un máximo de dos identidades. Una APK compartida no concede acceso a otra persona: las cuentas ajenas son rechazadas en cada sesión por el servidor. Las cookies administrativas son distintas a las de clientes y restaurantes. No se modifican los accesos de las tres apps públicas.

Destino fijado: `https://dvolada-qa.dvoladanexora.workers.dev/cuenta?panel=control&brand=1.0.2`. Paquete: `hn.nexora.dvoladacontrol`; Android 6 o posterior. Es un instalador para pruebas privadas, versionCode 3, con el icono C3 Comando y su logo dentro de la pantalla Android. Usa `public/branding/v1.0.2/control-icon.png` y `control-logo.png`. No se verificó su funcionamiento en un teléfono físico. Para actualizarlo hay que conservar el paquete y la misma clave de firma.

`build.py` recibe herramientas Android SDK 36, `android.jar`, ECJ 3.38 y un almacén de firma privado externo al repositorio. La contraseña se entrega por `DVOLADA_CONTROL_KEY_PASSWORD`. AAPT2 compila los recursos, D8 produce el DEX, zipalign alinea el APK y apksigner firma y comprueba v2/v3. No se suben claves de firma al repositorio.
