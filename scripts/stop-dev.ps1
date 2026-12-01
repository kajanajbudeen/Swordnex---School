$ErrorActionPreference = "SilentlyContinue"
Write-Host "=== Stopping SwordNex EduOS Local Services (Ports 4000 & 5173) ===" -ForegroundColor Yellow

foreach ($port in @(4000, 5173)) {
  $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    if ($c.OwningProcess -and $c.OwningProcess -ne 0) {
      Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
      Write-Host "Stopped PID $($c.OwningProcess) on port $port"
    }
  }
}
Write-Host "Done."
