@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\concurrently\package.json" (
  echo Dependencies are missing. Running the installer first...
  call "%~dp0INSTALL_DEPENDENCIES.bat"
  if errorlevel 1 exit /b 1
)
if not exist "server\node_modules\dotenv\package.json" (
  echo Backend dependencies are missing. Run INSTALL_DEPENDENCIES.bat first.
  pause
  exit /b 1
)
if not exist "client\node_modules\vite\package.json" (
  echo Frontend dependencies are missing. Run INSTALL_DEPENDENCIES.bat first.
  pause
  exit /b 1
)
if not exist "server\.env" (
  echo server\.env is missing. Restore it from the supplied project configuration.
  pause
  exit /b 1
)
echo Starting RAMA Ride...
echo Frontend: http://localhost:5173
echo Backend:  http://localhost:5000/api/health
echo Keep this window open while using the app.
call npm run dev
pause
