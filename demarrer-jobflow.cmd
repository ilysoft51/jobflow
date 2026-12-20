@echo off
rem JobFlow - lanceur Windows : serveur local + navigateur
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Installe-le sur https://nodejs.org puis relance ce fichier.
  pause
  exit /b 1
)
echo Demarrage de JobFlow... (Ctrl+C pour arreter)
node "proxy\local-proxy.mjs" --open
pause
