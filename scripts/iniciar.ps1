# Inicia la app compilada. Antes hay que correr scripts/compilar.ps1 y tener la base encendida.
$raiz = Split-Path $PSScriptRoot
$jar = "$raiz\backend\target\backend-0.0.1-SNAPSHOT.jar"
if (-not (Test-Path $jar)) { throw 'Falta compilar: scripts\compilar.ps1' }
$java = if ($env:JAVA_HOME) { "$env:JAVA_HOME\bin\java.exe" } else { 'java' }
Set-Location $raiz  # aca esta el .env
# 512 MB de memoria maxima: la PC de casa tiene 8 GB.
& $java -Xmx512m -jar $jar
exit $LASTEXITCODE
