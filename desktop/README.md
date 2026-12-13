# NexPunto para Windows · 2.9.13

Aplicación de escritorio con la interfaz completa recuperada de la APK 2.9.13 entregada a Gerardo. Incluye los 17 módulos de navegación y las páginas de nube, actualizaciones, suscripción y alertas. No usa la caja QA ni la PWA de demostración. La interfaz se incluye dentro del instalador y abre sin Internet.

## Instalar y conectar

1. Windows 10/11 de 64 bits. Ejecutar el instalador y abrir NexPunto desde el escritorio o Inicio.
2. La primera entrada crea el administrador local de esa computadora. Elegir usuario y contraseña de al menos seis caracteres. No existe una clave universal incorporada.
3. En la APK, cerrar caja y sincronizar el respaldo antes de trasladar el negocio.
4. En Windows: Configuración → Conexión Supabase. Usar el mismo correo y contraseña de Supabase de la APK. En la primera conexión se lee el respaldo de esa cuenta; si no existe, el negocio empieza vacío.
5. Los usuarios de empleados son locales. Crearlos desde Usuarios y asignar permisos. No se copian las contraseñas ni las sesiones del teléfono.
6. Configurar nombre del negocio, datos del recibo y tamaño de papel. Probar venta, impresión y arqueo antes de usar en la pulpería.

Datos guardados por cuenta en `%APPDATA%\NexPunto\data\accounts\<id>\business.json`. La desinstalación conserva los datos. Las nuevas versiones deben instalarse sobre la anterior con la misma identidad `hn.nexora.nexpunto.desktop`.

## Conexión y funcionamiento

- Mismo proyecto Supabase y RPC de la APK: `flivobqmyrzudcddkauh`. Solo clave publicable; no hay `service_role`, contraseñas de usuarios ni tokens de sesión dentro del instalador.
- Los movimientos se guardan primero en la PC, mediante reemplazo atómico. El respaldo automático se intenta cada cinco minutos mientras está abierta una sesión de administrador; también existe Sincronizar ahora.
- Como Android, funciona con respaldos por cuenta, no con ventas compartidas en tiempo real. No utilizar simultáneamente dos dispositivos como cajas del mismo negocio: las revisiones esperadas detectan conflictos y no mezclan movimientos.
- Al cambiar de cuenta no se copian datos del espacio anterior. Para recuperar, se verifica que la copia no elimine registros locales y que los datos no hayan cambiado durante la descarga. Se conserva una copia previa.
- Recordar conexión utiliza el cifrado protegido de Windows. Las contraseñas locales se guardan con scrypt, sal aleatoria y comparación de tiempo constante. Se limitan intentos fallidos. Los cambios de caja se comprueban en el proceso principal, además de la interfaz.
- Lector USB/Bluetooth que escribe como teclado, códigos manuales y cámara mediante ZXing. La webcam depende de los permisos y controladores del equipo.
- Impresión por diálogo de Windows y exportación PDF de pedidos. Compartir un PDF en Windows consiste en guardarlo y adjuntarlo desde la aplicación elegida; WhatsApp para recibos abre el enlace habitual.
- Dovi usa la lógica de negocio de la APK y el mismo endpoint de IA. La voz usa servicios de Windows; el dictado requiere micrófono y reconocimiento de voz en español instalado. PayPal y la IA dependen de la configuración existente del servidor.
- Las actualizaciones de Windows se aplican con otro instalador. Los paquetes nativos de Android no se instalan en Windows. El acceso de Windows usa contraseña local; no incorpora biometría de Android.

## Validación realizada y límites

Pasaron ocho pruebas automatizadas de acceso, permisos, persistencia contable, caja, archivos dañados, separación de cuentas, conflictos y recuperación. La prueba de interfaz recorre 21 páginas, crea un producto, abre caja con contraseña, registra una venta, comprueba existencias y efectivo, procesa entrada de teclado como lector, cierra con arqueo y contraseña, decodifica un QR y reabre conservando los registros. La app se ejecutó con Electron en Linux para estas pruebas.

El proyecto Supabase real responde: Auth habilitado y confirmación de correo exigida; la lectura anónima del respaldo devolvió HTTP 401. La prueba de ida y vuelta con dos cuentas se hizo con transporte simulado. **No se validó un inicio de sesión ni escritura con la cuenta real de la pulpería, ni se ejecutó el instalador sobre Windows físico, ni se probó impresora/lector/micrófono físico.** No presentar esas pruebas como realizadas.

El instalador es una compilación inicial sin firma Authenticode. No incluye certificado de editor. Si una política del equipo lo bloquea, no desactivar las protecciones. La validación final de Windows, periféricos y la cuenta de Supabase queda pendiente antes de operar ventas reales.

## Compilar

Node.js con `npm ci`, `node node_modules/electron/install.js` si el entorno no ejecuta el instalador de Electron automáticamente, `npm test`, `npm run test:ui` y `npm run build:win`.

Versiones fijadas en el lockfile: Electron 45.7.0, electron-builder 26.18.0 y ZXing 0.21.3. El script de compilación utiliza el extractor PE de desinstalación incluido en electron-builder también en Linux, sin ejecutar Wine. Conserva el guion NSIS original. La edición de recursos del EXE se mantiene; la firma está desactivada por ausencia de certificado. Las pruebas headless desactivan el aislamiento de procesos solo en la invocación del ejecutor de pruebas; la aplicación distribuida conserva `sandbox: true`, `contextIsolation: true` y `nodeIntegration: false`.
