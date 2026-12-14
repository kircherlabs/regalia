@echo off
cd /d "%~dp0"
node --disable-warning=ExperimentalWarning scripts\play.ts
if errorlevel 1 pause
