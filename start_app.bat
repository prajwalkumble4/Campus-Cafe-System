@echo off
setlocal
title Campus Cafe System
echo ==========================================================
echo       CAMPUS CAFE PRE-ORDERING ^& INSTANT PICKUP SYSTEM
echo ==========================================================
echo.
echo Starting the full web application on http://localhost:8000...
echo.

cd /d "%~dp0"

:: Check if frontend dist exists; build if missing
if not exist "frontend\dist\index.html" (
    echo Building frontend web assets...
    cd frontend
    call npm run build
    cd ..
)

:: Launch browser after a short delay
start "" powershell -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:8000'"

:: Start Unified Full-Stack FastAPI Server
cd backend
if exist "venv\Scripts\python.exe" (
    .\venv\Scripts\python.exe run.py
) else (
    python run.py
)

pause
