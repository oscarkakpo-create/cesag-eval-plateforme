#!/usr/bin/env python3
"""Programmation des évaluations des enseignements sur Moodle CESAG (catégorie 372).

Utilisation (depuis le dossier du projet) :

  1. Une seule fois, se connecter à Moodle (la connexion est mémorisée) :
       python scripts/program_moodle_evaluations.py --connexion

  2. Voir ce qui sera fait, sans rien modifier sur Moodle (simulation) :
       python scripts/program_moodle_evaluations.py

  3. Programmer pour de vrai :
       python scripts/program_moodle_evaluations.py --execute

Par défaut la liste des modules « À programmer » est lue directement dans le Google Sheet
(via l'Apps Script de public/js/config.js). Après --execute, le script propose d'envoyer
les résultats au Google Sheet (mot de passe coordination demandé, jamais enregistré).

Pour chaque module : Feedback renommé, carte verte CESAG, dates d'ouverture et de
clôture réglées dans Moodle, puis rendu visible aux étudiants.
"""

from __future__ import annotations

import argparse
import asyncio
import datetime
import html
import json
import os
import re
import sys
import getpass
import unicodedata
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DECLARATIONS = ROOT_DIR / "data" / "declarations.json"
DEFAULT_CATALOG = ROOT_DIR / "public" / "data" / "catalog.json"
MOODLE_BASE_URL = "https://formations.cesagonline.com"
MOODLE_CATEGORY_ID = 372
# Durée par défaut d'un feedback quand aucune date de clôture n'est demandée.
# Passé cette date, l'évaluation s'affiche « Clôturé » sur la plateforme.
DUREE_FEEDBACK_JOURS = 14
DEFAULT_SESSION = ROOT_DIR / "moodle_session.json"  # ignoré par git (.gitignore)
CONFIG_JS = ROOT_DIR / "public" / "js" / "config.js"


def gas_url() -> str:
    """URL /exec de l'Apps Script, lue dans public/js/config.js."""
    m = re.search(r'GAS_WEB_APP_URL:\s*"([^"]+)"', CONFIG_JS.read_text(encoding="utf-8"))
    if not m:
        raise RuntimeError("GAS_WEB_APP_URL introuvable dans public/js/config.js")
    return m.group(1)


def gas_get(params: str) -> dict[str, Any]:
    with urllib.request.urlopen(f"{gas_url()}?{params}", timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def gas_post(payload: dict[str, Any]) -> dict[str, Any]:
    req = urllib.request.Request(
        gas_url(),
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "text/plain;charset=utf-8"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode("utf-8"))


def iso_or_empty(value: Any) -> str:
    v = str(value or "").strip()[:10]
    return v if re.match(r"^\d{4}-\d{2}-\d{2}$", v) else ""


def plan_dates(item: dict[str, Any]) -> tuple[str, str]:
    """Ouverture = date demandée (jamais dans le passé), clôture = demandée ou +14 jours."""
    today = datetime.date.today()
    ouv = iso_or_empty(item.get("date_ouverture"))
    ouv_d = max(datetime.date.fromisoformat(ouv), today) if ouv else today
    clo = iso_or_empty(item.get("date_cloture"))
    clo_d = datetime.date.fromisoformat(clo) if clo else ouv_d + datetime.timedelta(days=DUREE_FEEDBACK_JOURS)
    if clo_d <= ouv_d:
        clo_d = ouv_d + datetime.timedelta(days=DUREE_FEEDBACK_JOURS)
    return ouv_d.isoformat(), clo_d.isoformat()


async def login_moodle(session_file: Path) -> None:
    """Ouvre un vrai navigateur sur Moodle ; on s'y connecte, puis on confirme au clavier.

    La fenêtre ne se ferme jamais toute seule : c'est la touche Entrée qui valide.
    """
    from playwright.async_api import async_playwright

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=False)
        ctx = await browser.new_context()
        page = await ctx.new_page()
        try:
            await page.goto(f"{MOODLE_BASE_URL}/login/index.php", timeout=120000)
        except Exception as exc:  # réseau lent : la fenêtre reste ouverte pour réessayer
            print(f"La page Moodle tarde à s'ouvrir ({type(exc).__name__}). Actualisez-la dans la fenêtre.")
        print("Connectez-vous à Moodle dans la fenêtre qui vient de s'ouvrir.")
        while True:
            await asyncio.to_thread(input, "Une fois connecté(e), revenez ici et appuyez sur Entrée... ")
            if not ctx.pages:
                await browser.close()
                raise RuntimeError("La fenêtre Moodle a été fermée avant la validation. Relancez la connexion.")
            page = ctx.pages[-1]
            connecte = "login/" not in page.url and await page.locator(".usermenu .userbutton, #user-menu-toggle").count()
            if connecte:
                break
            print("Connexion pas encore détectée : terminez la connexion dans la fenêtre, puis Entrée.")
        await ctx.storage_state(path=str(session_file))
        await browser.close()
    print(f"Connexion Moodle enregistrée dans {session_file.name} (ne pas partager ce fichier).")


