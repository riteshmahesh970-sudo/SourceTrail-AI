@echo off
setlocal
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo Download the prebuilt release ZIP or install Node 24 and run npm ci and npm run build.
  goto :failure
)
if not exist ".venv\Scripts\python.exe" (
  where py >nul 2>nul
  if errorlevel 1 (
    python -m venv .venv
  ) else (
    py -3 -m venv .venv
  )
  if errorlevel 1 goto :failure
)
if not exist ".venv\installed-v8" (
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 goto :failure
  echo ready>".venv\installed-v8"
)
".venv\Scripts\python.exe" server.py %*
if errorlevel 1 goto :failure
exit /b 0
:failure
echo SourceTrail could not start. Check Python 3.12, the first-time internet connection and the message above.
pause
exit /b 1
