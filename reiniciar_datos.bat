@echo off
chcp 65001 >nul
title Radio Sol Andino - Reiniciar datos
echo.
echo  ==== Reiniciar los datos de la radio ====
echo  Vuelve a crear la base g1_radio como recien instalada (1000 canciones, parrilla y mensajes originales).
echo  Usalo ENTRE participante y participante de las pruebas (Act. 26): asi cada uno empieza igual.
echo  Las canciones que subiste a Musica se conservan.
echo.
call npm run db:instalar
if errorlevel 1 (echo  [X] No se pudo: revisa que MySQL este encendido. & pause & exit /b 1)
echo.
echo  Listo. Recarga la pagina en el navegador (F5) e inicia sesion de nuevo.
pause
