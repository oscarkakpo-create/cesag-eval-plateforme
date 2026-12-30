# Contexte du projet — pour une IA qui reprend le travail

> Lis ce fichier en entier avant d'agir. Il décrit ce qu'est la plateforme, comment les données circulent, les règles de sécurité à respecter et la façon de programmer les évaluations sur Moodle.

## 1. En une phrase

Mini-plateforme web du **CESAG** (Dakar) pour **planifier et suivre les évaluations des enseignements 2026-2027** sur Moodle (`https://formations.cesagonline.com`, **catégorie 372**). Les collègues y déclarent qu'un module est terminé. La coordination programme ensuite le Feedback d'évaluation correspondant sur Moodle, puis en suit l'avancement.

- **Responsable / coordination :** Oscar Kakpo (seule personne qui a le mot de passe coordination).
- **Langue :** tout est en français (interface, messages, commits, documentation).
- **Site en ligne :** https://oscarkakpo-create.github.io/cesag-eval-plateforme/ (GitHub Pages, servi depuis `docs/` sur `main`).
- **Dépôt :** `oscarkakpo-create/cesag-eval-plateforme`.

## 2. Architecture

```
Navigateur (site statique docs/)  ──►  Google Apps Script (cloud/Code.gs, URL /exec)  ──►  Google Sheet maître
          │                                       │                                         onglets « Declarations », « Synthese_KPI »
          │                                       └─► e-mails (coordination + copie au collègue déclarant)
          │
          └─ (option locale) server.py sur http://127.0.0.1:8765, données dans data/declarations.json

PC de la coordination : scripts/program_moodle_evaluations.py ──► Moodle (Playwright, session mémorisée)
```

| Élément | Rôle |
|---|---|
| `public/` | Source de l'interface. **Ne jamais modifier `docs/` à la main** : lancer `python scripts/sync_gh_pages.py`, qui copie `public/` vers `docs/` et vérifie qu'aucun vrai e-mail n'est publié. |
| `public/js/app/*.js` | Code de l'interface, découpé par rôle. Ce sont des **scripts classiques** chargés dans cet ordre par `index.html` : `core` → `storage` → `declare` → `quick-declare` → `dashboard` → `import` → `automation` → `events` → `ambiance` → `init`. Leurs déclarations de premier niveau sont partagées : **jamais deux fois le même nom** d'un fichier à l'autre. |
| `public/js/config.js` | URL `/exec` de l'Apps Script en production (`GAS_WEB_APP_URL`). |
| `public/data/catalog.js` | Catalogue : 50 programmes, 1 843 ECUE, 46 cours Moodle (généré par `scripts/build_catalog.py`, sans donnée personnelle). |
| `cloud/Code.gs` | API (Apps Script) : `doGet` (lecture), `doPost` (`login`, `submit`, `update`, `delete`, `importRows`, `importResults`). Une modification ici doit être **collée à la main** dans Apps Script, puis redéployée (« Gérer les déploiements → Nouvelle version »). |
| `server.py` | Serveur local facultatif (même API, en Python). |
| `scripts/program_moodle_evaluations.py` | Programmation automatique sur Moodle (voir § 6). |
| `moodle/*.bat` | Lanceurs Windows en double-clic du script Moodle. |
| `tests/test_code_gs.js` | Tests de sécurité de `Code.gs` (`node tests/test_code_gs.js`). |
| `.github/workflows/checks.yml` | CI : syntaxe JS, tests Apps Script, `docs/` synchronisé, aucun mot de passe en clair. |

## 3. Les données

Une ligne par module déclaré (onglet `Declarations`). Colonnes principales :
`id` (`EVAL-2627-0001`…), `statut`, `niveau`, `programme`, `semestre`, `classe`, `code_ecue`, `module`, `intervenant`, `date_fin_module`, `declarant_nom`, `declarant_email`, `cmid`, `moodle_course_id`, `lien_moodle`, `date_ouverture`, `date_cloture`, `nb_repondants`, `observations`, `source`, `created_at`, `updated_at`.

**Statuts** (valeur stockée → libellé affiché) :

| Valeur | Affiché | Sens |
|---|---|---|
| `A_programmer` | À programmer | Déclaré terminé par un collègue ; Feedback pas encore ouvert sur Moodle. |
| `Programmee` | Feedback ouvert | Feedback visible sur Moodle, les étudiants peuvent répondre. |
| `Realisee` | Réalisée / Clôturée | Évaluation terminée. |
| `Annulee` | Annulée | Ignoré par la détection des doublons. |

