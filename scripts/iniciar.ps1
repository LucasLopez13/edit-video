# Inicia la app compilada. Antes hay que correr scripts/compilar.ps1 y tener la base encendida.
# Con -Siempre la vuelve a iniciar si se cierra, y guarda el registro en data\insight.log. Asi la usa arranque.ps1.
param([switch]$Siempre)
$raiz = Split-Path $PSScriptRoot
$jar = "$raiz\backend\target\backend-0.0.1-SNAPSHOT.jar"
if (-not (Test-Path $jar)) { throw 'Falta compilar: scripts\compilar.ps1' }
$java = if ($env:JAVA_HOME) { "$env:JAVA_HOME\bin\java.exe" } else { 'java' }
Set-Location $raiz  # aca esta el .env
# 512 MB de memoria maxima: la PC de casa tiene 8 GB.
if (-not $Siempre) {
  & $java -Xmx512m -jar $jar
  exit $LASTEXITCODE
}
while ($true) {
  # Al prender la PC, la base puede tardar mas que la app: falla y se reintenta.
  & $java -Xmx512m -jar $jar --logging.file.name=data/insight.log | Out-Null
  Start-Sleep -Seconds 15
}
