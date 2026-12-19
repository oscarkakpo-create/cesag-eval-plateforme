# CESAG ONLINE — Mini-Plateforme d’Évaluation des Enseignements 2026-2027

Application dédiée à la planification et au suivi-évaluation des enseignements sur Moodle (`https://formations.cesagonline.com`, Catégorie `372`).

## Architecture

- **`scripts/build_catalog.py`** : Extrait les **50 programmes** et **1 843 ECUEs** depuis les 3 plaquettes officielles (`Licences`, `Masters`, `MBA`), intègre les **46 cours Moodle** de la catégorie `372` dans `public/data/` (sans aucune donnée personnelle) et initialise `data/declarations.json` avec les **35 évaluations pilotes**.
- **`server.py`** : Serveur web et API REST local (`http://127.0.0.1:8765`) avec détection des doublons (`HTTP 409`), import du tableau collègue 3 colonnes (`Modules | Intervenants | Classe`, une colonne e-mail éventuelle est ignorée), export Excel multi-onglets (`.xlsx`) et export du lot prêt pour l’IA (`/api/export/pending`).
- **`public/` et `docs/`** : Interface statique aux couleurs CESAG (`#0B4D2E` / `#C9962A`), prête pour GitHub Pages, avec 3 onglets :
  1. **Déclarer des modules terminés** (`Niveau → Programme → Classe → ECUEs` + saisie intervenant/email).
  2. **Tableau de bord & Suivi** (KPI temps réel, filtres, import/export Excel, gestion des CMID et répondants).
  3. **Automatisation Moodle & Cloud** (prompt prêt pour l’IA, export JSON, réimport `resultats_moodle.json`, liaison Google Apps Script).
- **`public/js/app/`** : le code de l'interface, découpé par rôle et chargé dans cet ordre par `index.html` :
  `core.js` (état partagé, session coordination, utilitaires) → `storage.js` (API serveur local / Apps Script / navigateur) → `declare.js` (onglet 1) → `quick-declare.js` (déclaration par boîtes de dialogue) → `dashboard.js` (onglet 2) → `import.js` (import tableau collègue) → `automation.js` (onglet 3) → `events.js` (branchement des évènements) → `ambiance.js` (météo, mode Cockpit) → `init.js` (aide, connexion, démarrage).
  Ce sont des scripts classiques : leurs déclarations de premier niveau sont partagées, donc **pas deux fois le même nom** d'un fichier à l'autre. SheetJS n'est téléchargé qu'au premier import/export Excel.
- **`tests/test_code_gs.js`** : tests de sécurité de `Code.gs` (`node tests/test_code_gs.js`), lancés automatiquement par GitHub Actions (`.github/workflows/checks.yml`) avec la vérification que `docs/` est synchronisé.
- **`cloud/Code.gs`** : Bridge Google Apps Script prêt à coller sur votre Google Sheet maître.
- **`scripts/program_moodle_evaluations.py`** : Script Python pour préparer et exécuter l’ouverture sur Moodle (`--dry-run` par défaut).
- **`scripts/sync_gh_pages.py`** : Synchronise `public/` vers `docs/` (avec `.nojekyll`) et vérifie qu’aucune adresse e-mail réelle ne figure dans le bundle public.

## Google Sheet Maître (Cloud Collègues)

- **Feuille privée créée :** `CESAG — Suivi Évaluations des Enseignements 26-27` (`1PVRpET7yYune0RlTYf6YBOw2IfFEP-DU5dsDqEAo5Rs`)
- **URL :** `https://docs.google.com/spreadsheets/d/1PVRpET7yYune0RlTYf6YBOw2IfFEP-DU5dsDqEAo5Rs/edit`
- **Onglets :** `Declarations` (35 évaluations pilotes pré-chargées) et `Synthese_KPI` (formules dynamiques `fr_FR`).

