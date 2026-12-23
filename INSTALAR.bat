@echo off
chcp 65001 >nul
title Instalar ManagerContentX
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\instalar.ps1"
pause
