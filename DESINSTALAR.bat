@echo off
chcp 65001 >nul
title Quitar ManagerContentX
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\instalar.ps1" -Quitar
pause