### Activer le pont Apps Script (2 minutes)
1. Ouvrir le Google Sheet maître → **Extensions → Apps Script**.
2. Coller le contenu de [`cloud/Code.gs`](cloud/Code.gs) dans `Code.gs` et enregistrer.
3. Cliquer sur **Déployer → Nouveau déploiement → Application Web** (`Exécuter en tant que : Moi`, `Accès : Tout le monde`), copier l’URL `/exec`.
4. Recharger le Google Sheet, puis menu **CESAG Évaluations → Définir le mot de passe coordination** (10 caractères minimum). Ce mot de passe, vérifié côté Apps Script, protège le Tableau de bord, l'onglet Automatisation et toutes les modifications, suppressions et imports. Sans lui, ces actions sont refusées.
5. Après chaque modification de `Code.gs` : **Déployer → Gérer les déploiements → ✏️ → Version : Nouvelle version** (l'URL `/exec` reste identique).
6. (Une fois) menu **CESAG Évaluations → Effacer les e-mails des enseignants déjà enregistrés** : la plateforme ne collecte plus l'e-mail de l'enseignant ; seul l'e-mail du collègue déclarant est gardé pour lui envoyer sa copie.
7. Renseigner `GAS_WEB_APP_URL` dans [`public/js/config.js`](public/js/config.js), puis relancer `python scripts\sync_gh_pages.py`.

## Programmer les évaluations sur Moodle

Le site ne touche jamais Moodle : il prépare la liste des modules « À programmer ». La programmation se fait **depuis votre ordinateur**, au choix :

### Façon 1 — le script (recommandé)
**Le plus simple :** dans le dossier `moodle/`, double-cliquer sur `Lanceur_Windows.bat` (Windows) ou `Lanceur_Mac.command` (Mac ; la première fois : clic droit → Ouvrir). Il installe ce qui manque (Python requis) puis affiche un menu.

Les fichiers numérotés ci-dessous restent utilisables sous Windows. Double-cliquer dans l'ordre :

| Fichier | Quand | Ce qu'il fait |
|---|---|---|
| `0_installer.bat` | une seule fois | installe les outils (Python requis) |
| `1_connexion_moodle.bat` | une fois (puis si la session expire) | ouvre Moodle, vous vous connectez, la connexion est mémorisée dans `moodle_session.json` (fichier personnel, jamais publié) |
| `2_simulation.bat` | avant chaque programmation | affiche les modules, cours et dates prévus **sans rien modifier** |
| `3_programmer_sur_moodle.bat` | pour programmer | pour chaque module : Feedback renommé, carte verte CESAG, dates d'ouverture (00:00) et de clôture (23:55, 14 jours par défaut), visible aux étudiants ; puis propose d'envoyer les résultats au Google Sheet (mot de passe coordination demandé, non enregistré) |

La liste est lue directement dans le Google Sheet. Équivalent en ligne de commande : `python scripts/program_moodle_evaluations.py [--connexion | --execute]`.

### Façon 2 — un assistant IA qui pilote votre navigateur
Onglet **Automatisation** du site → **Copier le prompt IA** → le coller dans l'assistant (ex. Claude dans Chrome) avec Moodle ouvert. Il fait les mêmes manipulations à la main et rend un `resultats_moodle.json` à réimporter dans l'onglet Automatisation. Vérifier son travail sur Moodle.

## Publication sur GitHub Pages

```powershell
# 1. Reconstruire et synchroniser docs/
python scripts\build_catalog.py
python scripts\sync_gh_pages.py

# 2. Se connecter à GitHub et pousser le dépôt (ex. cesag-eval-plateforme)
gh auth login
git init
git add .
git commit -m "CESAG Evaluations 26-27 mini-platform"
gh repo create cesag-eval-plateforme --public --source=. --push
```

Dans GitHub : **Settings → Pages → Deploy from a branch → `main` / `/docs`**.

## Lancement local

```powershell
python server.py
```

Ouvrir ensuite `http://127.0.0.1:8765` dans votre navigateur.
