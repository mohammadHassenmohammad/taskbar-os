@echo off
echo ========================================================
echo   TaskBar OS - Local Indic Parler-TTS Neural Voice Engine
echo   Hardware: NVIDIA GeForce RTX 3050 (4GB VRAM)
echo   Endpoint: http://127.0.0.1:8000
echo ========================================================
cd /d "%~dp0"
if exist "local_tts\venv\Scripts\python.exe" (
    cd local_tts
    ".\venv\Scripts\python.exe" -m uvicorn app:app --host 127.0.0.1 --port 8000
) else if exist "venv\Scripts\python.exe" (
    ".\venv\Scripts\python.exe" -m uvicorn app:app --host 127.0.0.1 --port 8000
) else (
    echo [ERROR] Python environment not found! Run setup first.
    pause
)

