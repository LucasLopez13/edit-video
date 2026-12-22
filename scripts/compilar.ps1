# Compila la interfaz y el backend en un solo archivo: backend/target/backend-0.0.1-SNAPSHOT.jar
# Con -ConTests corre tambien los tests (los del backend necesitan Docker).
param([switch]$ConTests)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path $PSScriptRoot

Push-Location "$raiz\frontend"
try {
  if (-not (Test-Path node_modules)) { npm ci; if ($LASTEXITCODE) { throw 'Fallo npm ci' } }
  if ($ConTests) { npm test; if ($LASTEXITCODE) { throw 'Fallaron los tests del frontend' } }
  npm run build; if ($LASTEXITCODE) { throw 'Fallo la compilacion del frontend' }
} finally { Pop-Location }

Push-Location "$raiz\backend"
try {
  $opciones = @('-B', '-ntp', 'clean', 'package')
  if (-not $ConTests) { $opciones += '-DskipTests' }
  .\mvnw.cmd @opciones; if ($LASTEXITCODE) { throw 'Fallo la compilacion del backend' }
} finally { Pop-Location }
