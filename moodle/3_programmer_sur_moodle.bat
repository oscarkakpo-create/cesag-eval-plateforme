@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo ATTENTION : les modules "A programmer" vont etre programmes et rendus visibles sur Moodle.
set /p ok="Continuer ? (o/n) "
if /i not "%ok%"=="o" exit /b 0
python scripts\program_moodle_evaluations.py --execute --voir
pause
