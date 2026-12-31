# Starts Kept and opens it in its own window. Closing the window stops it again.
# The desktop shortcut runs this. Create the shortcut with: npm run shortcut
$ErrorActionPreference = 'Stop'
$port = 3210 # its own port, so other projects on 3000 can keep running
$url = "http://localhost:$port"
$folder = Join-Path $env:LOCALAPPDATA 'Kept'
$log = Join-Path $folder 'server.log'
$errors = Join-Path $folder 'errors.log'
$server = $null
$sign = $null

# Only one start at a time. A second click during the start has nothing to do: the first one opens the window.
$starting = New-Object Threading.Mutex($false, "Kept-$port")
if (-not $starting.WaitOne(0)) { exit }

Add-Type -AssemblyName System.Windows.Forms, System.Drawing

function Test-Kept {
  # Windows takes 2 seconds to refuse a connection to a closed port, so look at the list of open ones first.
  if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -notcontains $port) { return $false }
  $web = New-Object Net.WebClient
  $web.Proxy = $null
  try { return $web.DownloadString("http://127.0.0.1:$port/manifest.webmanifest") -match '"start_url":\s*"/today"' } catch { return $false }
}
function Get-LogTail { (Get-Content $log, $errors -Tail 6 -ErrorAction SilentlyContinue) -join "`n" }

try {
  Set-Location (Split-Path $PSScriptRoot)
  New-Item -ItemType Directory -Force $folder | Out-Null

  if (-not (Test-Kept)) {
    $sign = New-Object Windows.Forms.Form -Property @{ Text = 'Kept'; FormBorderStyle = 'None'; StartPosition = 'CenterScreen'; Size = '260, 84'; TopMost = $true; ShowInTaskbar = $false; BackColor = '#17583d'; ForeColor = 'White'; Font = New-Object Drawing.Font('Segoe UI', 14) }
    $sign.Controls.Add((New-Object Windows.Forms.Label -Property @{ Text = "Opening Kept$([char]0x2026)"; Dock = 'Fill'; TextAlign = 'MiddleCenter' }))
    $sign.Show()
    [Windows.Forms.Application]::DoEvents()

    if (-not (Test-Path '.next\BUILD_ID')) {
      throw "Kept has not been built yet. Open a terminal in this folder:`n$(Get-Location)`n`nThen run:`nnpm install`nnpm run setup`nnpm run build"
    }
    $env:BETTER_AUTH_URL = $url
    $io = @{ NoNewWindow = $true; PassThru = $true; RedirectStandardOutput = $log; RedirectStandardError = $errors }
    $setup = Start-Process node -ArgumentList 'node_modules/tsx/dist/cli.mjs', 'scripts/setup.ts' @io
    [void]$setup.Handle # without this, ExitCode stays empty
    $setup.WaitForExit() # -Wait is half a second slower
    if ($setup.ExitCode -ne 0) { throw "Kept could not prepare its database.`n`n$(Get-LogTail)" }

    # 127.0.0.1 keeps it reachable from this computer only.
    $server = Start-Process node -ArgumentList 'node_modules/next/dist/bin/next', 'start', '-p', $port, '-H', '127.0.0.1' @io
    $until = (Get-Date).AddSeconds(90) # a laptop that has just been switched on can be slow
    while (-not (Test-Kept)) {
      if ($server.HasExited -and (Get-LogTail) -match 'EADDRINUSE') { throw "Another program is using port $port, which Kept needs. Close that program, or restart the computer, and try again." }
      if ($server.HasExited -or (Get-Date) -gt $until) { throw "Kept did not start.`n`n$(Get-LogTail)" }
      [Windows.Forms.Application]::DoEvents()
      Start-Sleep -Milliseconds 50
    }
  }

  $browser = 'chrome.exe', 'msedge.exe' |
    ForEach-Object { (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$_" -ErrorAction SilentlyContinue).'(default)' } |
    Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
  if (-not $browser) { throw 'Kept needs Google Chrome or Microsoft Edge to open its window.' }
  # A profile of its own is what makes it possible to tell when this window is closed.
  $window = Start-Process $browser -PassThru -ArgumentList "--app=$url/today", "--user-data-dir=`"$folder\browser`"", '--no-first-run', '--no-default-browser-check', '--disable-background-mode'
  [void]$window.WaitForInputIdle(10000)
  if ($sign) { $sign.Close() }
  $starting.ReleaseMutex()
  $window.WaitForExit()
} catch {
  if ($sign) { $sign.Close() }
  try { $starting.ReleaseMutex() } catch {} # so another click can try again
  [void][Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Kept', 'OK', 'Warning')
} finally {
  if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -Force }
}
