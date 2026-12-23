# Instala ManagerContentX como app de escritorio en esta misma carpeta. No necesita permisos de administrador.
#   -Quitar      borra la app y sus accesos directos (tus videos y ajustes se quedan)
#   -SoloCrear   crea la app sin accesos directos ni abrirla
param([switch]$Quitar, [switch]$SoloCrear)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path $PSScriptRoot
$exe = Join-Path $raiz 'ManagerContentX.exe'
$accesos = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs')) | ForEach-Object { Join-Path $_ 'ManagerContentX.lnk' }

function Stop-Install($texto) { Write-Host "`n  $texto`n" -ForegroundColor Yellow; exit 1 }
if (Get-Process ManagerContentX -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) { Stop-Install 'ManagerContentX está abierta. Ciérrala y vuelve a intentarlo.' }

if ($Quitar) {
    foreach ($f in $accesos + $exe) { if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f -Confirm:$false } }
    Write-Host "`n  App quitada. Tus videos, ajustes y cuentas siguen en:`n  $raiz`n"
    exit 0
}

Write-Host "`n  Instalando ManagerContentX en:`n  $raiz`n"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Stop-Install 'Falta Node.js. Instálalo desde https://nodejs.org y abre INSTALAR.bat otra vez.' }
if ([int]((node -p 'process.versions.node.split(String.fromCharCode(46))[0]')) -lt 21) { Stop-Install 'Tu Node.js es antiguo. Actualízalo desde https://nodejs.org (21 o superior).' }
if (-not (Test-Path (Join-Path $raiz 'node_modules'))) {
    Write-Host '  Descargando componentes…'
    Push-Location $raiz; try { cmd /c npm install } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { Stop-Install 'No se pudieron descargar los componentes. Revisa tu conexión.' }
}
if (-not (Test-Path (Join-Path $raiz '.env'))) { Copy-Item (Join-Path $raiz '.env.example') (Join-Path $raiz '.env') }
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) { Write-Host '  Aviso: falta ffmpeg, necesario para crear videos (mira README.md).' -ForegroundColor Yellow }

$csc = 'Framework64', 'Framework' | ForEach-Object { "$env:WINDIR\Microsoft.NET\$_\v4.0.30319\csc.exe" } | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $csc) { Stop-Install 'Falta .NET Framework 4, que normalmente viene con Windows.' }
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/win32icon:$PSScriptRoot\icono.ico" "/out:$exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll "$PSScriptRoot\ManagerContentX.cs"
if ($LASTEXITCODE -ne 0) { Stop-Install 'Windows no pudo crear la app.' }
if ($SoloCrear) { exit 0 }

$shell = New-Object -ComObject WScript.Shell
foreach ($f in $accesos) { $a = $shell.CreateShortcut($f); $a.TargetPath = $exe; $a.WorkingDirectory = $raiz; $a.Description = 'Oficina de agentes ManagerContentX'; $a.Save() }
Write-Host "  Listo. Tienes ManagerContentX en el escritorio y en el menú Inicio.`n" -ForegroundColor Green
Start-Process $exe -WorkingDirectory $raiz
