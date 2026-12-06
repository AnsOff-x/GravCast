# Serve this folder over http so the page's province boundaries load.
#
#   powershell -ExecutionPolicy Bypass -File .\serve.ps1
#
# Then open the URL it prints - do NOT double-click "alt history.html", because a file:// page is not
# allowed to fetch assets/units.geojson (that is the "Province boundaries could not load" toast).

param([int]$Port = 8080)

$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $here

Write-Host "Alternate History Visualizer - local map server" -ForegroundColor Cyan

# Free the port if an older copy of this server is still running.
try {
  $holders = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($holder in $holders) {
    Write-Host "port $Port is held by PID $($holder.OwningProcess) - stopping it" -ForegroundColor Yellow
    Stop-Process -Id $holder.OwningProcess -Force -ErrorAction SilentlyContinue
  }
  if ($holders) { Start-Sleep -Milliseconds 400 }
} catch { }

$env:PORT = "$Port"
$url = "http://127.0.0.1:$Port/alt%20history.html"
Write-Host "open this in your browser:  $url" -ForegroundColor Green
Start-Process $url
node .\serve.mjs
