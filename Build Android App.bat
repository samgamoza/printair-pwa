@echo off
rem Builds the Android app for Google Play. See docs\PLAY-STORE.md.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js is not installed. Get it from https://nodejs.org then run this again.
  pause
  exit /b 1
)
node scripts\android-build.mjs
echo.
pause
