@echo off
setlocal DisableDelayedExpansion
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -File "%~dp0Install.ps1"
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo Installation interrompue. Installation stopped. Voir README.txt / See README.txt.
pause
exit /b %result%
