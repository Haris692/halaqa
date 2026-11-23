$a = New-ScheduledTaskAction -Execute 'C:\Windows\System32\wsl.exe' -Argument '-d Ubuntu-24.04 -u root --exec /bin/sleep infinity'
$t = New-ScheduledTaskTrigger -AtStartup
$p = New-ScheduledTaskPrincipal -UserId 'Haris' -LogonType S4U -RunLevel Highest
$s = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName 'Halaqa serveur (WSL)' -Action $a -Trigger $t -Principal $p -Settings $s -Force | Out-Null
wsl --shutdown
Start-ScheduledTask -TaskName 'Halaqa serveur (WSL)'
Start-Sleep 5
(Get-ScheduledTask -TaskName 'Halaqa serveur (WSL)').State
powercfg /change standby-timeout-ac 0; powercfg /change hibernate-timeout-ac 0
"veille desactivee (secteur)"
