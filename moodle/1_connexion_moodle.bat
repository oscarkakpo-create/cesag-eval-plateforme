@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo Une fenetre Moodle va s'ouvrir : connectez-vous normalement.
python scripts\program_moodle_evaluations.py --connexion
pause
