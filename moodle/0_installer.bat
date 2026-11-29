@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo Installation des outils (une seule fois)...
python -m pip install -r requirements.txt || goto erreur
python -m playwright install chromium || goto erreur
echo.
echo Installation terminee. Etape suivante : 1_connexion_moodle.bat
pause
exit /b 0
:erreur
echo.
echo Echec : verifiez que Python est installe (https://www.python.org, cocher "Add Python to PATH").
pause
