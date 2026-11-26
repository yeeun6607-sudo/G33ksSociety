@echo off
cd /d "%~dp0"
echo Close all three artwork windows before continuing.
echo This will restart this exhibition server.
pause
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-chapter1.ps1"
if errorlevel 1 (pause & exit /b 1)
call START-CHAPTER1.cmd
