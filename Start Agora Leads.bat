@echo off
title Agora Leads
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing packages, one time only...
  call npm install
  if errorlevel 1 ( pause & exit /b 1 )
)

if not exist client\dist\index.html (
  echo Building the interface, one time only...
  call npm run build
  if errorlevel 1 ( pause & exit /b 1 )
)

set AGORA_OPEN=1
node --disable-warning=ExperimentalWarning server/index.js
pause
