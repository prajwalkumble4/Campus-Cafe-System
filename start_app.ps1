# Campus Cafe System - PowerShell Launcher
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "      CAMPUS CAFE PRE-ORDERING & INSTANT PICKUP SYSTEM    " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$RootPath = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootPath

# Build frontend if dist is missing
if (-not (Test-Path "$RootPath\frontend\dist\index.html")) {
    Write-Host "Building frontend web assets..." -ForegroundColor Yellow
    Set-Location "$RootPath\frontend"
    npm run build
    Set-Location $RootPath
}

# Open browser in 2 seconds
Start-Job -ScriptBlock {
    Start-Sleep -Seconds 2
    Start-Process "http://localhost:8000"
} | Out-Null

Write-Host "Starting Unified Full-Stack Server at http://localhost:8000..." -ForegroundColor Green
Set-Location "$RootPath\backend"

if (Test-Path "$RootPath\backend\venv\Scripts\python.exe") {
    & "$RootPath\backend\venv\Scripts\python.exe" run.py
} else {
    python run.py
}