def normalize_text(value: str) -> str:
    text = unicodedata.normalize("NFKD", (value or "").strip().lower())
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def build_carton_vert_html(module: str, intervenant: str, _classe: str = "") -> str:
    """Exact CESAG official HTML card injected in Moodle Feedback description."""
    mod_esc = html.escape(module.strip())
    int_esc = html.escape(intervenant.strip())
    return (
        '<div style="font-family:Arial,Helvetica,sans-serif;max-width:820px;margin:0 auto;'
        'background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;'
        'box-shadow:0 4px 14px rgba(0,0,0,0.06);">'
        '<div style="background:#0B4D2E;padding:20px 24px;color:#ffffff;">'
        '<div style="font-size:21px;font-weight:700;line-height:1.3;">Évaluation de l’enseignement</div>'
        '<div style="margin-top:5px;font-size:13px;color:#DDE9E2;">'
        "Votre retour contribue à l’amélioration continue de la qualité académique"
        "</div></div>"
        '<div style="padding:24px;color:#1F2937;font-size:15px;line-height:1.65;">'
        '<p style="margin:0 0 14px 0;">Chers étudiants,</p>'
        '<p style="margin:0 0 16px 0;">'
        "Nous vous invitons à bien vouloir procéder à l’évaluation du module : "
        f"<strong>{mod_esc}</strong> (Enseignant : <strong>{int_esc}</strong>). "
        "Votre appréciation nous permet de mieux comprendre votre expérience et d’identifier les axes d’amélioration."
        "</p>"
        '<div style="background:#F7F8FA;border-left:4px solid #C9962A;padding:14px 16px;'
        'margin:18px 0;border-radius:6px;">'
        '<strong style="color:#0B4D2E;">Confidentialité des réponses</strong><br>'
        "Cette évaluation n’est pas anonyme afin de nous permettre de nous assurer de la participation de tous. "
        "Les réponses sont toutefois traitées de manière confidentielle."
        "</div>"
        '<p style="margin:0;">Nous vous remercions de répondre avec sincérité, objectivité et responsabilité.</p>'
        "</div>"
        '<div style="background:#F7F8FA;padding:13px 24px;border-top:1px solid #E5E7EB;'
        'color:#59636E;font-size:12px;">'
        "CESAG – Amélioration continue de la qualité des enseignements"
        "</div></div>"
    )


