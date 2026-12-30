#!/bin/bash
# CESAG - Programmation des évaluations Moodle (Mac)
cd "$(dirname "$0")/.." || exit 1
PY=".venv-mac/bin/python"

fin() { echo; read -r -p "Appuyez sur Entrée pour fermer..." _; exit "$1"; }

if ! "$PY" -c "import playwright, openpyxl" >/dev/null 2>&1; then
  echo "Première utilisation sur cet ordinateur : installation (quelques minutes)..."
  if ! python3 -c "import venv" >/dev/null 2>&1; then
    echo "Python n'est pas installé. Installez-le depuis https://www.python.org/downloads/ puis relancez."
    fin 1
  fi
  rm -rf .venv-mac
  { python3 -m venv .venv-mac \
    && "$PY" -m pip install -r requirements.txt \
    && "$PY" -m playwright install chromium; } \
    || { echo "L'installation a échoué : faites une capture d'écran de cette fenêtre."; fin 1; }
fi

script() { "$PY" scripts/program_moodle_evaluations.py "$@"; }

while true; do
  echo
  echo "  1. Simulation (rien n'est modifié sur Moodle)"
  echo "  2. Programmer sur Moodle"
  echo "  3. Se connecter (ou se reconnecter) à Moodle"
  echo "  4. Relances étudiants : simulation (rien n'est publié)"
  echo "  5. Relancer les étudiants (annonce Moodle 3 jours avant la clôture)"
  echo "  6. Quitter"
  read -r -p "Votre choix (1 à 6) : " choix || exit 0
  case "$choix" in
    1) script ;;
    2)
      [ -f moodle_session.json ] || script --connexion
      [ -f moodle_session.json ] || continue
      echo "ATTENTION : les modules « À programmer » vont être programmés et rendus visibles sur Moodle."
      read -r -p "Continuer ? (o/n) : " ok
      case "$ok" in o|O) script --execute --voir ;; esac
      ;;
    3) script --connexion ;;
    4) "$PY" scripts/relancer_etudiants.py ;;
    5)
      [ -f moodle_session.json ] || script --connexion
      [ -f moodle_session.json ] || continue
      echo "ATTENTION : une annonce de rappel va être publiée dans les cours concernés (étudiants notifiés)."
      read -r -p "Continuer ? (o/n) : " ok
      case "$ok" in o|O) "$PY" scripts/relancer_etudiants.py --execute --voir ;; esac
      ;;
    6) exit 0 ;;
  esac
done
