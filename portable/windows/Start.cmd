@echo off
setlocal DisableDelayedExpansion
set "NoDefaultCurrentDirectoryInExePath=1"
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" >nul 2>nul
if errorlevel 1 (
  echo Installe Node.js 22+ LTS. Install Node.js 22+ LTS. https://nodejs.org/
  pause
  exit /b 1
)
pushd "%~dp0app" || exit /b 1
node.exe --import ./portable-profile.mjs bridge.mjs --web
set "result=%ERRORLEVEL%"
popd
if not "%result%"=="0" pause
exit /b %result%
