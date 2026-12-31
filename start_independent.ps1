# Campus Cafe System - Independent Standalone Launcher (No Server Required)
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "      CAMPUS CAFE PRE-ORDERING & INSTANT PICKUP SYSTEM    " -ForegroundColor Yellow
Write-Host "            STANDALONE / INDEPENDENT OFFLINE MODE         " -ForegroundColor Green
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

Write-Host "Launching standalone app in your default browser (ZERO server needed)..." -ForegroundColor Green
Start-Process "$RootPath\frontend\dist\index.html"

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "App launched successfully!" -ForegroundColor Green
Write-Host "Running in 100% independent standalone mode with:" -ForegroundColor White
Write-Host "  - 2+ dummy Student accounts (alex.sharma@gmail.com, priya.patel@gmail.com)" -ForegroundColor White
Write-Host "  - 2+ dummy Cafe Owner accounts (central.owner@gmail.com, engg.kiosk@gmail.com)" -ForegroundColor White
Write-Host "  - 28 food items per cafe across all 3 campus outlets" -ForegroundColor White
Write-Host "  - Local storage cart, OTP verification & order tracking" -ForegroundColor White
Write-Host "==========================================================" -ForegroundColor Cyan

