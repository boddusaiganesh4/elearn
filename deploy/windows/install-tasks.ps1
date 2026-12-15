# Start eLearn at boot and back it up every night, with Windows Task Scheduler (no extra software).
# Run once from an elevated PowerShell:   powershell -ExecutionPolicy Bypass -File deploy\windows\install-tasks.ps1
# Remove them again with:                 powershell -ExecutionPolicy Bypass -File deploy\windows\install-tasks.ps1 -Remove
param(
  [switch]$Remove,
  [string]$BackupTime = "02:30"
)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$node = (Get-Command node).Source
$names = @("eLearn services", "eLearn nightly backup")

if ($Remove) {
  foreach ($n in $names) {
    if (Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName $n -Confirm:$false; "Removed $n" }
  }
  return
}

# The services read the root .env (secrets, Gemini keys) exactly as "npm start" does.
$start = New-ScheduledTaskAction -Execute $node -Argument "scripts/dev.mjs all" -WorkingDirectory $root
$boot = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable
Register-ScheduledTask -TaskName $names[0] -Action $start -Trigger $boot -Settings $settings -User "SYSTEM" -RunLevel Highest -Force | Out-Null

$backup = New-ScheduledTaskAction -Execute $node -Argument "scripts/backup.mjs" -WorkingDirectory $root
$nightly = New-ScheduledTaskTrigger -Daily -At $BackupTime
Register-ScheduledTask -TaskName $names[1] -Action $backup -Trigger $nightly -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) -User "SYSTEM" -RunLevel Highest -Force | Out-Null

"Installed: '$($names[0])' (at boot) and '$($names[1])' (daily at $BackupTime). Check with:  node scripts\doctor.mjs"
