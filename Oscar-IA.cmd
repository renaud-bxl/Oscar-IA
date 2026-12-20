@echo off
cd /d "%~dp0"
node bridge.mjs --web
if errorlevel 1 pause
