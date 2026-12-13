# Tres APK conectadas a Dvolada

Instaladores Android independientes de Cliente, Restaurantes y Repartidores, versión privada 1.0.2 (versionCode 3). Cada paquete conserva su propio nombre e inicio. Los iconos normal y redondo y el logo de la pantalla Android usan los archivos elegidos del kit de marca: Cliente original, Restaurantes T2 Chef y Repartidores M5 Urbana, en `public/branding/v1.0.2`. El logo se presenta completo con FIT_CENTER, sin estirar. Se conectan por HTTPS al servidor de pruebas existente, sin crear Workers ni bases de datos adicionales. No llevan una copia de la app web ni credenciales del servidor dentro del APK; los cambios web publicados se reciben al cargar la página.

| Aplicación | Paquete Android | Inicio en el servidor |
| --- | --- | --- |
| Cliente | `hn.nexora.dvolada.cliente.pruebas` | `/cliente/cuenta/` |
| Restaurantes | `hn.nexora.dvolada.restaurantes.pruebas` | `/restaurantes/` |
| Repartidores | `hn.nexora.dvolada.repartidores.pruebas` | `/repartidores/` |

Servidor fijado: `https://dvolada-qa.dvoladanexora.workers.dev`. Son versiones para pruebas, separadas de futuros paquetes oficiales. Requieren Android 6 o posterior, conexión a Internet y un navegador compatible actualizado. La actividad Android abre la app web mediante Chrome Custom Tabs; si Chrome no está instalado usa el navegador predeterminado. Así conserva los mecanismos web existentes de autenticación y permisos de ubicación. No incorpora notificaciones ni seguimiento GPS nativos en segundo plano.

Custom Tabs comparte las cookies del navegador. Si se prueban cuentas distintas de cliente y repartidor en un mismo navegador/teléfono, hay que cambiar de sesión; no se promete almacenamiento de autenticación independiente entre estos instaladores. El restaurante y Control ya tienen cookies separadas en el servidor. La autorización continúa validándose por el servidor en cada operación.

Después de iniciar sesión, Chat y ayuda aparece en las tres apps. Se mueve arrastrándolo sin cambiar de tamaño. Las conversaciones corresponden a los participantes del pedido y los reportes se reciben en Control. El instalador no sustituye las reglas de acceso ni modifica datos o configuración del servidor.

## Compilar

`build.py` usa Android SDK 36 (AAPT2, D8, zipalign y apksigner), `android-36/android.jar`, ECJ 3.38 y un almacén privado externo al repositorio. Los parámetros requeridos son `--build-tools`, `--android-jar`, `--ecj`, `--keystore` y `--out-dir`; `--role` permite compilar una sola app. La contraseña se pasa por `DVOLADA_ANDROID_KEY_PASSWORD`. Cada compilación verifica la firma y la alineación. Se reutiliza el certificado Nexora de Control ya respaldado de forma privada; conservarlo para futuras actualizaciones. Nunca subir el almacén o su contraseña a Git.

La compilación y la verificación criptográfica no sustituyen la instalación y el inicio de sesión en un dispositivo físico.
