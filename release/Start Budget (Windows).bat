@echo off
title Budget
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed.
  echo Download the LTS version from https://nodejs.org, install it, then run this again.
  start https://nodejs.org
  pause
  exit /b 1
)
if "%PORT%"=="" set PORT=3000
set BUDGET_QUIT=1
echo Budget is running at http://localhost:%PORT%
echo Keep this window open while you use it. Close it to stop.
start "" http://localhost:%PORT%
node --disable-warning=ExperimentalWarning build
pause
