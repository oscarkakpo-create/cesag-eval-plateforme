import asyncio
import re
from pathlib import Path
from playwright.async_api import async_playwright

MOODLE_BASE_URL = "https://formations.cesagonline.com"
SESSION_FILE = Path(r"C:\Users\Digi Face\.gemini\antigravity\scratch\cesag-eval-plateforme\moodle_session.json")
COURSE_ID = 1680

MODULES_LGEO = [
    # TRONC COMMUN – PREMIER SEMESTRE (13)
    "Économie régionale",
    "Relations économiques internationales",
    "Éthique des affaires",
    "Management et Organisation des Entreprises",
    "Fiscalité",
    "Droit des affaires",
    "Droit social",
    "Méthodes quantitatives de gestion",
    "Informatique",
    "Systèmes d'information",
    "Comptabilité générale",
    "Comptabilité analytique",
    "Finance d'Entreprise",

    # TRONC COMMUN – SECOND SEMESTRE (8)
    "Marketing 1",
    "Gestion de la production et de la qualité",
    "Gestion des Ressources Humaines",
    "Stratégie d'entreprise",
    "Anglais des affaires",
    "Techniques d'expression écrite et orale",
    "Connaissance de soi et des autres",
    "Méthodologie de rédaction de rapport de stage",

    # SPÉCIALISATION MDC – MARKETING ET DÉVELOPPEMENT COMMERCIAL (6)
    "Études de marché : mesure et évaluation de la satisfaction client",
    "Gestion des variables du Mix",
    "Distribution et Merchandising",
    "Techniques de vente et de négociation commerciale",
    "Marketing des services / e-marketing",
    "Gestion de la Relation client",

    # SPÉCIALISATION GRH – GESTION DES RESSOURCES HUMAINES (7)
    "Gestion des relations sociales",
    "Gestion de la Communication organisationnelle",
    "Gestion informatisée de la paie",
    "Conditions de travail et qualité de la vie au travail",
    "Administration du personnel",
    "Gestion de la formation",
    "Gestion des emplois",

    # SPÉCIALISATION EGP – ENTREPRENEURIAT ET GESTION DES PROJETS (7)
    "Conception d'un projet de création d'entreprise",
    "Management de projet",
    "Suivi – évaluation – contrôle de projet",
    "Techniques de financement et de négociation",
    "Conception et gestion des projets dans les ONG",
    "Informatique appliquée à la gestion des projets",
    "Management d'une équipe de projet",
]

