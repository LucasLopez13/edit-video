# Hace que la app se inicie sola al entrar a Windows, sin ventana. Correr una vez, como administrador.
# Con -Quitar deja de iniciarse sola.
param([switch]$Quitar)
$ErrorActionPreference = 'Stop'

if ($Quitar) {
  Stop-ScheduledTask -TaskName Insight
  Unregister-ScheduledTask -TaskName Insight -Confirm:$false
  Write-Host 'Listo: ya no se inicia sola.'
  return
}

$accion = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSScriptRoot\iniciar.ps1`" -Siempre"
$cuando = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
# Sin esto Windows la corta a los 3 dias o al desenchufar, y le da menos prioridad para usar el disco.
$ajustes = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -Priority 5
Register-ScheduledTask -TaskName Insight -Action $accion -Trigger $cuando -Settings $ajustes -Force | Out-Null
Start-ScheduledTask -TaskName Insight
Write-Host 'Listo: se inicio ahora y se va a iniciar sola. El registro queda en data\insight.log'
