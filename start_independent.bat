@echo off
setlocal
title Campus Cafe System - Independent Offline Mode
echo ==========================================================
echo       CAMPUS CAFE PRE-ORDERING & INSTANT PICKUP SYSTEM
echo             STANDALONE / INDEPENDENT OFFLINE MODE
echo ==========================================================
echo.
echo Launching the web application independently (ZERO backend server required)...
echo.

cd /d "%~dp0"

:: Check if frontend dist exists; build if missing
if not exist "frontend\dist\index.html" (
    echo Building frontend web assets...
    cd frontend
    call npm run build
    cd ..
)

:: Launch standalone index.html in the default web browser directly
echo Opening Campus Cafe in your default browser...
start "" "%~dp0frontend\dist\index.html"

echo.
echo ==========================================================
echo App opened successfully!
echo Running in 100%% independent standalone mode with:
echo  - 2+ dummy Student accounts (alex.sharma@gmail.com, priya.patel@gmail.com)
echo  - 2+ dummy Cafe Owner accounts (central.owner@gmail.com, engg.kiosk@gmail.com)
echo  - 28 food items per cafe (Central, Engg Kiosk, Library Cafe)
echo  - Offline cart, simulated OTP verification, and status updates
echo ==========================================================
echo.
pause

