# NexPunto · Caja e inventario — instalador Windows x64

Este paquete no es la vista previa portátil. El MSI instala por usuario
un archivo NexPunto.exe y agrega NexPunto al menú Inicio. La instalación
no cambia políticas de Edge ni pide elevación. Es un cliente de la PWA real,
no abre la vista previa y no incluye servidor, credenciales, base duplicada
ni reglas de Supabase. Edge estable usa su perfil exclusivo por usuario.
La PWA mantiene la autenticación y los permisos; sus datos reales no se
garantizan disponibles sin Internet.

## Preparación y verificación

- Compilar en Windows con Go 1.26.12, WiX CLI (4.0.6 fijado en el CI), Node y Edge. Si la imagen de CI no tiene .NET 6, WiX usa el tiempo de ejecución disponible a través de `DOTNET_ROLL_FORWARD=Major`.
- `./build-installer.ps1 -Mode fixture` genera un MSI de CI con identidad
  independiente, apuntado a una prueba local sin datos. Jamás distribuirlo.
- Anclar en `pwa-origin.txt` el HTTPS final de la PWA, revisado por el
  titular de la aplicación. Verificar primero el mismo backend, aislamiento
  por cuenta y escritura/lectura de ida y vuelta con cuentas de prueba.
- `./build-installer.ps1 -Mode release` verifica URL y manifiesto sin
  redirecciones, compila el launcher y arma el MSI. Un nombre de marca o un
  manifiesto no prueban por sí mismos que el backend esté listo.
- Firmar el EXE antes de incluirlo y firmar y verificar el MSI con un
  certificado autorizado antes de distribuir. Este pipeline no firma ni
  modifica SmartScreen. El MSI se conserva de modo interno para revisión.
- Desinstalar en Configuración > Aplicaciones > Aplicaciones instaladas.
  Se quitan el ejecutable y el acceso directo; no se toca la base ni se
  borra el perfil privado de Edge con posibles registros no sincronizados.

No se publicó, no se provisionó base y no se tocaron datos reales.

## Caja conectada de pruebas (independiente, no comercial)

`./build-installer.ps1 -Mode connected-qa` solo puede apuntar a
`https://nexpunto-caja-qa.dvoladanexora.workers.dev/caja.html`. El destino
está previsto, no publicado. Para compilar el MSI primero debe responder
por HTTPS y sin redirección, con la marca `cash-staging-v1` de la página
de caja de pruebas. El lanzador de esta modalidad no admite un argumento
para cambiar de servidor, y usa su propio perfil de Edge, directorio y
código de actualización. El instalador final rechaza este host.

Aprovisionar primero un Supabase aislado con datos sintéticos y comprobar
inicio de sesión, permiso por negocio, estado de inventario sin recargar,
reintento de cobro y cierre desde dos equipos. Después, en Windows con Edge,
instalar el MSI interno, abrir el acceso directo y repetir el ensayo. Validar
también el arranque posterior, la actualización del contenido web y la
desinstalación. No distribuir artefactos sin firma ni usar cuentas reales.
