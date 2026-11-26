$ErrorActionPreference = 'Stop'
try {
 $projectRoot = Split-Path $PSScriptRoot -Parent
 $portFile = Join-Path $projectRoot 'windows-port.txt'
 if (!(Test-Path $portFile)) { Write-Host 'No saved server address. Nothing to stop.'; exit 0 }
 $port = 0
 if (![int]::TryParse((Get-Content $portFile -Raw).Trim(), [ref]$port) -or $port -lt 1024 -or $port -gt 65535) { throw 'Invalid windows-port.txt. Do not stop another server manually by PID.' }
 try { $health = Invoke-RestMethod "http://localhost:$port/health.json" -TimeoutSec 2 } catch { Write-Host 'Server already stopped.'; exit 0 }
 $sha = [Security.Cryptography.SHA256]::Create()
 $instance = ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($projectRoot.ToLowerInvariant())))).Replace('-','').Substring(0,16)
 $sha.Dispose()
 if ($health.app -ne 'g33ks-chapter1' -or $health.instance -ne $instance) { throw 'This address belongs to another exhibition. It was not stopped.' }
 $serverId = 0
 if (![int]::TryParse([string]$health.pid,[ref]$serverId) -or $serverId -le 0) { throw 'Cannot identify this server. Close its Node console window manually.' }
 $processInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $serverId"
 $scriptPath = Join-Path $PSScriptRoot 'serve.mjs'
 if (!$processInfo -or !$processInfo.CommandLine -or $processInfo.CommandLine.IndexOf($scriptPath,[StringComparison]::OrdinalIgnoreCase) -lt 0 -or $processInfo.Name -ne 'node.exe') { throw 'Process identity could not be confirmed. No process was stopped.' }
 Stop-Process -Id $serverId -ErrorAction Stop
 Write-Host 'This project server has stopped. Other browsers, servers and versions were not stopped.'
} catch {
 Write-Host ('STOP FAILED: '+$_.Exception.Message) -ForegroundColor Red
 exit 1
}
