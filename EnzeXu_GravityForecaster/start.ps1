# Start (or restart) the DeepSeek connector for the Alternate History Visualizer.
#
#   powershell -ExecutionPolicy Bypass -File .\start.ps1
#   ...or right-click this file and pick "Run with PowerShell".
#
# It does four things so that a stale process can never confuse you again:
#   1. stops whatever is still listening on the port (that is what makes an edit look like it did nothing),
#   2. finds the API key (environment variable, then deepseek-key.txt, then asks you once),
#   3. starts the connector and copies every line into connector-log.txt,
#   4. the connector prints its contract version and start time on the first lines, so you can see at a
#      glance that the running code is the code on disk.
#
# Settings (unitLevel, reasoningEffort, maxTokens, tokenBudget) live in connector-config.json and are
# re-read on every request - those never need a restart. Only *code* changes do.

param(
  [int]$Port = 8787,
  [switch]$NoLog
)

$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $here

Write-Host "Alternate History Visualizer - DeepSeek connector" -ForegroundColor Cyan
Write-Host "folder: $here"

# 1. Free the port ------------------------------------------------------------
$holders = @()
try { $holders = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue } catch { }
foreach ($holder in $holders) {
  $owner = $holder.OwningProcess
  Write-Host "port $Port is held by PID $owner - stopping it so the new code is loaded" -ForegroundColor Yellow
  try { Stop-Process -Id $owner -Force -ErrorAction SilentlyContinue } catch { }
}
if ($holders.Count) { Start-Sleep -Milliseconds 500 }

# 2. Find the API key ---------------------------------------------------------
$keyFile = Join-Path $here 'deepseek-key.txt'
$key = $env:DEEPSEEK_API_KEY
if (-not $key -and (Test-Path -LiteralPath $keyFile)) {
  $key = ([System.IO.File]::ReadAllText($keyFile)).Trim()
  Write-Host "using the API key from deepseek-key.txt (ends ...$($key.Substring([Math]::Max(0, $key.Length - 4))))"
}
if (-not $key) {
  $typed = Read-Host 'Paste the DeepSeek API key (it will not be echoed as a command)'
  $key = $typed.Trim()
  if ($key) {
    $save = Read-Host 'Save it to deepseek-key.txt so you are not asked again? (y/N)'
    if ($save -match '^[Yy]') {
      [System.IO.File]::WriteAllText($keyFile, $key, (New-Object System.Text.UTF8Encoding($false)))
      Write-Host "saved to $keyFile (plain text, this folder only - delete it to revoke)" -ForegroundColor DarkGray
    }
  }
}
if (-not $key) {
  Write-Host 'No API key found: the connector will start but every question will fail.' -ForegroundColor Red
}
$env:DEEPSEEK_API_KEY = $key
$env:PORT = "$Port"

# 3. Run, keeping a log -------------------------------------------------------
$log = Join-Path $here 'connector-log.txt'
Add-Content -LiteralPath $log -Value ("`r`n===== started $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') =====") -ErrorAction SilentlyContinue
if ($NoLog) {
  node .\deepseek-server.mjs
} else {
  Write-Host "log: $log   (open it in Notepad any time; the 'note(s)' lines land here too)" -ForegroundColor DarkGray
  node .\deepseek-server.mjs 2>&1 | Tee-Object -FilePath $log -Append
}
