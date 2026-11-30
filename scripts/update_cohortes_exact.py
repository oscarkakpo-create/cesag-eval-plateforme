import json, re
from pathlib import Path

ROOT_DIR = Path(r"C:\Users\Digi Face\.gemini\antigravity\scratch\cesag-eval-plateforme")
catalog_path = ROOT_DIR / "public" / "data" / "catalog.json"
catalog_js_path = ROOT_DIR / "public" / "data" / "catalog.js"
docs_cat_json = ROOT_DIR / "docs" / "data" / "catalog.json"
docs_cat_js = ROOT_DIR / "docs" / "data" / "catalog.js"

cat = json.load(open(catalog_path, encoding="utf-8"))
courses_372 = cat.get("moodle_courses", [])

# Exact 46 Moodle cohortes in Cat 372
# Map each course_id to its exact Moodle fullname
MOODLE_COHORTES_BY_ID = {
    c["course_id"]: {
        "course_id": c["course_id"],
        "fullname": c["fullname"],
        "niveau": c["niveau"],
        "url": c.get("url", f"https://formations.cesagonline.com/course/view.php?id={c['course_id']}&section=1")
    }
    for c in courses_372 if c.get("course_id") != 1666
}

# Define clean exact mapping from program id/code to Moodle course IDs
PROGRAM_TO_COURSES = {
    # LICENCE 1 (Cat 376)
    "licence-lg-1": [1667], # Licence en Gestion - L1
    "licence-lcca-1": [1668], # Licence en Comptabilité, Contrôle et Audit - L1
    "licence-miage-l1": [1669], # MIAGE L1
    "licence-decogef-1": [1670], # DECOGEF L1
    "licence-lsmd-1": [1671], # LSMD L1
    "licence-lsmd-l1": [1671],

    # LICENCE 2 (Cat 377)
    "licence-lg-2": [1672], # Licence en Gestion - L2
    "licence-lcca-2": [1673], # Licence en Comptabilité, Contrôle et Audit - L2
    "licence-miage-l2": [1674], # MIAGE L2
    "licence-decogef-2": [1675], # DECOGEF L2
    "licence-lsmd-2": [1676], # LSMD L2
    "licence-lsmd-l2": [1676],
    "licence-lgss-2": [1672],

    # LICENCE 3 (Cat 378)
    "licence-lg-3-tbf": [2120], # Licence en Techniques Bancaires et Financières 3e année (LTBF 3)
    "licence-lg-3-egp": [2121], # Licence en Entrepreneuriat et Gestion des Projets 3e année (LEGP 3)
    "licence-lg-3-grh": [1677],
    "licence-lg-3-mdc": [1677],
    "licence-lcca-3": [1678], # Licence en Comptabilité, Contrôle et Audit - L3
    "licence-decogef-3": [1679], # DECOGEF L3
    "licence-ltcf": [1682], # Licence en Techniques Comptables et Financières 3e année
    "licence-lgeo": [1680], # Licence en Gestion des Entreprises et Organisations
    "licence-lg-pme-pmi": [1677], # LG3
    "licence-lgss-3": [1677], # LG3
    "licence-lsmd-3": [1681], # LSMD L3 Spéciale
    "licence-lsmd-l3": [1681],
    "licence-miage-l3": [1674], # MIAGE

    # Legacy Licence Aliases
    "licence-decogef": [1670, 1675, 1679],
    "licence-lsmd": [1671, 1676, 1681],
    "licence-lgss": [1677],

    # MASTER 1 (Cat 379)
    "master-macg-1": [1683, 1707], # JOUR (1683) & SOIR (1707)
    "master-mcgf-1": [1684, 1708], # JOUR (1684) & SOIR (1708)
    "master-mcca-1": [1685, 1712], # JOUR (1685) & SOIR (1712)
    "master-mdbfa": [1686, 1709], # JOUR (1686) & SOIR (1709)
    "master-mgp-1": [1687, 1710], # JOUR (1687) & SOIR (1710)
    "master-mgrh-1": [1688],
    "master-mms-1": [1689],
    "master-msmd-finance-1": [1690],
    "master-msmd-actuariat-1": [1690],
    "master-msmd-eco-appliquee": [1690],
    "master-me3p-1": [1691],
    "master-mdgl-1": [1691],
    "master-descogef-1": [1704],

    # MASTER 2 (Cat 380)
    "master-mcgf-2": [1692],
    "master-mcca-2": [1693, 1711], # JOUR (1693) & SOIR (1711)
    "master-mdbfa2-dbf": [1694],
    "master-mdbfa2-itf": [1694],
    "master-msmd-finance-2": [1695],
    "master-msmd-actuariat-2": [1695],
    "master-mbf": [1696],
    "master-macg-2": [1683, 1707],
    "master-mgp-2": [1687, 1710],
    "master-mms-2": [1689],
    "master-mgrh-2": [1688],
    "master-me3p-2": [1691],
    "master-mdgl-2": [1691],
    "master-descogef-2": [1705, 1706],

    # Legacy Master Aliases
    "master-macg": [1683, 1707],
    "master-mcgf": [1684, 1708, 1692],
    "master-mcca": [1685, 1712, 1693, 1711],
    "master-mgp": [1687, 1710],
    "master-mms": [1689],
    "master-mgrh": [1688],
    "master-me3p": [1691],
    "master-mdgl": [1691],
    "master-msmd-finance": [1690, 1695],
    "master-msmd-actuariat": [1690, 1695],
    "master-descogef": [1704, 1705, 1706],

    # MBA (Cat 375)
    "mba-mba-ag-online": [1697], # MBA en Administration et Gestion
    "mba-mba-ag-executive": [1697],
    "mba-mba-acg-online": [1698], # MBA en Audit et Contrôle de Gestion
    "mba-mba-acg-executive": [1698],
    "mba-mba-gp-online": [1699], # MBA en Gestion des Projets
    "mba-mba-gp-executive": [1699],
    "mba-mba-msch": [1700], # MBA en Management Stratégique du Capital Humain
    "mba-mba-mpp": [1701], # MBA en Management de la Performance Publique
    "mba-mba-mss": [1702], # MBA en Management des Services de Santé
    "mba-mba-es": [1703], # MBA en Économie de la Santé
    "mba-mba-mee": [1697], # MBA
    "mba-mba-mcid": [1697],
    "mba-mba-igf": [1700],
    "mba-mba-fi": [1697],
    "mba-mba-mpa": [1701],
    "mba-mba-ms": [1697],
}

