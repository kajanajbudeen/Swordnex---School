param(
  [switch]$BuildApi = $false
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Write-Host "=== SwordNex EduOS V5 Local Startup ===" -ForegroundColor Cyan

function Test-LocalPortFast([int]$Port, [int]$TimeoutMs = 400) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
    $ok = $iar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)
    if ($ok) { $client.EndConnect($iar); return $true }
    return $false
  } catch { return $false } finally { $client.Dispose() }
}

if (-not (Test-LocalPortFast 5432)) {
  Write-Warning "PostgreSQL port 5432 is not reachable. Attempting to start Windows service..."
  $svc = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($svc -and $svc.Status -ne "Running") { Start-Service $svc.Name }
}

if (Test-LocalPortFast 6379) {
  Write-Host "[OK] Redis/Memurai reachable on 127.0.0.1:6379" -ForegroundColor Green
} else {
  Write-Warning "[WARN] Redis port 6379 is NOT reachable. Strict production queues require Redis."
}

if ($BuildApi) {
  Set-Location $RepoRoot
  pnpm --filter @swordnex/api run build
}

if (-not (Test-LocalPortFast 4000)) {
  Write-Host "Starting SwordNex API (port 4000)..."
  Start-Process -FilePath "node" -ArgumentList "dist/main.js" -WorkingDirectory "$RepoRoot\apps\api" -WindowStyle Hidden
} else {
  Write-Host "[OK] SwordNex API already listening on port 4000" -ForegroundColor Green
}

if (-not (Test-LocalPortFast 5173)) {
  Write-Host "Starting SwordNex Web Vite Dev Server (port 5173)..."
  Start-Process -FilePath "pnpm.cmd" -ArgumentList "exec", "vite", "--port", "5173", "--strictPort", "--host" -WorkingDirectory "$RepoRoot\apps\web" -WindowStyle Hidden
} else {
  Write-Host "[OK] SwordNex Web already listening on port 5173" -ForegroundColor Green
}

Start-Sleep -Seconds 2
& "$PSScriptRoot\health-check.ps1"
