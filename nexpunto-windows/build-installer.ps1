[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][ValidateSet('fixture','connected-qa','release')][string]$Mode,
  [ValidatePattern('^[0-9]{1,2}\.[0-9]{1,2}\.[0-9]{1,4}$')][string]$Version='1.0.0'
)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:GOOS='windows'; $env:GOARCH='amd64'
$env:CGO_ENABLED='0'; $env:GOTOOLCHAIN='local'; $env:GOPROXY='off'
New-Item -ItemType Directory -Force 'dist' | Out-Null
if ($Mode -eq 'fixture') {
  $target='http://127.0.0.1:4177/'
  $product='NexPunto Installer QA'
  $folder='NexPunto-Installer-QA'
  $upgrade='F69385AA-6025-4C44-89B7-94A7B60449D4'
  $launcherGuid='B4AB4832-A624-47D6-8301-786E9AA72414'
} elseif ($Mode -eq 'connected-qa') {
  $target='https://nexpunto-caja-qa.dvoladanexora.workers.dev/caja.html'
  $page=Invoke-WebRequest -Uri $target -MaximumRedirection 0 -TimeoutSec 15
  if ($page.StatusCode -ne 200 -or $page.Content -cnotmatch '<meta name="nexpunto-environment" content="cash-staging-v1">' -or $page.Content -cnotmatch '<title>NexPunto') { throw 'No se ha verificado la caja HTTPS de pruebas.' }
  $product='NexPunto Caja de Pruebas'
  $folder='NexPunto-Caja-Pruebas'
  $upgrade='D2381713-7E16-4B50-8878-3A8B3B43BA46'
  $launcherGuid='984E7626-09B7-4F86-B7AD-859D1ACDA38D'
} else {
  $configured=@(Get-Content pwa-origin.txt | ForEach-Object {$_.Trim()} | Where-Object {$_ -and -not $_.StartsWith('#')})
  if ($configured.Count -ne 1 -or $configured[0] -match '^https://nexpunto-caja-qa\.dvoladanexora\.workers\.dev(?:/|$)') { throw 'Falta la dirección HTTPS verificada de la PWA real.' }
  $target=$configured[0]
  $env:PULPE_PWA_URL=$target
  go test -count=1 ./...
  if($LASTEXITCODE -ne 0) { throw 'La dirección fijada no es válida.' }
  $page=Invoke-WebRequest -Uri $target -MaximumRedirection 0 -TimeoutSec 15
  if ($page.StatusCode -ne 200 -or $page.Content -notmatch '<title>NexPunto' -or $page.Content -notmatch 'rel=["'']manifest["'']' -or $page.Content -match 'PWA de prueba|Vista previa|Solo datos ficticios|cash-staging-v1') { throw 'El destino no pasó la comprobación pública de identidad/entorno.' }
  $manifestPath=[Uri]::new([Uri]$target,'manifest.webmanifest')
  $manifestResponse=Invoke-WebRequest -Uri $manifestPath -MaximumRedirection 0 -TimeoutSec 15
  $manifest=$manifestResponse.Content | ConvertFrom-Json
  if ($manifest.name -cne 'NexPunto' -or $manifest.scope -ne './' -or $manifest.start_url -ne './') { throw 'El manifiesto de NexPunto no coincide.' }
  $product='NexPunto'
  $folder='NexPunto'
  $upgrade='23584EDE-71BD-410D-B30D-300AB7241144'
  $launcherGuid='7D1B9C40-AE63-4C0C-899F-F0E5F044D98A'
}
$work=Join-Path $PWD "temp-$Mode"
New-Item -ItemType Directory -Force $work | Out-Null
$launcher=Join-Path $work 'NexPunto.exe'
go build -trimpath -buildvcs=false -ldflags "-s -w -H windowsgui -X main.targetURL=$target -X main.buildMode=$Mode" -o $launcher .
if ($LASTEXITCODE -ne 0) { throw 'No se compiló NexPunto.exe' }
$msi=Join-Path $PWD "dist\NexPunto-setup-$Mode-x64.msi"
wix build -arch x64 -culture es-es -d "ProductName=$product" -d "ProductVersion=$Version" -d "InstallFolder=$folder" -d "UpgradeGuid=$upgrade" -d "SourceExe=$launcher" -d "LauncherGuid=$launcherGuid" -o $msi NexPunto.wxs
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $msi -PathType Leaf)) { throw 'WiX no pudo compilar y validar el MSI.' }
if ($Mode -eq 'release') {
  $signature=Get-AuthenticodeSignature -FilePath $msi
  if ($signature.Status -ne 'Valid') { Write-Warning 'Artefacto interno sin firma. No distribuir.' }
}
Get-FileHash -Algorithm SHA256 $msi
