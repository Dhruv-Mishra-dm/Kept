# Puts a Kept icon on the desktop. Run it again if you move this folder.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$path = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Kept.lnk'
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
$link.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$link.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSScriptRoot\launch.ps1`""
$link.WorkingDirectory = $root
$link.IconLocation = "$root\public\kept.ico,0"
$link.Description = 'Plan the day and see if you kept it'
$link.WindowStyle = 7 # minimised, so no black window appears in front
$link.Save()
Write-Output "Created $path"
