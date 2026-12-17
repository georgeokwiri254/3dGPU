@echo off
title AI Silicon Empire
cd /d "%~dp0"
where npm >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org && pause && exit /b 1)
if not exist node_modules call npm install
echo Starting the game... close this window to stop it.
call npm run dev -- --open
