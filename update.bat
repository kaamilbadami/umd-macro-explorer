@echo off
setlocal
cd /d "%~dp0"
git pull --ff-only
if errorlevel 1 (
  echo Update failed. Check Git and local changes before retrying.
  pause
  exit /b 1
)
echo Update complete. Reload UMD Macro Explorer at chrome://extensions and refresh Marrow.
pause
