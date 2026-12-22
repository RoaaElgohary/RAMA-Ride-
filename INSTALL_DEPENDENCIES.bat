@echo off
setlocal
cd /d "%~dp0"
echo ==========================================
echo       RAMA Ride - Install Dependencies
echo ==========================================
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 20 or newer, then run this file again.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo npm was not found. Reinstall Node.js with npm included.
  pause
  exit /b 1
)
echo Installing root dependencies...
call npm install
if errorlevel 1 goto failed
echo Installing backend dependencies...
call npm --prefix server install
if errorlevel 1 goto failed
echo Installing frontend dependencies...
call npm --prefix client install
if errorlevel 1 goto failed
echo.
echo Installation completed successfully.
echo Next: double-click START_RAMA_RIDE.bat
pause
exit /b 0
:failed
echo.
echo Installation failed. Check the error above and try again.
pause
exit /b 1
