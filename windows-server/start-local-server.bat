@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Internet.ps1" start
set "rc=%ERRORLEVEL%"
if not "%DG_UNATTENDED%"=="1" pause
exit /b %rc%
