@echo off
call "%~dp0Build.cmd"
if errorlevel 1 (
  pause
  exit /b 1
)
start "" "%~dp0dist\AxolotlSkin-Setup.exe"
