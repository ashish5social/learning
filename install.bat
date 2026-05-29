@echo off
REM ╔══════════════════════════════════════════════════════════════╗
REM ║   Learning Repo — Self-Contained Installer (Windows)        ║
REM ╚══════════════════════════════════════════════════════════════╝

setlocal enabledelayedexpansion
set ROOT=%~dp0
set TOOLS=%ROOT%.tools
set DASHBOARD=%ROOT%test-dashboard
set PYTHON_PROJECT=%ROOT%sf-playwright-tests
set JAVA_PROJECT=%ROOT%sf-selenium-tests
set NODE_VERSION=20.14.0
set JDK_VERSION=17.0.11_9

echo.
echo [install] Learning Repo Installer for Windows
echo.

REM ── Node.js ──────────────────────────────────────────────────────────────
echo [install] Checking Node.js...
set NODE_DIR=%TOOLS%\node
set NODE_EXE=%NODE_DIR%\node.exe

if exist "%NODE_EXE%" (
    echo [OK] Node.js already installed
) else (
    echo [install] Downloading Node.js %NODE_VERSION%...
    if not exist "%TOOLS%" mkdir "%TOOLS%"
    set NODE_URL=https://nodejs.org/dist/v%NODE_VERSION%/node-v%NODE_VERSION%-win-x64.zip
    set NODE_ZIP=%TOOLS%\node.zip
    curl -fsSL "!NODE_URL!" -o "!NODE_ZIP!"
    powershell -Command "Expand-Archive -Path '!NODE_ZIP!' -DestinationPath '!TOOLS%\node_tmp' -Force"
    move "%TOOLS%\node_tmp\node-v%NODE_VERSION%-win-x64" "%NODE_DIR%"
    del "%NODE_ZIP%"
    echo [OK] Node.js installed
)

set PATH=%NODE_DIR%;%PATH%

REM ── Python venv ──────────────────────────────────────────────────────────
echo [install] Checking Python...
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found. Install from https://python.org then re-run.
    exit /b 1
)

set VENV=%PYTHON_PROJECT%\venv
if not exist "%VENV%\Scripts\python.exe" (
    echo [install] Creating Python venv...
    python -m venv "%VENV%"
)

echo [install] Installing Python dependencies...
"%VENV%\Scripts\pip.exe" install --quiet -r "%PYTHON_PROJECT%\requirements.txt"
"%VENV%\Scripts\pip.exe" install --quiet pytest-json-report
"%VENV%\Scripts\playwright.exe" install chromium
echo [OK] Python ready

REM ── JDK ──────────────────────────────────────────────────────────────────
echo [install] Checking Java...
set JDK_DIR=%JAVA_PROJECT%\jdk
if exist "%JDK_DIR%\bin\java.exe" (
    echo [OK] JDK already installed
) else (
    echo [install] Downloading JDK 17...
    set JDK_URL=https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.11%%2B9/OpenJDK17U-jdk_x64_windows_hotspot_%JDK_VERSION%.zip
    set JDK_ZIP=%TOOLS%\jdk.zip
    curl -fsSL "!JDK_URL!" -o "!JDK_ZIP!"
    powershell -Command "Expand-Archive -Path '!JDK_ZIP!' -DestinationPath '!JAVA_PROJECT!\jdk_tmp' -Force"
    move "%JAVA_PROJECT%\jdk_tmp\jdk-17.0.11+9" "%JDK_DIR%"
    del "%JDK_ZIP%"
    echo [OK] JDK 17 installed
)

set JAVA_HOME=%JDK_DIR%
set PATH=%JAVA_HOME%\bin;%PATH%

REM ── Maven ────────────────────────────────────────────────────────────────
echo [install] Checking Maven...
set MVN=%JAVA_PROJECT%\apache-maven-3.9.9\bin\mvn.cmd
if exist "%MVN%" (
    echo [OK] Maven already present
) else (
    echo [install] Downloading Maven 3.9.9...
    set MVN_URL=https://archive.apache.org/dist/maven/maven-3/3.9.9/binaries/apache-maven-3.9.9-bin.zip
    set MVN_ZIP=%TOOLS%\maven.zip
    curl -fsSL "!MVN_URL!" -o "!MVN_ZIP!"
    powershell -Command "Expand-Archive -Path '!MVN_ZIP!' -DestinationPath '!JAVA_PROJECT!' -Force"
    del "%MVN_ZIP%"
    echo [OK] Maven installed
)

REM ── Dashboard ────────────────────────────────────────────────────────────
echo [install] Installing dashboard dependencies...
cd "%DASHBOARD%"
call npm install
call npx prisma generate
call npx prisma db push --skip-generate
cd "%ROOT%"
echo [OK] Dashboard ready

echo.
echo ╔══════════════════════════════════════════════════╗
echo ║          Installation complete!                  ║
echo ╚══════════════════════════════════════════════════╝
echo.
echo   Start the dashboard:   start.bat
echo   Then open:             http://localhost:3333
echo.
