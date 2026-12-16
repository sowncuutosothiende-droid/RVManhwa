@echo off
cd /d "%~dp0"
title Thien Tong Truyen
where node >nul 2>nul
if errorlevel 1 (
  echo Chua cai Node.js. Hay tai ban LTS tai https://nodejs.org roi chay lai file nay.
  pause
  exit /b
)
if not exist node_modules (
  echo Dang cai thu vien lan dau, doi 1-2 phut...
  call npm install --omit=dev
  if errorlevel 1 ( pause & exit /b )
)
echo.
echo  Web dang chay tai: http://localhost:3000
echo  Du lieu luu trong: %cd%\data
echo  Dong cua so nay de TAT web.
echo.
call npm start
pause
