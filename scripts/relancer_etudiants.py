#!/usr/bin/env python3
"""Relance des étudiants : annonce Moodle 3 jours avant la clôture d'une évaluation.

Utilisation (depuis le dossier du projet) :

  1. Voir quelles relances partiraient, sans rien publier (simulation) :
       python scripts/relancer_etudiants.py

  2. Premier essai réel sur un seul cours Moodle (recommandé la première fois) :
       python scripts/relancer_etudiants.py --execute --voir --cours 1687

  3. Publier toutes les relances du jour :
       python scripts/relancer_etudiants.py --execute

Règle : une évaluation « Feedback ouvert » (statut Programmee) dont la date de
clôture tombe dans les 3 prochains jours reçoit une relance, une seule fois.
Les évaluations d'un même cours sont regroupées dans une seule annonce, publiée
dans le forum « Annonces » du cours : chaque étudiant inscrit la reçoit par
notification et par e-mail Moodle.

Le journal data/relances_envoyees.json (local, ignoré par git) mémorise les
relances déjà publiées pour ne jamais relancer deux fois la même évaluation.
La connexion Moodle est celle du script de programmation (moodle_session.json).
"""

from __future__ import annotations

import argparse
import asyncio
import datetime
import html
import json
import sys
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # accents lisibles dans la console Windows

sys.path.insert(0, str(Path(__file__).resolve().parent))
from program_moodle_evaluations import (  # noqa: E402
    DEFAULT_CATALOG,
    DEFAULT_SESSION,
    MOODLE_BASE_URL,
    ROOT_DIR,
    gas_get,
    iso_or_empty,
    login_moodle,
    resolve_course_id,
)

JOURS_AVANT_CLOTURE = 3
JOURNAL = ROOT_DIR / "data" / "relances_envoyees.json"
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
        "août", "septembre", "octobre", "novembre", "décembre"]


def date_fr(iso: str) -> str:
    d = datetime.date.fromisoformat(iso)
    jour = "1er" if d.day == 1 else str(d.day)
    return f"{jour} {MOIS[d.month - 1]} {d.year}"


def load_journal() -> dict[str, Any]:
    if JOURNAL.exists():
        return json.loads(JOURNAL.read_text(encoding="utf-8"))
    return {}


def save_journal(journal: dict[str, Any]) -> None:
    JOURNAL.parent.mkdir(parents=True, exist_ok=True)
    JOURNAL.write_text(json.dumps(journal, ensure_ascii=False, indent=2), encoding="utf-8")


def relances_a_faire(declarations: list[dict[str, Any]], catalog: dict[str, Any],
                     journal: dict[str, Any], jours: int, cours: int | None) -> dict[int, list[dict[str, Any]]]:
    """Évaluations ouvertes qui ferment dans `jours` jours ou moins, groupées par cours."""
    today = datetime.date.today()
    par_cours: dict[int, list[dict[str, Any]]] = {}
    for d in declarations:
        if d.get("statut") != "Programmee" or d.get("id") in journal:
            continue
        clo = iso_or_empty(d.get("date_cloture"))
        if not clo:
            continue
        reste = (datetime.date.fromisoformat(clo) - today).days
        if reste < 0 or reste > jours:
            continue
        cid = resolve_course_id(d, catalog)
        if not cid or (cours and cid != cours):
            continue
        par_cours.setdefault(cid, []).append({**d, "_cloture": clo, "_reste": reste})
    for items in par_cours.values():
        items.sort(key=lambda x: (x["_cloture"], x.get("module", "")))
    return par_cours


def message_annonce(items: list[dict[str, Any]]) -> tuple[str, str]:
    """Objet et texte HTML de l'annonce (une annonce par cours)."""
    # Un même module déclaré deux fois pour ce cours n'apparaît qu'une fois
    uniques: dict[str, dict[str, Any]] = {}
    for x in items:
        cle = " ".join(str(x.get("module", "")).lower().split())
        if cle not in uniques or x["_cloture"] < uniques[cle]["_cloture"]:
            uniques[cle] = x
    items = sorted(uniques.values(), key=lambda x: (x["_cloture"], x.get("module", "")))
    premiere = min(x["_cloture"] for x in items)
    if len(items) == 1:
        sujet = f"Rappel : évaluation de « {items[0].get('module', '')} » à remplir avant le {date_fr(premiere)}"
    else:
        sujet = f"Rappel : {len(items)} évaluations des enseignements à remplir avant le {date_fr(premiere)}"
    lignes = []
    for x in items:
        module = html.escape(str(x.get("module", "")))
        prof = html.escape(str(x.get("intervenant", "") or ""))
        lien = str(x.get("lien_moodle") or "")
        titre = f'<a href="{html.escape(lien)}">{module}</a>' if lien else module
        prof_txt = f" (Enseignant : {prof})" if prof and prof != "Enseignant à préciser" else ""
        lignes.append(f"<li><strong>{titre}</strong>{prof_txt} : jusqu'au <strong>{date_fr(x['_cloture'])}</strong></li>")
    corps = (
        "<p>Chers étudiants,</p>"
        "<p>Il ne reste que quelques jours pour donner votre avis sur les enseignements suivants :</p>"
        f"<ul>{''.join(lignes)}</ul>"
        "<p>Cela prend environ <strong>3 minutes</strong>. Vos réponses sont <strong>anonymes</strong> "
        "et nous aident à améliorer la qualité des enseignements.</p>"
        "<p>Merci pour votre participation.</p>"
        "<p>Le Chargé de la Planification et du Suivi Évaluation<br>CESAG</p>"
    )
    return sujet, corps


