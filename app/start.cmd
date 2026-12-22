@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "PYTHONPATH="
set "PYTHONUTF8=1"
set "PY=E:\Flame\Anaconda\python.exe"
if not exist "%PY%" set "PY=python"
echo CAMPFIRE / 1 SQLite demo   2 MariaDB   3 MariaDB + AI   4 SQLite + AI
set "PICK=%~1"
if not defined PICK set /p "PICK=Select 1-4 and press Enter: "
set "FLAGS="
set "REQ=requirements.txt"
set "CAMP_AI=0"
set "CAMP_DB=sqlite"
if "%PICK%"=="1" goto setup
if "%PICK%"=="2" set "FLAGS=--maria"
if "%PICK%"=="2" goto setup
if "%PICK%"=="3" set "FLAGS=--maria --ai"
if "%PICK%"=="4" set "FLAGS=--ai"
if not defined FLAGS goto end
set "REQ=ai.txt"
:setup
if not exist ".campenv\Scripts\python.exe" "%PY%" -m venv .campenv
if not exist ".campenv\Scripts\python.exe" goto end
set "PY=.campenv\Scripts\python.exe"
if exist ".campenv\%REQ%.ready" goto launch
"%PY%" -m pip install -r "%REQ%"
if errorlevel 1 goto end
echo OK > ".campenv\%REQ%.ready"
:launch
"%PY%" -u run.py --browser %FLAGS%
:end
pause
