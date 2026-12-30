@echo off
cd /d "%~dp0.."
title CESAG - Programmation des evaluations Moodle
set "PY=.venv-win\Scripts\python.exe"

"%PY%" -c "import playwright, openpyxl" >nul 2>&1
if not errorlevel 1 goto menu

echo Premiere utilisation sur cet ordinateur : installation (quelques minutes)...
set "BASE="
py -3 --version >nul 2>&1 && set "BASE=py -3"
if not defined BASE python --version >nul 2>&1 && set "BASE=python"
if not defined BASE goto sanspython
if exist .venv-win rmdir /s /q .venv-win
%BASE% -m venv .venv-win || goto echec
"%PY%" -m pip install -r requirements.txt || goto echec
"%PY%" -m playwright install chromium || goto echec

:menu
echo.
echo   1. Simulation (rien n'est modifie sur Moodle)
echo   2. Programmer sur Moodle
echo   3. Se connecter (ou se reconnecter) a Moodle
echo   4. Relances etudiants : simulation (rien n'est publie)
echo   5. Relancer les etudiants (annonce Moodle 3 jours avant la cloture)
echo   6. Quitter
set "choix="
set /p choix="Votre choix (1 a 6) : "
if "%choix%"=="1" goto simulation
if "%choix%"=="2" goto programmer
if "%choix%"=="3" goto connexion
if "%choix%"=="4" goto relance_simulation
if "%choix%"=="5" goto relancer
if "%choix%"=="6" exit /b 0
goto menu

:simulation
"%PY%" scripts\program_moodle_evaluations.py
goto menu

:programmer
if not exist moodle_session.json "%PY%" scripts\program_moodle_evaluations.py --connexion
if not exist moodle_session.json goto menu
echo ATTENTION : les modules "A programmer" vont etre programmes et rendus visibles sur Moodle.
set "ok=n"
set /p ok="Continuer ? (o/n) : "
if /i "%ok%"=="o" "%PY%" scripts\program_moodle_evaluations.py --execute --voir
goto menu

:connexion
"%PY%" scripts\program_moodle_evaluations.py --connexion
goto menu

:relance_simulation
"%PY%" scripts\relancer_etudiants.py
goto menu

:relancer
if not exist moodle_session.json "%PY%" scripts\program_moodle_evaluations.py --connexion
if not exist moodle_session.json goto menu
echo ATTENTION : une annonce de rappel va etre publiee dans les cours concernes (etudiants notifies).
set "ok=n"
set /p ok="Continuer ? (o/n) : "
if /i "%ok%"=="o" "%PY%" scripts\relancer_etudiants.py --execute --voir
goto menu

:sanspython
echo.
echo Python n'est pas installe. Installez-le depuis https://www.python.org/downloads/
echo en cochant "Add python.exe to PATH", puis relancez ce fichier.
pause
exit /b 1

:echec
echo.
echo L'installation a echoue : faites une capture d'ecran de cette fenetre.
pause
exit /b 1
