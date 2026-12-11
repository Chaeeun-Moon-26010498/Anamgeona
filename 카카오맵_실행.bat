@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 goto python
py -3 app.py --port 8080
goto done
:python
python app.py --port 8080
:done
if errorlevel 1 pause
