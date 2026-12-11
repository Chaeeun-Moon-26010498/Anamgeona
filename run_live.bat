@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto dependencies
py -3.12 -c "import struct,sys; sys.exit(struct.calcsize('P') != 8)" >nul 2>&1
if errorlevel 1 goto try_python
py -3.12 -m venv .venv
if errorlevel 1 goto failed
goto dependencies
:try_python
python -c "import sys,struct; sys.exit(sys.version_info[:2] != (3,12) or struct.calcsize('P') != 8)" >nul 2>&1
if errorlevel 1 goto missing
python -m venv .venv
if errorlevel 1 goto failed
:dependencies
".venv\Scripts\python.exe" -m pip --disable-pip-version-check install --no-index -r requirements.txt >nul 2>&1
if not errorlevel 1 goto launch
".venv\Scripts\python.exe" -m pip --disable-pip-version-check install -r requirements.txt
if errorlevel 1 goto failed
:launch
".venv\Scripts\python.exe" app.py --live
if errorlevel 1 goto failed
exit /b 0
:missing
echo Install 64-bit Python 3.12 with the Python Launcher or PATH enabled.
echo To use the offline edition now, open index.html.
pause
exit /b 1
:failed
echo Could not start live AI. Read the error above or open index.html for offline mode.
pause
exit /b 1
