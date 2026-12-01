@echo off
chcp 65001 >nul
title Radio Sol Andino - Instalacion
echo.
echo  ==== Radio Sol Andino 98.7 FM - Instalacion ====
echo.
where node >nul 2>nul || (echo  [X] Falta Node.js 24. Instalalo desde https://nodejs.org y vuelve a ejecutar este archivo. & pause & exit /b 1)
for /f "tokens=1 delims=." %%v in ('node -v') do set NODEV=%%v
echo  Node.js %NODEV:~1% detectado.
if not exist .env (
  copy .env.example .env >nul
  echo  Se creo el archivo .env. Escribe ahi la contrasena de tu MySQL ^(DB_PASSWORD^), guarda y cierra el Bloc de notas.
  notepad .env
)
echo.
echo  [1/3] Instalando dependencias...
call npm install --no-fund --no-audit || (echo  [X] Fallo npm install & pause & exit /b 1)
echo.
echo  [2/3] Creando la base de datos con 1000 canciones...
call npm run db:instalar
if errorlevel 1 (
  echo.
  echo  [X] No se pudo crear la base de datos.
  echo      1. Revisa que MySQL este encendido ^(Servicios: MySQL91 "En ejecucion"^).
  echo      2. Abre el archivo .env con el Bloc de notas y corrige DB_PASSWORD ^(y DB_PORT si tu MySQL no usa 3306^).
  echo      3. Vuelve a ejecutar instalar.bat
  notepad .env
  pause
  exit /b 1
)
echo.
echo  [3/3] Construyendo la aplicacion...
call npm run build || (echo  [X] Fallo la construccion & pause & exit /b 1)
echo.
echo  ==== Listo. Para abrir la radio ejecuta iniciar.bat ====
pause
