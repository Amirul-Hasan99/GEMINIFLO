@echo off
setlocal enabledelayedexpansion

title GEMINIFLO - Local Runner
cls

echo =====================================================================
echo                 GEMINIFLO - FLORIST BOOKING APP
echo               Database: Supabase PostgreSQL (Vercel API)
echo =====================================================================
echo.

:: Check Flutter installation
where flutter >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Flutter SDK tidak ditemukan di PATH sistem Anda!
    echo Pastikan Flutter sudah terinstal dan ditambahkan ke System Environment Variables.
    pause
    exit /b 1
)

set "API_URL=https://geminiflo-api.vercel.app/api"
set "WEB_PORT=7357"
set "DART_DEFINES=--dart-define=API_BASE_URL=%API_URL%"
where node >nul 2>&1
if %errorlevel% equ 0 (
    for /f "delims=" %%k in ('node -e "try{const j=require('./android/app/google-services.json');console.log(j.client?.[0]?.api_key?.[0]?.current_key||'')}catch{}" 2^>nul') do (
        if not "%%k"=="" set "DART_DEFINES=!DART_DEFINES! --dart-define=FIREBASE_WEB_API_KEY=%%k"
    )
)

echo [INFO] Memeriksa status device yang tersedia...
echo.
call flutter devices
echo.
echo =====================================================================
echo  Pilih target platform untuk menjalankan GEMINIFLO:
echo =====================================================================
echo  [1] Google Chrome (Web Browser)
echo  [2] Mozilla Firefox (Web Browser)
echo  [3] Microsoft Edge (Web Browser)
echo  [4] Windows Desktop
echo  [5] Android Device / Emulator
echo  [6] Auto Detect (Perangkat yang aktif pertama)
echo  [7] Cek Analisis ^& Test (flutter analyze ^& test)
echo  [8] Keluar
echo =====================================================================
echo.

set /p choice="Masukkan nomor pilihan Anda (1-8) [Default: 1]: "
if "%choice%"=="" set choice=1

if "%choice%"=="1" goto run_chrome
if "%choice%"=="2" goto run_firefox
if "%choice%"=="3" goto run_edge
if "%choice%"=="4" goto run_windows
if "%choice%"=="5" goto run_android
if "%choice%"=="6" goto run_auto
if "%choice%"=="7" goto run_check
if "%choice%"=="8" (
    echo Keluar.
    exit /b 0
)

echo Pilihan tidak valid!
pause
exit /b 1

:run_chrome
echo.
echo [INFO] Menjalankan GEMINIFLO di Google Chrome...
call flutter run -d chrome --web-port %WEB_PORT% %DART_DEFINES%
goto end

:run_firefox
echo.
echo [INFO] Menjalankan GEMINIFLO di Mozilla Firefox (http://localhost:%WEB_PORT%)...
if exist "C:\Program Files\Mozilla Firefox\firefox.exe" (
    start "" /b cmd /c "timeout /t 8 /nobreak >nul & start "" "C:\Program Files\Mozilla Firefox\firefox.exe" http://localhost:%WEB_PORT%"
) else if exist "C:\Program Files (x86)\Mozilla Firefox\firefox.exe" (
    start "" /b cmd /c "timeout /t 8 /nobreak >nul & start "" "C:\Program Files (x86)\Mozilla Firefox\firefox.exe" http://localhost:%WEB_PORT%"
) else (
    where firefox >nul 2>&1
    if !errorlevel! equ 0 (
        start "" /b cmd /c "timeout /t 8 /nobreak >nul & start "" firefox http://localhost:%WEB_PORT%"
    ) else (
        echo [PERINGATAN] Mozilla Firefox tidak ditemukan. Buka manual http://localhost:%WEB_PORT% di Firefox.
    )
)
call flutter run -d web-server --web-hostname localhost --web-port %WEB_PORT% %DART_DEFINES%
goto end

:run_edge
echo.
echo [INFO] Menjalankan GEMINIFLO di Microsoft Edge...
call flutter run -d edge --web-port %WEB_PORT% %DART_DEFINES%
goto end

:run_windows
echo.
echo [INFO] Menjalankan GEMINIFLO di Windows Desktop...
call flutter run -d windows %DART_DEFINES%
goto end

:run_android
echo.
echo [INFO] Menjalankan GEMINIFLO di Android Device / Emulator...
call flutter run -d android %DART_DEFINES%
goto end

:run_auto
echo.
echo [INFO] Menjalankan GEMINIFLO di target default...
call flutter run %DART_DEFINES%
goto end

:run_check
echo.
echo [INFO] Menjalankan flutter analyze...
call flutter analyze
echo.
echo [INFO] Menjalankan flutter test...
call flutter test
goto end

:end
echo.
echo Selesai.
pause