async def populate_course_1680():
    print(f"=== POPULATION DES MODULES LGEO (COURS {COURSE_ID}) ===")
    print(f"Total modules de la plaquette à inscrire : {len(MODULES_LGEO)}")
    
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        ctx = await browser.new_context(storage_state=str(SESSION_FILE))
        page = await ctx.new_page()
        
        # 1. Aller sur le cours et activer le mode édition
        await page.goto(f"{MOODLE_BASE_URL}/course/view.php?id={COURSE_ID}&section=1", wait_until="networkidle")
        edit_toggle = page.locator("input[name='setmode'], .editmode-switch, [data-action='toggle-edit-mode']")
        if await edit_toggle.count() > 0 and not await edit_toggle.first.is_checked():
            await edit_toggle.first.click()
            await page.wait_for_timeout(2000)
            print("Mode édition activé.")
            
        # 2. Récupérer sesskey
        sesskey = await page.evaluate("() => M.cfg.sesskey")
        print(f"Sesskey : {sesskey}")
        
        # 3. Compter les feedbacks actuels
        feedbacks = await page.locator(".activity.feedback, li.modtype_feedback").all()
        current_count = len(feedbacks)
        print(f"Feedbacks actuels sur la page : {current_count}")
        
        # 4. Dupliquer si nécessaire pour atteindre 41
        target_count = len(MODULES_LGEO)
        if current_count < target_count:
            diff = target_count - current_count
            print(f"Duplication de {diff} feedback(s) pour atteindre {target_count}...")
            # Trouver un cmid source pour dupliquer
            first_cmid = await feedbacks[0].get_attribute("data-id")
            if not first_cmid:
                aid = await feedbacks[0].get_attribute("id") or ""
                first_cmid = aid.replace("module-", "")
                
            for k in range(diff):
                print(f"  Duplication {k+1}/{diff} via CMID {first_cmid}...")
                dup_url = f"{MOODLE_BASE_URL}/course/mod.php?sesskey={sesskey}&sr=1&duplicate={first_cmid}"
                await page.goto(dup_url, wait_until="networkidle")
                await page.wait_for_timeout(1500)
                
            # Revenir sur la page section 1
            await page.goto(f"{MOODLE_BASE_URL}/course/view.php?id={COURSE_ID}&section=1", wait_until="networkidle")
            feedbacks = await page.locator(".activity.feedback, li.modtype_feedback").all()
            print(f"Nouveau total de feedbacks après duplications : {len(feedbacks)}")
            
        # 5. Récupérer tous les items ordonnés avec leur CMID et leur inplace editable
        items_info = await page.evaluate("""() => {
            return Array.from(document.querySelectorAll('.activity.feedback, li.modtype_feedback')).map((a, idx) => {
                const cmid = a.getAttribute('data-id') || (a.id.startsWith('module-') ? a.id.replace('module-', '') : '');
                const nameEl = a.querySelector('.instancename, .activityname');
                const link = a.querySelector('a[href*="/mod/feedback/"]');
                const name = nameEl ? nameEl.innerText.split('\\n')[0].trim() : (link ? link.innerText.trim() : '');
                return { idx, cmid, name };
            });
        }""")
        
        print(f"\nRenommage des {len(MODULES_LGEO)} activités...")
        renamed_count = 0
        mapping_results = []
        
        for idx, mod_name in enumerate(MODULES_LGEO):
            if idx >= len(items_info):
                print(f"Attention : plus d'activité disponible pour l'index {idx} ({mod_name})")
                break
                
            item = items_info[idx]
            cmid = item["cmid"]
            current_name = item["name"]
            
            if current_name == mod_name:
                print(f"  [{idx+1}/{len(MODULES_LGEO)}] CMID {cmid} déjà nommé '{mod_name}' (OK)")
                mapping_results.append({"cmid": cmid, "module": mod_name})
                continue
                
            # Modifier le nom via le crayon quickedit
            inplace = page.locator(f"[data-inplaceeditable='1'][data-itemid='{cmid}']")
            pencil = inplace.locator(".quickeditlink")
            
            if await pencil.count() == 0:
                # Si le crayon n'est pas dans l'inplace, chercher dans l'activité
                act_el = page.locator(f"#module-{cmid}, [data-id='{cmid}']")
                pencil = act_el.locator(".quickeditlink")
                
            await pencil.click()
            await page.wait_for_timeout(400)
            
            input_el = page.locator(f"[data-inplaceeditable='1'][data-itemid='{cmid}'] input, #module-{cmid} input[type='text']")
            if await input_el.count() > 0:
                await input_el.first.fill(mod_name)
                await input_el.first.press("Enter")
                await page.wait_for_timeout(1000)
                renamed_count += 1
                print(f"  [{idx+1}/{len(MODULES_LGEO)}] CMID {cmid} renommé -> '{mod_name}'")
                mapping_results.append({"cmid": cmid, "module": mod_name})
            else:
                print(f"  [{idx+1}/{len(MODULES_LGEO)}] ERREUR : champ de saisie non apparu pour CMID {cmid}")
                
        print(f"\nTerminé ! {renamed_count} activité(s) renommée(s) avec succès sur Moodle.")
        await browser.close()
        return mapping_results

if __name__ == "__main__":
    asyncio.run(populate_course_1680())
