@echo off
echo Stopping Local Indic Parler-TTS Service (Port 8000)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8000') do (
    taskkill /F /PID %%a 2>nul
)
echo Local TTS Service stopped.

