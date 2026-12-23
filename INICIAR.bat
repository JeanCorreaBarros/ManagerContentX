@echo off
chcp 65001 >nul
cd /d "%~dp0"
title ManagerContentX
where node >nul 2>nul || (echo Falta Node.js. Instalalo desde https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install || (pause & exit /b 1)
if not exist .env copy .env.example .env >nul
if /i not "%~1"=="--demo" node servidor/claude.js --si-falta
node servidor/index.js --abrir %*
pause
