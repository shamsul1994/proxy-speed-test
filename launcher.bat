@echo off
REM Launcher for proxy-tester (Windows)
SETLOCAL
set ROOT=%~dp0
set EXE=%ROOT%dist\proxy-tester.exe
set PROXIES=%ROOT%examples\proxies.txt
if exist "%EXE%" (
  start "" "%EXE%" --serve --loop --proxies "%PROXIES%"
) else (
  echo dist\proxy-tester.exe not found, falling back to node
  start "" cmd /c "node "%ROOT%bin\proxy-tester.js" --serve --loop --proxies "%PROXIES%""
)
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8787"
ENDLOCAL
