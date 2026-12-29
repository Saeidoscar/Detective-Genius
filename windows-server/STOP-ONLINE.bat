@echo off
setlocal
cd /d "%~dp0"
call "%~dp0stop-local-server.bat"
exit /b %ERRORLEVEL%