# Update programs in catalog
updated_programs = []
all_exact_cohortes = set()

for prog in cat.get("programs", []):
    pid = prog.get("id")
    c_ids = PROGRAM_TO_COURSES.get(pid, [])
    if not c_ids:
        # Fallback to level-matching
        c_ids = [c["course_id"] for c in courses_372 if c["niveau"] == prog.get("niveau")]
    
    # Get exact Moodle fullnames
    exact_cohortes = []
    for cid in c_ids:
        if cid in MOODLE_COHORTES_BY_ID:
            fname = MOODLE_COHORTES_BY_ID[cid]["fullname"]
            if fname not in exact_cohortes:
                exact_cohortes.append(fname)
                all_exact_cohortes.add(fname)
    
    prog["classes_suggerees"] = exact_cohortes
    prog["moodle_course_ids"] = c_ids
    prog["default_moodle_course_id"] = c_ids[0] if c_ids else None
    updated_programs.append(prog)

cat["programs"] = updated_programs
cat["classes_connues"] = sorted(list(all_exact_cohortes))

# Save JSON
with open(catalog_path, "w", encoding="utf-8") as f:
    json.dump(cat, f, indent=2, ensure_ascii=False)

# Save JS
js_content = f"// CESAG Catalog 2026-2027 (Catégorie 372)\nwindow.CESAG_CATALOG = {json.dumps(cat, ensure_ascii=False)};\n"
with open(catalog_js_path, "w", encoding="utf-8") as f:
    f.write(js_content)

print(f"Updated {len(updated_programs)} programs with EXACT {len(all_exact_cohortes)} Moodle cohortes.")
print("Sample program classes_suggerees for MACG 1:", [p for p in updated_programs if p['code'] == 'MACG 1'][0]['classes_suggerees'])
print("Sample program classes_suggerees for LG 1:", [p for p in updated_programs if p['code'] == 'LG 1'][0]['classes_suggerees'])