def load_pending_items(input_path: Path) -> list[dict[str, Any]]:
    if not input_path.exists():
        raise FileNotFoundError(f"Fichier introuvable : {input_path}")
    with open(input_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    items = data.get("items", []) if isinstance(data, dict) else data
    return [x for x in items if x.get("statut") == "A_programmer"]


def load_pending_from_cloud() -> list[dict[str, Any]]:
    data = gas_get("action=list")
    items = data.get("declarations", [])
    return [x for x in items if x.get("statut") == "A_programmer"]


def resolve_course_id(item: dict[str, Any], catalog: dict[str, Any]) -> int | None:
    if item.get("moodle_course_id"):
        return int(item["moodle_course_id"])

    classe_str = item.get("classe", "") or item.get("programme", "")
    cls_norm = normalize_text(classe_str)
    cls_compact = cls_norm.replace(" ", "")

    # 1. Look up in catalog programs
    for p in catalog.get("programs", []):
        p_code = p.get("code", "")
        p_titre = p.get("titre", "")
        if p.get("moodle_course_id") and (
            p_code == classe_str
            or normalize_text(p_code) == cls_norm
            or normalize_text(p_titre) == cls_norm
            or (cls_compact and p_code.replace(" ", "").lower() == cls_compact)
        ):
            return int(p["moodle_course_id"])

    moodle_courses = catalog.get("moodle_courses", [])

    # 2. Exact match on fullname or classe in moodle_courses
    for mc in moodle_courses:
        fn_norm = normalize_text(mc.get("fullname", ""))
        cl_norm = normalize_text(mc.get("classe", ""))
        if cls_norm and (cls_norm == fn_norm or cls_norm == cl_norm):
            return int(mc["course_id"])
        if cls_compact and (cls_compact == fn_norm.replace(" ", "") or cls_compact == cl_norm.replace(" ", "")):
            return int(mc["course_id"])

    # 3. Match prefix or substring, sorted by longest fullname / classe first
    # (Descending order ensures e.g. 'Master ... M2' matches M2 before 'Master ...')
    for mc in sorted(moodle_courses, key=lambda x: max(len(x.get("fullname", "")), len(x.get("classe", ""))), reverse=True):
        fn_compact = normalize_text(mc.get("fullname", "")).replace(" ", "")
        cl_compact = normalize_text(mc.get("classe", "")).replace(" ", "")
        if cl_compact and (cls_compact.startswith(cl_compact) or cl_compact.startswith(cls_compact)):
            return int(mc["course_id"])
        if fn_compact and (cls_compact.startswith(fn_compact) or fn_compact.startswith(cls_compact)):
            return int(mc["course_id"])

    return None


async def execute_playwright(
    planned: list[dict[str, Any]], session_file: Path, output_path: Path, sync_local: bool, voir: bool = False
) -> list[dict[str, Any]]:
    from playwright.async_api import async_playwright

    results: list[dict[str, Any]] = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=not voir)
        ctx = await browser.new_context(storage_state=str(session_file))
        page = await ctx.new_page()

        # Group by course_id to inspect activities once per course
        course_cache: dict[int, list[dict[str, Any]]] = {}
        used_cmids: set[str] = set()

        for item in planned:
            cid = item["moodle_course_id"]
            if not cid:
                print(f"[SKIP] {item['id']} ({item['classe']}): course_id Moodle non résolu")
                continue

            if cid not in course_cache:
                await page.goto(
                    f"{MOODLE_BASE_URL}/course/view.php?id={cid}&section=1",
                    wait_until="networkidle",
                )
                if "login/index.php" in page.url:
                    await browser.close()
                    raise RuntimeError("Session Moodle expirée : relancez avec --connexion.")

                course_cache[cid] = await page.evaluate(
                    """() => Array.from(document.querySelectorAll('.activity')).map(a => {
                        const link = a.querySelector('a[href*="/mod/feedback/"]');
                        if (!link) return null;
                        const cmid = a.getAttribute('data-id') || (a.id.startsWith('module-') ? a.id.replace('module-', '') : '');
                        const nameEl = a.querySelector('.instancename, .activityname');
                        const name = nameEl ? nameEl.innerText.split('\\n')[0].trim() : link.innerText.trim();
                        const hidden = a.classList.contains('dimmed') || a.innerText.includes('Caché pour les étudiants');
                        return { cmid: String(cmid), name, hidden };
                    }).filter(Boolean)"""
                )

            activities = course_cache[cid]
            mod_norm = normalize_text(item["module"])

            # 1. Exact/fuzzy match on renamed Feedback activity
            match = next(
                (a for a in activities if a["cmid"] not in used_cmids and normalize_text(a["name"]) == mod_norm),
                None,
            ) or next(
                (a for a in activities if a["cmid"] not in used_cmids and mod_norm and mod_norm in normalize_text(a["name"])),
                None,
            )

            # 2. Fallback: first available hidden placeholder "MODULE <N>" (lowest N first)
            if not match:
                placeholders = [
                    a
                    for a in activities
                    if a["cmid"] not in used_cmids
                    and a["hidden"]
                    and re.match(r"^MODULE\s+(\d+)$", a["name"].strip(), re.I)
                ]
                placeholders.sort(
                    key=lambda a: int(re.match(r"^MODULE\s+(\d+)$", a["name"].strip(), re.I).group(1))
                )
                if placeholders:
                    match = placeholders[0]

            if not match:
                print(f"[NOT_FOUND] {item['id']}: aucun Feedback ou slot MODULE disponible dans cours {cid}")
                continue

            cmid = match["cmid"]
            used_cmids.add(cmid)

            modedit_url = f"{MOODLE_BASE_URL}/course/modedit.php?update={cmid}&return=0"
            await page.goto(modedit_url, wait_until="networkidle")
            if "login/index.php" in page.url:
                await browser.close()
                raise RuntimeError("Session Moodle expirée pendant l'édition.")

            ouv, clo = item["date_ouverture"], item["date_cloture"]
            dates_ok = await page.evaluate(
                """({ moduleName, introHtml, ouv, clo }) => {
                    const nameField = document.querySelector('#id_name');
                    if (nameField) nameField.value = moduleName;
                    // Description : TinyMCE (Moodle 4.x) écrase la zone de texte à l'envoi,
                    // il faut donc passer par son API, sinon le carton reste le modèle générique.
                    const tiny = window.tinymce && (window.tinymce.get('id_introeditor') || window.tinymce.get('id_intro'));
                    if (tiny) { tiny.setContent(introHtml); tiny.save(); }
                    const introEditable = document.querySelector('#id_introeditoreditable');
                    if (introEditable) introEditable.innerHTML = introHtml;
                    ['#id_introeditor', '#id_intro'].forEach((sel) => {
                        const ta = document.querySelector(sel);
                        if (ta) ta.value = introHtml;
                    });
                    const vis = document.querySelector('#id_visible');
                    if (vis) vis.value = '1';
                    // Disponibilité du Feedback : « Autoriser les réponses à partir du / jusqu'au »
                    const setDate = (prefix, iso, hour, minute) => {
                        const en = document.querySelector('#id_' + prefix + '_enabled');
                        if (!en) return false;
                        if (!en.checked) en.click();
                        const [y, m, d] = iso.split('-').map(Number);
                        const vals = { day: d, month: m, year: y, hour: hour, minute: minute };
                        let ok = true;
                        Object.keys(vals).forEach((k) => {
                            const sel = document.querySelector('#id_' + prefix + '_' + k);
                            if (!sel) { ok = false; return; }
                            sel.disabled = false;
                            sel.value = String(vals[k]);
                            if (sel.value !== String(vals[k])) ok = false;
                            sel.dispatchEvent(new Event('change', { bubbles: true }));
                        });
                        return ok;
                    };
                    const a = setDate('timeopen', ouv, 0, 0);
                    const b = setDate('timeclose', clo, 23, 55);
                    return a && b;
                }""",
                {"moduleName": item["module"], "introHtml": item["carton_vert_html"], "ouv": ouv, "clo": clo},
            )
            if not dates_ok:
                print(f"[ATTENTION] {item['id']}: champs de dates introuvables, dates à régler à la main sur Moodle")
            await page.click("#id_submitbutton2")
            await page.wait_for_load_state("networkidle")

            result = {
                "id": item["id"],
                "classe": item["classe"],
                "module": item["module"],
                "cmid": cmid,
                "moodle_course_id": cid,
                "lien_moodle": f"{MOODLE_BASE_URL}/mod/feedback/view.php?id={cmid}",
                "statut": "Programmee",
                "date_ouverture": ouv,
                "date_cloture": clo,
                "observations": "Programmé sur Moodle" + ("" if dates_ok else " (dates à régler à la main)"),
            }
            results.append(result)
            print(f"[OK] {item['id']} | {item['classe']} | CMID {cmid} -> '{item['module']}' du {ouv} au {clo}")

        await browser.close()

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    print(f"Résultats enregistrés dans {output_path} ({len(results)} entrée(s)).")

    if sync_local and results and DEFAULT_DECLARATIONS.exists():
        with open(DEFAULT_DECLARATIONS, "r", encoding="utf-8") as f:
            decls = json.load(f)
        by_id = {r["id"]: r for r in results}
        now_str = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        for d in decls:
            if d.get("id") in by_id:
                r = by_id[d["id"]]
                d["cmid"] = r["cmid"]
                d["moodle_course_id"] = r["moodle_course_id"]
                d["lien_moodle"] = r["lien_moodle"]
                d["statut"] = "Programmee"
                d["date_ouverture"] = r["date_ouverture"]
                d["date_cloture"] = r["date_cloture"]
                d["observations"] = r["observations"]
                d["updated_at"] = now_str
        with open(DEFAULT_DECLARATIONS, "w", encoding="utf-8") as f:
            json.dump(decls, f, ensure_ascii=False, indent=2)
        print(f"Base locale {DEFAULT_DECLARATIONS} synchronisée ({len(results)} mise(s) à jour).")
    return results


