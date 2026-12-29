@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Control.ps1" CHECK
set "result=%ERRORLEVEL%"
if not "%DG_UNATTENDED%"=="1" pause
exit /b %result%
