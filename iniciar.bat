@echo off
chcp 65001 >nul
title Radio Sol Andino - Servidor
if not exist dist\server\entry.mjs (
  echo.
  echo  [X] La aplicacion todavia no esta instalada.
  echo      Ejecuta primero instalar.bat y espera a que diga "Listo".
  echo.
  pause
  exit /b 1
)
echo  Iniciando Radio Sol Andino...
set ABRIR_NAVEGADOR=1
call npm start
pause