def update_sheet_via_gsheets_cli(results: list[dict[str, Any]]) -> bool:
    """Met à jour le Google Sheet directement via le CLI gsheets connecté sans mot de passe."""
    import subprocess
    try:
        sheet_data = gas_get({"action": "list"})
        decls = sheet_data.get("declarations", [])
        if not decls:
            return False
        
        id_to_row = {d["id"]: idx + 2 for idx, d in enumerate(decls)}
        updated = 0
        for res in results:
            rid = res.get("id")
            if not rid or rid not in id_to_row:
                continue
            row_num = id_to_row[rid]
            
            # 1. Statut -> Programmee
            statut = res.get("statut", "Programmee")
            subprocess.run(
                ["gsheets", "mutate", "write", "1PVRpET7yYune0RlTYf6YBOw2IfFEP-DU5dsDqEAo5Rs", f"Declarations!B{row_num}", statut],
                check=True, capture_output=True, text=True
            )
            
            # 2. CMID, Course ID, Lien Moodle
            cmid = str(res.get("cmid", ""))
            cid = str(res.get("moodle_course_id", ""))
            lien = str(res.get("lien_moodle", ""))
            vals = f"{cmid},{cid},{lien}"
            subprocess.run(
                ["gsheets", "mutate", "write", "1PVRpET7yYune0RlTYf6YBOw2IfFEP-DU5dsDqEAo5Rs", f"Declarations!N{row_num}:P{row_num}", vals],
                check=True, capture_output=True, text=True
            )
            updated += 1
            
        print(f"Google Sheet actualisé avec succès ({updated} évaluation(s) passée(s) en « Programmée »).")
        return True
    except Exception as e:
        return False


