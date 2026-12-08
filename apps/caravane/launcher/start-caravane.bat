@echo off
title Caravane Solident - NE PAS FERMER
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0lancer.ps1"
echo.
pause