async def publier(par_cours: dict[int, list[dict[str, Any]]], session_file: Path, voir: bool,
                  journal: dict[str, Any]) -> int:
    from playwright.async_api import async_playwright

    publiees = 0
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=not voir)
        ctx = await browser.new_context(storage_state=str(session_file))
        page = await ctx.new_page()
        for cid, items in par_cours.items():
            await page.goto(f"{MOODLE_BASE_URL}/course/view.php?id={cid}", wait_until="networkidle")
            if "login/index.php" in page.url:
                await browser.close()
                raise RuntimeError("Session Moodle expirée : reconnectez-vous (option --connexion).")
            # Forum « Annonces » du cours (forum de type news)
            forum_url = await page.evaluate(
                """() => {
                    const links = Array.from(document.querySelectorAll('a[href*="/mod/forum/view.php"]'));
                    const news = links.find(a => /annonce|news|nouvelles/i.test(a.innerText)) || links[0];
                    return news ? news.href : '';
                }"""
            )
            if not forum_url:
                print(f"[SKIP] cours {cid} : forum « Annonces » introuvable")
                continue
            await page.goto(forum_url, wait_until="networkidle")
            post_url = await page.evaluate(
                """() => { const a = document.querySelector('a[href*="/mod/forum/post.php?forum="]');
                           return a ? a.href : ''; }"""
            )
            if not post_url:
                print(f"[SKIP] cours {cid} : impossible d'ajouter une annonce (droits ?)")
                continue
            await page.goto(post_url, wait_until="networkidle")
            sujet, corps = message_annonce(items)
            ok = await page.evaluate(
                """({ sujet, corps }) => {
                    const s = document.querySelector('#id_subject');
                    if (!s) return false;
                    s.value = sujet;
                    const tiny = window.tinymce && window.tinymce.get('id_message');
                    if (tiny) { tiny.setContent(corps); tiny.save(); }
                    const editable = document.querySelector('#id_messageeditable');
                    if (editable) editable.innerHTML = corps;
                    const ta = document.querySelector('#id_message');
                    if (ta) ta.value = corps;
                    const now = document.querySelector('#id_mailnow');
                    if (now && !now.checked) now.click();  // envoi immédiat de la notification
                    return true;
                }""",
                {"sujet": sujet, "corps": corps},
            )
            if not ok:
                print(f"[SKIP] cours {cid} : formulaire d'annonce non reconnu")
                continue
            await page.click("#id_submitbutton")
            await page.wait_for_load_state("networkidle")
            stamp = datetime.datetime.now().isoformat(timespec="seconds")
            for x in items:
                journal[x["id"]] = {"cours": cid, "module": x.get("module"), "cloture": x["_cloture"], "relance": stamp}
            save_journal(journal)
            publiees += 1
            print(f"[OK] cours {cid} : annonce publiée ({len(items)} évaluation(s))")
        await browser.close()
    return publiees


def main() -> None:
    parser = argparse.ArgumentParser(description="Relance des étudiants par annonce Moodle avant la clôture.")
    parser.add_argument("--execute", action="store_true", help="Publier réellement les annonces (sinon simulation).")
    parser.add_argument("--voir", action="store_true", help="Afficher le navigateur pendant la publication.")
    parser.add_argument("--cours", type=int, default=None, help="Limiter à un seul cours Moodle (numéro), pour un essai.")
    parser.add_argument("--jours", type=int, default=JOURS_AVANT_CLOTURE, help="Relancer quand la clôture est dans N jours ou moins (défaut 3).")
    parser.add_argument("--connexion", action="store_true", help="Se connecter (ou se reconnecter) à Moodle.")
    parser.add_argument("--session", type=Path, default=DEFAULT_SESSION)
    args = parser.parse_args()

    if args.connexion:
        asyncio.run(login_moodle(args.session))
        return

    catalog = json.loads(Path(DEFAULT_CATALOG).read_text(encoding="utf-8"))
    declarations = gas_get("action=list").get("declarations", [])
    journal = load_journal()
    par_cours = relances_a_faire(declarations, catalog, journal, args.jours, args.cours)

    total = sum(len(v) for v in par_cours.values())
    print(f"Relances à faire : {total} évaluation(s) dans {len(par_cours)} cours "
          f"(clôture dans {args.jours} jour(s) ou moins).")
    for cid, items in par_cours.items():
        sujet, _ = message_annonce(items)
        print(f"\n  Cours {cid} — {items[0].get('classe', '')}")
        print(f"    Objet : {sujet}")
        vus = set()
        for x in items:
            cle = " ".join(str(x.get("module", "")).lower().split())
            if cle in vus:
                continue
            vus.add(cle)
            print(f"    - {x.get('module')} (clôture {x['_cloture']}, dans {x['_reste']} jour(s))")

    if not total:
        return
    if not args.execute:
        print("\nSIMULATION : aucune annonce publiée. Ajoutez --execute pour publier.")
        return
    if not args.session.exists():
        print("Pas de connexion Moodle enregistrée : lancez d'abord avec --connexion.")
        return
    n = asyncio.run(publier(par_cours, args.session, args.voir, journal))
    print(f"\n{n} annonce(s) publiée(s). Journal : {JOURNAL}")


if __name__ == "__main__":
    main()