**Règle de clôture** (`applyClosingRule`, `storage.js`) : une évaluation `Programmee` s'affiche « Clôturé » dès que sa `date_cloture` est passée.

**Tronc commun (semestre 7) :** MGP 1 Jour, MGRH 1 et MMS 1 suivent les **mêmes modules** au S7, chacun dans sa spécialité sur Moodle. Un module déclaré pour l'une de ces cohortes est proposé pour les deux autres (case « Tronc commun S7 », cochée par défaut), en déclaration simple comme en sélection multiple, avec le même enseignant. Configuration : `TRONC_COMMUN_GROUPS` dans `public/js/app/quick-declare.js` (groupe « Jour » ; groupe « Soir » avec MGP 1 Soir, à compléter quand les cohortes du soir de MGRH 1 et MMS 1 existeront). Le semestre 8 n'est pas concerné tant que sa configuration n'est pas fixée.

**Doublons :** une même paire *classe + module* ne peut être déclarée qu'une fois, sauf statut `Annulee` ou envoi forcé (réponse HTTP 409 sinon).

## 4. Règles de sécurité et de confidentialité (à respecter)

1. **Aucun mot de passe dans le code ou dans la page.** Le mot de passe coordination est défini depuis le Google Sheet (menu *CESAG Évaluations → Définir le mot de passe coordination*). Il est stocké haché (SHA-256) dans les propriétés du script, et personne ne peut le relire. S'il est oublié, on en définit un nouveau.
2. **Jeton de session :** l'action `login` renvoie un jeton valable 6 h. Les actions `update`, `delete`, `importRows` et `importResults` **exigent** ce jeton. Les collègues n'ont besoin d'aucun mot de passe pour déclarer (`submit`).
3. **Soumission publique limitée :** un collègue ne peut fixer ni le statut, ni le CMID, ni le lien Moodle (seulement les dates au format `AAAA-MM-JJ`). Les champs sont nettoyés (500 caractères maximum, formules `= + - @` neutralisées). Limites : 80 modules par envoi, 120 envois par minute, 20 échecs de connexion par tranche de 10 minutes.
4. **E-mails :**
   - **L'e-mail de l'enseignant n'est plus collecté** (décision de la coordination). La colonne `email_intervenant` reste vide ; ne pas la réintroduire.
   - L'e-mail du **collègue déclarant** est gardé : il reçoit une copie de sa déclaration.
   - La **lecture publique** ne renvoie **aucun** e-mail ; seule la lecture avec jeton est complète.
5. **Ne jamais publier** de vrai e-mail, de mot de passe, ni le fichier `moodle_session.json` (connexion Moodle personnelle, ignoré par git).
6. **Ne jamais écrire dans le Google Sheet ni sur Moodle sans l'accord explicite d'Oscar.** Commencer toujours par une simulation.

## 5. Parcours complet d'une évaluation

1. **Le collègue déclare.** Onglet *Déclarer* : niveau, programme, classe, puis clic sur le module → « Terminé ? Oui » → nom de l'enseignant → « Oui, envoyer ». La ligne arrive en `A_programmer`. La coordination reçoit un e-mail, le collègue sa copie.
2. **La coordination programme sur Moodle** (§ 6).
3. **Les résultats sont réimportés** (CMID, lien, dates) : la ligne passe en `Programmee` (« Feedback ouvert »).
4. **Après la date de clôture**, la ligne s'affiche « Clôturé ». Le nombre de répondants peut être saisi dans le Tableau de bord.

## 6. Programmer sur Moodle

### Protocole Moodle (identique pour le script et pour une IA)

Pour **chaque** module `A_programmer` :

1. Ouvrir le cours de la classe dans la catégorie 372 : `https://formations.cesagonline.com/course/view.php?id={moodle_course_id}&section=1`. Si `moodle_course_id` est vide, trouver le cours d'après la classe (catalogue : `moodle_courses`).
2. Trouver l'activité **Feedback** qui porte déjà l'intitulé du module. À défaut, prendre le **premier Feedback masqué nommé « MODULE X »** (plus petit numéro) encore libre.
3. Ouvrir ses paramètres : `/course/modedit.php?update={cmid}&return=0`.
   - **Nom** (`#id_name`) : intitulé exact du module.
   - **Description** (`#id_introeditoreditable` / `#id_intro`) : la **carte verte officielle CESAG**. En-tête vert `#0B4D2E` « Évaluation de l'enseignement » ; texte « Chers étudiants, … évaluation du module : **<module>** (Enseignant : **<enseignant>**) » ; encart à bordure or `#C9962A` « Confidentialité des réponses ». Modèle exact : `build_carton_vert_html()` dans le script.
   - **Disponibilité** : « Autoriser les réponses à partir du » (`timeopen`) = date d'ouverture à **00:00** ; « Autoriser les réponses jusqu'au » (`timeclose`) = date de clôture à **23:55**.
   - **Visibilité** (`#id_visible`) : Afficher aux étudiants.
