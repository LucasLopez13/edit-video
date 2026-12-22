# Genera un video sintetico que imita al iPhone (HEVC 10 bits, HDR HLG, rotado) con voz de Windows.
# Deja data/spike/prueba.mov y data/spike/prueba.palabras.json con los tiempos reales de cada palabra.
# Este archivo va sin tildes a proposito: PowerShell 5.1 lee mal UTF-8 sin BOM.
param([int]$Repeticiones = 3)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$salida = Join-Path (Split-Path $PSScriptRoot) 'data\spike'
New-Item -ItemType Directory -Force $salida | Out-Null
$wav = Join-Path $salida 'prueba.wav'

$voz = New-Object System.Speech.Synthesis.SpeechSynthesizer
$es = $voz.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'es-*' } | Select-Object -First 1
if ($es) { $voz.SelectVoice($es.VoiceInfo.Name) } else { Write-Warning 'No hay voz en espanol: uso la predeterminada.' }
$p = New-Object System.Speech.Synthesis.PromptBuilder
for ($i = 0; $i -lt $Repeticiones; $i++) {
  $p.AppendText('Freud no hablaba de memes, pero casi.')
  $p.AppendBreak([TimeSpan]::FromSeconds(2))
  $p.AppendText('Hoy te explico la transferencia en menos de un minuto.')
  $p.AppendBreak([TimeSpan]::FromSeconds(3))
  $p.AppendText('Imagina que tu jefe te recuerda a tu padre, y reaccionas igual que antes.')
  $p.AppendBreak([TimeSpan]::FromSeconds(1.5))
}
# 16 kHz explicito: con otra frecuencia, AudioPosition no coincide con el audio grabado.
$formato = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$voz.SetOutputToWaveFile($wav, $formato)
$id = 'prog' + [guid]::NewGuid().ToString('N')
Register-ObjectEvent $voz SpeakProgress -SourceIdentifier $id | Out-Null
$voz.Speak($p)
$voz.SetOutputToNull()
$marcas = @(Get-Event -SourceIdentifier $id | ForEach-Object { $_.SourceEventArgs } |
  ForEach-Object { [pscustomobject]@{ texto = $_.Text; inicio = $_.AudioPosition.TotalSeconds } } |
  Sort-Object inicio)  # los eventos pueden llegar desordenados
Unregister-Event -SourceIdentifier $id
Get-Event -SourceIdentifier $id -ErrorAction SilentlyContinue | Remove-Event
$voz.Dispose()

# SAPI solo da el inicio: el fin se estima por largo, sin pisar la palabra siguiente.
$palabras = for ($i = 0; $i -lt $marcas.Count; $i++) {
  $fin = $marcas[$i].inicio + 0.12 + 0.065 * $marcas[$i].texto.Length
  if ($i + 1 -lt $marcas.Count) { $fin = [Math]::Min($fin, $marcas[$i + 1].inicio) }
  [pscustomobject]@{ texto = $marcas[$i].texto; inicio = [Math]::Round($marcas[$i].inicio, 3); fin = [Math]::Round($fin, 3); confianza = 1 }
}
ConvertTo-Json @($palabras) | Out-File (Join-Path $salida 'prueba.palabras.json') -Encoding utf8

Copy-Item "$env:WINDIR\Fonts\arial.ttf" (Join-Path $salida 'reloj.ttf')
Push-Location $salida
try {
  # El reloj en pantalla muestra el tiempo ORIGINAL: sirve para comprobar los cortes.
  $dibujo = "transpose=2,setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc,format=yuv420p10le"
  $reloj = "drawtext=fontfile=reloj.ttf:text='%{pts\:hms}':fontsize=110:fontcolor=white:box=1:boxcolor=black:x=(w-tw)/2:y=500"
  ffmpeg -y -v error -f lavfi -i 'testsrc2=s=1080x1920:r=30' -i prueba.wav -vf "$reloj,$dibujo" -shortest `
    -c:v libx265 -preset ultrafast -x265-params log-level=error -tag:v hvc1 -c:a aac -ar 48000 prueba.tmp.mov
  if ($LASTEXITCODE) { throw 'Fallo la generacion del video.' }
  ffmpeg -y -v error -display_rotation -90 -i prueba.tmp.mov -c copy prueba.mov
  if ($LASTEXITCODE) { throw 'Fallo la rotacion.' }
  Remove-Item prueba.tmp.mov
} finally { Pop-Location }
Write-Output "Listo: $salida\prueba.mov ($($palabras.Count) palabras)"
