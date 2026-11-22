@echo off
cd /d "%~dp0"
python -m pip install -r requirements.txt
if errorlevel 1 (
  echo Dependency installation failed. Check Python installation.
  pause
  exit /b 1
)
echo.
echo BRICKBARN - Open http://127.0.0.1:8000/ in your browser.
echo Keep this terminal open while playing the game.
echo.
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
pause
