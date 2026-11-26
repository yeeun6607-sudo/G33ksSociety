$ErrorActionPreference = 'Stop'
$launchLock = $null
$transcriptStarted = $false
try {
 $logRoot = Join-Path (Split-Path $PSScriptRoot -Parent) 'windows-logs'
 New-Item -ItemType Directory -Force $logRoot | Out-Null
 $launchLock = [IO.File]::Open((Join-Path $logRoot 'start.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
 Start-Transcript -Path (Join-Path $logRoot ('start-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.txt')) | Out-Null
 $transcriptStarted = $true
 $projectRoot = Split-Path $PSScriptRoot -Parent
 if (!(Test-Path "$projectRoot\dist\index.html")) { throw 'Extract the entire ZIP first. dist/index.html is missing.' }
 $nodePath = Join-Path $projectRoot 'runtime\windows-x64\node.exe'
 if (!(Test-Path $nodePath)) { $nodePath = (Get-Command node -ErrorAction Stop).Source }
 $nodeVersion = & $nodePath -p "process.versions.node"
 if ([version]$nodeVersion -lt [version]'22.12.0') { throw 'Node.js 22.12 or newer is required.' }
 $chromeCandidates = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe")
 $chromePath = $chromeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
 if (!$chromePath) { throw 'Install Google Chrome, then run START-CHAPTER1.cmd again.' }
 $whaleCandidates = @("$env:ProgramFiles\Naver\Naver Whale\Application\whale.exe", "${env:ProgramFiles(x86)}\Naver\Naver Whale\Application\whale.exe", "$env:LOCALAPPDATA\Naver\Naver Whale\Application\whale.exe", "$env:ProgramFiles\Naver\Whale\Application\whale.exe")
 $whalePath = $whaleCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
 $edgeCandidates = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe")
 $edgePath = $edgeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
 if (!$whalePath) { throw 'Install Naver Whale for Chapter 1-2 first.' }
 if (!$edgePath) { throw 'Install Microsoft Edge for Chapter 1-3 first.' }
 $sha = [Security.Cryptography.SHA256]::Create()
 $instance = ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($projectRoot.ToLowerInvariant())))).Replace('-','').Substring(0,16)
 $sha.Dispose()
 $portFile = Join-Path $projectRoot 'windows-port.txt'
 $port = 0
 if (Test-Path $portFile) { [int]::TryParse((Get-Content $portFile -Raw).Trim(), [ref]$port) | Out-Null }
 if ($port -lt 1024 -or $port -gt 65535) { $port = 0 }
 $health = $null
 if ($port) { try { $health = Invoke-RestMethod "http://localhost:$port/health.json" -TimeoutSec 2 } catch {} }
 if ($health -and $health.app -eq 'g33ks-chapter1' -and $health.instance -eq $instance) {
  Write-Host 'This exhibition server is already running. Existing screens are unchanged.'
  $answer = Read-Host 'Open another set of artwork windows? Type Y only if needed (default N)'
  if ($answer -notmatch '^[Yy]$') { return }
 }
 if (!$health -or $health.instance -ne $instance) {
  # Find a free port; do not reuse or stop another exhibition's server.
  $available = $false
  if ($port) {
   try { $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$port); $listener.Start(); $available=$true; $listener.Stop() } catch { $available=$false }
  }
  if (!$available) {
   $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
   $listener.Start(); $port=$listener.LocalEndpoint.Port; $listener.Stop()
  }
  $oldPort=$env:PORT; $oldInstance=$env:G33KS_INSTANCE
  try {
   $env:PORT=[string]$port; $env:G33KS_INSTANCE=$instance
   $serverProcess=Start-Process -FilePath $nodePath -WorkingDirectory $projectRoot -ArgumentList ('"'+(Join-Path $PSScriptRoot 'serve.mjs')+'"') -PassThru
  } finally { $env:PORT=$oldPort; $env:G33KS_INSTANCE=$oldInstance }
  $health=$null
  for ($attempt=0; $attempt -lt 20; $attempt++) {
   Start-Sleep -Milliseconds 500
   try { $health=Invoke-RestMethod "http://localhost:$port/health.json" -TimeoutSec 2 } catch {}
   if (($health -and $health.instance -eq $instance) -or $serverProcess.HasExited) { break }
  }
 }
 if (!$health -or $health.app -ne 'g33ks-chapter1' -or $health.instance -ne $instance) { throw 'Server could not start. Run this command again.' }
 [IO.File]::WriteAllText($portFile,[string]$port)
 $baseUrl="http://localhost:$port"
 # Each browser owns its own device permission and receives serial directly.
 Start-Process $chromePath -ArgumentList "--app=$baseUrl/?work=archive"
 Start-Process $whalePath -ArgumentList "--app=$baseUrl/?work=boy-compare"
 Start-Process $edgePath -ArgumentList "--app=$baseUrl/?work=horse"
 Write-Host "1-1 Chrome: $baseUrl/?work=archive"
 Write-Host "1-2 Whale:  $baseUrl/?work=boy-compare"
 Write-Host "1-3 Edge:   $baseUrl/?work=horse"
 Write-Host 'Close artwork windows, then run STOP-CHAPTER1.cmd to finish the day.' 
 Write-Host 'In Chrome: move to monitor 1 and click Start Exhibition to activate sound and fullscreen.'
 Write-Host 'In Whale/Edge: open the sensor tab, connect the correct COM port, then start exhibition mode. Press E or Esc for settings. Keep the Node server window open.'
} catch {
 Write-Host ('START FAILED: '+$_.Exception.Message) -ForegroundColor Red
 exit 1
} finally {
 if ($transcriptStarted) { Stop-Transcript | Out-Null }
 if ($launchLock) { $launchLock.Dispose() }
}