4. « Enregistrer et revenir au cours » (`#id_submitbutton2`).
5. **Ne modifier aucun autre Feedback** : ceux qui ne sont pas demandés restent masqués.

**Dates :**
- Ouverture = `date_ouverture` demandée, jamais dans le passé (sinon aujourd'hui).
- Clôture = `date_cloture` demandée ; sinon ouverture + **14 jours**.

**Résultat à produire :** fichier `resultats_moodle.json`, une liste d'objets :
```json
[{"id": "EVAL-2627-0042", "cmid": "31273", "moodle_course_id": 1667,
  "lien_moodle": "https://formations.cesagonline.com/mod/feedback/view.php?id=31273",
  "statut": "Programmee", "date_ouverture": "2026-12-02", "date_cloture": "2026-12-16"}]
```
Il se réimporte dans l'onglet **Automatisation** du site, ou se transmet par l'action `importResults` (avec jeton).

### Façon 1 — le script (recommandé)
Depuis le dossier du projet, sur le PC de la coordination (Windows : double-clic dans `moodle/`) :

| Étape | Commande | Lanceur |
|---|---|---|
| Installer (une fois) | `pip install -r requirements.txt` puis `python -m playwright install chromium` | `0_installer.bat` |
| Se connecter à Moodle (une fois) | `python scripts/program_moodle_evaluations.py --connexion` | `1_connexion_moodle.bat` |
| Simulation (ne modifie rien) | `python scripts/program_moodle_evaluations.py` | `2_simulation.bat` |
| Programmer | `python scripts/program_moodle_evaluations.py --execute --voir` | `3_programmer_sur_moodle.bat` |

La liste est lue directement dans le Google Sheet. Après `--execute`, le script propose d'envoyer les résultats au Google Sheet ; le mot de passe est demandé et n'est jamais enregistré.

### Façon 2 — une IA qui pilote le navigateur
Onglet *Automatisation* → **Copier le prompt IA**. Le prompt liste les modules avec leurs dates et reprend le protocole ci-dessus. L'IA suit ce protocole à la main dans Moodle (session d'Oscar déjà connectée), puis rend `resultats_moodle.json`. Oscar vérifie ensuite sur Moodle.

### Relancer les étudiants (annonce Moodle avant la clôture)
Script `scripts/relancer_etudiants.py` (menus 4 et 5 des lanceurs `moodle/Lanceur_*`). Règle : chaque évaluation « Feedback ouvert » dont la `date_cloture` tombe dans les **3 prochains jours** reçoit **une seule** relance. Les évaluations d'un même cours sont regroupées en **une annonce** publiée dans le forum « Annonces » du cours (notification et e-mail Moodle à chaque étudiant inscrit, envoi immédiat).
| Étape | Commande |
|---|---|
| Simulation (ne publie rien) | `python scripts/relancer_etudiants.py` |
| Premier essai sur un seul cours | `python scripts/relancer_etudiants.py --execute --voir --cours 1687` |
| Publier les relances du jour | `python scripts/relancer_etudiants.py --execute` |
Le journal local `data/relances_envoyees.json` (ignoré par git) empêche toute double relance. À lancer une fois par jour ouvré.

## 7. Développer sur ce dépôt

- Modifier `public/`, puis `python scripts/sync_gh_pages.py` (sinon la CI échoue).
- Après une modification JS ou CSS, incrémenter le paramètre `?v=AAAAMMJJx` dans `public/index.html` (cache des navigateurs).
- Vérifications : `node --check public/js/app/*.js` et `node tests/test_code_gs.js`.
- Après une modification de `cloud/Code.gs` : prévenir Oscar qu'il doit coller le nouveau code dans Apps Script et faire **Gérer les déploiements → Nouvelle version** (surtout pas « Nouveau déploiement », qui change l'URL `/exec`).
- Le style visuel CESAG : vert `#0B4D2E` / `#0B5D36`, or `#C9962A`.
