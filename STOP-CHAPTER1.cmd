@echo off
cd /d "%~dp0"
echo Close the three artwork windows first to release camera and serial devices.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-chapter1.ps1"
if errorlevel 1 (pause & exit /b 1)
pause