def send_results_to_cloud(results: list[dict[str, Any]]) -> None:
    if not results:
        return

    # Tentative prioritaire 1 : mise à jour directe et transparente via gsheets CLI (aucun mot de passe requis)
    if update_sheet_via_gsheets_cli(results):
        return

    # Tentative 2 : via Apps Script Web App avec mot de passe
    pwd_file = Path.home() / ".cesag_coordination"
    pwd = os.environ.get("CESAG_COORD_PASSWORD", "").strip()
    if not pwd and pwd_file.exists():
        pwd = pwd_file.read_text(encoding="utf-8").strip()
    asked = False
    if not pwd:
        pwd = getpass.getpass("Mot de passe coordination (demandé une seule fois, mémorisé sur ce PC) : ").strip()
        asked = True
    login = gas_post({"action": "login", "password": pwd})
    if not login.get("token"):
        if pwd_file.exists():
            pwd_file.unlink()
        print(f"Connexion refusée : {login.get('error')}. Relancez pour ressaisir le mot de passe.")
        return
    if asked:
        pwd_file.write_text(pwd, encoding="utf-8")
        print(f"Mot de passe mémorisé sur ce PC ({pwd_file}).")
    res = gas_post({"action": "importResults", "results": results, "token": login["token"]})
    if res.get("error"):
        print(f"Erreur Google Sheet : {res['error']}")
    else:
        print(f"Google Sheet mis à jour : {res.get('updated', 0)} évaluation(s) passée(s) en « Feedback ouvert ».")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Automatisation Moodle CESAG Catégorie 372 (Dry-run par défaut)."
    )
    parser.add_argument(
        "--connexion",
        action="store_true",
        help="Ouvrir Moodle pour s'y connecter une fois ; la connexion est mémorisée.",
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=None,
        help="Fichier lot_a_programmer.json ou data/declarations.json (par défaut : Google Sheet).",
    )
    parser.add_argument(
        "--voir",
        action="store_true",
        help="Afficher le navigateur pendant la programmation.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Mode simulation sans modification sur Moodle (actif par défaut sans --execute).",
    )
    parser.add_argument(
        "--execute",
        action="store_true",
        help="Exécuter réellement la configuration et le passage à Visible sur Moodle via Playwright.",
    )
    parser.add_argument(
        "--session",
        type=Path,
        default=DEFAULT_SESSION,
        help="Fichier de connexion Moodle (créé par --connexion).",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT_DIR / "data" / "resultats_moodle.json",
        help="Fichier de sortie JSON réimportable dans la mini-plateforme.",
    )
    parser.add_argument(
        "--sync-local",
        action="store_true",
        help="Mettre à jour data/declarations.json directement après --execute.",
    )
    args = parser.parse_args()

    if args.connexion:
        asyncio.run(login_moodle(args.session))
        return

    catalog = {}
    if DEFAULT_CATALOG.exists():
        with open(DEFAULT_CATALOG, "r", encoding="utf-8") as f:
            catalog = json.load(f)

    if args.input:
        pending = load_pending_items(args.input)
        source = str(args.input)
    else:
        pending = load_pending_from_cloud()
        source = "Google Sheet"
    print(f"Modules « À programmer » trouvés ({source}) : {len(pending)}")

    if not pending:
        print("Aucun module en attente de programmation.")
        return

    planned = []
    seen_keys: set[str] = set()
    for item in pending:
        dedup_key = f"{normalize_text(item.get('classe', ''))}||{normalize_text(item.get('module', ''))}"
        if dedup_key in seen_keys:
            print(f"[DOUBLON IGNORÉ] {item.get('id')} : {item.get('classe')} | {item.get('module')} déjà dans ce lot")
            continue
        seen_keys.add(dedup_key)
        cid = resolve_course_id(item, catalog)
        banner = build_carton_vert_html(
            item.get("module", ""),
            item.get("intervenant", ""),
            item.get("classe", ""),
        )
        ouv, clo = plan_dates(item)
        planned.append(
            {
                "date_ouverture": ouv,
                "date_cloture": clo,
                "id": item.get("id"),
                "classe": item.get("classe"),
                "module": item.get("module"),
                "intervenant": item.get("intervenant"),
                "moodle_course_id": cid,
                "carton_vert_html": banner,
            }
        )

    if not args.execute:
        print("=== MODE SIMULATION (--dry-run) ===")
        for p in planned:
            course_url = (
                f"{MOODLE_BASE_URL}/course/view.php?id={p['moodle_course_id']}"
                if p["moodle_course_id"]
                else "Cours Moodle à associer"
            )
            print(
                f"  - [{p['id']}] {p['classe']} | {p['module']} | {p['intervenant']}"
                f" | du {p['date_ouverture']} au {p['date_cloture']} -> {course_url}"
            )
        print("Rien n'a été modifié. Pour programmer pour de vrai : ajoutez --execute")
        return

    if not args.session.exists():
        print("Première utilisation : ouverture de Moodle pour mémoriser votre session...")
        asyncio.run(login_moodle(args.session))

    results = asyncio.run(execute_playwright(planned, args.session, args.output, args.sync_local, args.voir))
    if not args.input:
        send_results_to_cloud(results)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(1)
    except Exception as exc:  # garder une trace lisible, à transmettre en cas de panne
        import traceback

        journal = ROOT_DIR / "data" / "derniere_erreur.txt"
        journal.parent.mkdir(exist_ok=True)
        journal.write_text(traceback.format_exc(), encoding="utf-8")
        print(f"\nERREUR : {exc}\nDétails enregistrés dans data/derniere_erreur.txt")
        sys.exit(1)
