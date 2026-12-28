@echo off
setlocal
cd /d "%~dp0"
if exist "runtime\node.exe" (
  set "ARK_NODE=%~dp0runtime\node.exe"
) else (
  set "ARK_NODE=node.exe"
)
"%ARK_NODE%" -e "process.exit(+process.versions.node.split('.')[0] >= 24 ? 0 : 1)" 2>nul
if errorlevel 1 (
  echo Node.js 24 or newer is required. Get the Windows portable package or see README.md.
  echo https://github.com/qismat243/arknights-guide/releases/latest
  pause
  exit /b 1
)
if not defined ARK_PORT set ARK_PORT=4174
"%ARK_NODE%" scripts\launch.mjs --open --plan
if errorlevel 1 pause
endlocal
