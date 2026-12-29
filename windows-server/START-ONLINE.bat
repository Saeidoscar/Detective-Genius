@echo off
setlocal
cd /d "%~dp0"
set "TUNNEL_TRANSPORT_PROTOCOL=http2"
call "%~dp0start-local-server.bat"
exit /b %ERRORLEVEL%
