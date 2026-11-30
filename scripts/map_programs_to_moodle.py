import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
cat_path = root / "public" / "data" / "catalog.json"
cat = json.loads(cat_path.read_text(encoding="utf-8"))

moodle_courses = cat.get("moodle_courses", [])
programs = cat.get("programs", [])

# Mapping explicit rules
EXACT_MAPPINGS = {
    # Licence 1 (Subcat 376)
    "LG 1": 1667,
    "LCCA 1": 1668,
    "MIAGE L1": 1669,
    "DECOGEF 1": 1670,
    "LSMD 1": 1671,

    # Licence 2 (Subcat 377)
    "LG 2": 1672,
    "LCCA 2": 1673,
    "MIAGE L2": 1674,
    "DECOGEF 2": 1675,
    "LSMD 2": 1676,
    "LGSS 2": 1672, # Fallback LG 2

    # Licence 3 (Subcat 378)
    "LG 3 TBF": 2120,
    "LG 3 EGP": 2121,
    "LG 3 GRH": 1677,
    "LG 3 MDC": 1677,
    "LCCA 3": 1678,
    "DECOGEF 3": 1679,
    "LGEO": 1680,
    "LSMD 3": 1681,
    "LTCF": 1682,
    "LG PME-PMI": 1680,
    "LGSS 3": 1677,
    "MIAGE L3": 1677,

    # Master 1 (Subcat 379)
    "MACG 1": 1683,
    "MCGF 1": 1684,
    "MCCA 1": 1685,
    "MDBFA": 1686,
    "MGP 1": 1687,
    "MGRH 1": 1688,
    "MMS 1": 1689,
    "MSMD Finance 1": 1690,
    "MSMD Actuariat 1": 1690,
    "MSMD Éco. appliquée": 1690,
    "ME3P 1": 1691,
    "MDGL 1": 1687,
    "DESCOGEF 1": 1704,

    # Master 2 (Subcat 380)
    "MCGF 2": 1692,
    "MCCA 2": 1693,
    "MDBFA2 DBF": 1694,
    "MDBFA2 ITF": 1694,
    "MSMD Finance 2": 1695,
    "MSMD Actuariat 2": 1695,
    "MBF": 1696,
    "MACG 2": 1683, # or 1707
    "ME3P 2": 1691,
    "MGP 2": 1687,
    "MMS 2": 1689,
    "MGRH 2": 1688,
    "MDGL 2": 1687,
    "DESCOGEF 2": 1705,

    # MBA (Subcat 375)
    "MBA AG · Executive": 1697,
    "MBA AG · Online": 1697,
    "MBA ACG · Executive": 1698,
    "MBA ACG · Online": 1698,
    "MBA GP · Executive": 1699,
    "MBA GP · Online": 1699,
    "MBA MSCH": 1700,
    "MBA MPP": 1701,
    "MBA MSS": 1702,
    "MBA ES": 1703,
    "MBA MEE": 1697,
    "MBA MCID": 1698,
    "MBA IGF": 1698,
    "MBA FI": 1698,
    "MBA MPA": 1701,
    "MBA MS": 1689,
}

mc_by_id = {mc["course_id"]: mc["fullname"] for mc in moodle_courses}

updated = 0
for p in programs:
    code = p["code"]
    cid = EXACT_MAPPINGS.get(code)
    if not cid:
        # Check by prefix
        for k, v in EXACT_MAPPINGS.items():
            if code.startswith(k) or k.startswith(code):
                cid = v
                break
    p["moodle_course_id"] = cid
    p["moodle_course_name"] = mc_by_id.get(cid)
    updated += 1
    print(f"{code:<24} -> Course ID: {cid} ({mc_by_id.get(cid, 'Inconnu')})")

cat_path.write_text(json.dumps(cat, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"\nTotal mis à jour : {updated}/{len(programs)} programmes.")
