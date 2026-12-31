@echo off
setlocal
title Deploy Campus Cafe to Firebase Hosting
echo ==========================================================
echo        DEPLOY CAMPUS CAFE TO FIREBASE HOSTING
echo ==========================================================
echo.
echo [1/2] Building production frontend assets...
cd /d "%~dp0frontend"
call npm run build
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Frontend build failed!
    pause
    exit /b %ERRORLEVEL%
)
cd /d "%~dp0"

echo.
echo [2/2] Deploying to Firebase Hosting: campus-cafe-system...
where firebase.cmd >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    call firebase.cmd deploy --only hosting --non-interactive
) else (
    call npx -y firebase-tools deploy --only hosting --non-interactive
)

echo.
echo ==========================================================
echo SUCCESS! Deployment completed.
echo Live URL: https://campus-cafe-system.web.app
echo ==========================================================
echo.
pause
