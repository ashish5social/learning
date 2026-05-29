@echo off
set ROOT=%~dp0
set NODE_DIR=%ROOT%.tools\node
set DASHBOARD=%ROOT%test-dashboard

if exist "%NODE_DIR%\node.exe" set PATH=%NODE_DIR%;%PATH%

if not exist "%DASHBOARD%\node_modules" (
    echo [ERROR] Dashboard not set up. Run install.bat first.
    exit /b 1
)

echo.
echo   Starting Test Dashboard...
echo   URL: http://localhost:3333
echo   Press Ctrl+C to stop
echo.

cd "%DASHBOARD%"
npm run dev
