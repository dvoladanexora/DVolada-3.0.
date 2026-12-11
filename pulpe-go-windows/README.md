# Dvolada Pulpe Go para Windows
Lanzador portable (archivo .exe), no un instalador MSI y no un programa independiente del navegador. Abre la PWA en una ventana de Microsoft Edge sin tener que buscar el enlace. Windows 10/11 con Edge estable instalado. El artefacto no tiene firma Authenticode; SmartScreen puede mostrar un aviso. No se debe instalar desde fuentes desconocidas. No pide elevación ni instala extensiones.

- Windows e instalación desde el navegador ejecutan el mismo sitio HTTPS. No se crea otra base de datos y el ejecutable no contiene credenciales ni copia la sesión web del usuario. Hay que entrar normalmente con la cuenta de la PWA en cada dispositivo/perfil.
- El perfil de Edge separado se conserva en la carpeta de datos local de la cuenta de Windows. El lanzador rechaza una política de Edge que redirija ese directorio. Para equipos compartidos se recomienda una cuenta de Windows individual; el aislamiento no sustituye las reglas de acceso de la PWA/Supabase. Al cerrar sesión dentro de la PWA se aplican las garantías de ésta.
- Sin conexión: sólo lo que garantice la PWA después de una carga válida. Abrir la misma web no demuestra sincronización ni permite considerar respaldos o ventas como transferidos hasta validar el flujo y la cuenta sobre datos sintéticos.
- Para fijar destino, una persona autorizada revisa pwa-origin.txt y guarda la URL HTTPS de la PWA ya probada (termina en /). El código acepta sólo el destino compilado y no almacena claves de Supabase. No es una restricción de navegación de Edge: los enlaces de la PWA se rigen por el navegador.
- La compilación prueba-local es solo técnica y abre http://127.0.0.1:4177/. No tiene destino de producción; necesita el servidor ficticio node test-win-launch.cjs activo. El modo pwa-publicada se niega a compilar sin una URL revisada y una página que declare manifest.
- GitHub Actions Pulpe Go – Windows crea artefactos AMD64 y ARM64 sin publicarlos. El smoke nativo de AMD64 usa Edge instalado en el runner y un servidor ficticio local. GitHub no expone el disparador manual hasta que el workflow sea reconocido en la rama predeterminada; no fusionar solo para saltar este requisito si todavía no está aprobada la entrega.
- Si se requiere instalación de escritorio con accesos directos, instalador firmado o coincidencia de sesión entre dispositivos, conviene validar esas etapas por separado antes de distribuir al público. Si solo se necesita anclar, la PWA instalable desde Edge administra su propio acceso directo.

### Compilar localmente
Go 1.26.12 verificado contra [los checksums oficiales](https://go.dev/dl/). Dependencias Go: únicamente biblioteca estándar.

    go test ./...
    CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -buildvcs=false \
      -ldflags '-s -w -H windowsgui -X main.targetURL=http://127.0.0.1:4177/ -X main.testBuild=yes' \
      -o Dvolada-Pulpe-Go-prueba-amd64.exe .

En Windows ejecutar primero el servidor ficticio y después el .exe; comprobar que abre Pulpe Go en una ventana de app. No se usan credenciales ni registros reales en esta prueba.
