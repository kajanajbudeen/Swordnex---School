$ErrorActionPreference = "Stop"
Write-Host "=== SwordNex EduOS V5 Health Check ===" -ForegroundColor Cyan

function Test-LocalPortFast([int]$Port, [int]$TimeoutMs = 400) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
    $ok = $iar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)
    if ($ok) { $client.EndConnect($iar); return $true }
    return $false
  } catch { return $false } finally { $client.Dispose() }
}

foreach ($port in @(5432, 6379, 4000, 5173)) {
  $label = switch ($port) {
    5432 { "PostgreSQL" }
    6379 { "Redis/Memurai" }
    4000 { "NestJS API" }
    5173 { "Web Frontend" }
  }
  if (Test-LocalPortFast $port) {
    Write-Host "[UP]   $label (127.0.0.1:$port)" -ForegroundColor Green
  } else {
    Write-Host "[DOWN] $label (127.0.0.1:$port)" -ForegroundColor Yellow
  }
}

try {
  $health = Invoke-RestMethod -Uri "http://localhost:4000/api/v1/health" -Method Get -TimeoutSec 5
  Write-Host "`nAPI Telemetry:" -ForegroundColor Cyan
  $health | ConvertTo-Json -Depth 5
} catch {
  Write-Warning "API /health unreachable: $($_.Exception.Message)"
}

try {
  $web = Invoke-WebRequest -Uri "http://localhost:5173" -UseBasicParsing -TimeoutSec 5
  Write-Host "`nWeb HTTP Status: $($web.StatusCode)" -ForegroundColor Green
} catch {
  Write-Warning "Web :5173 unreachable: $($_.Exception.Message)"
}
