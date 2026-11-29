@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo SIMULATION : rien ne sera modifie sur Moodle.
echo.
python scripts\program_moodle_evaluations.py
pause
