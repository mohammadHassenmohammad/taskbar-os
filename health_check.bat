@echo off
echo Probing JARVIS Local Voice Engine at http://127.0.0.1:8000/health ...
curl -s http://127.0.0.1:8000/health
echo.
echo Probing Status at http://127.0.0.1:8000/status ...
curl -s http://127.0.0.1:8000/status
echo.
pause

