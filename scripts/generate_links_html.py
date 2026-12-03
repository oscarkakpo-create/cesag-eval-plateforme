#!/usr/bin/env python3
"""Génère une page HTML autonome listant les 48 espaces d'évaluation Moodle (Catégorie 372)."""

from __future__ import annotations

import html
import json
import shutil
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT_DIR / "public" / "data" / "catalog.json"
OUT_PUBLIC = ROOT_DIR / "public" / "espaces-evaluation.html"
OUT_DOCS = ROOT_DIR / "docs" / "espaces-evaluation.html"
OUT_DESKTOP = Path(
    r"C:\Users\Digi Face\OneDrive - Centre Africain d'Etudes Supérieures en Gestion (CESAG)\Bureau\LIENS_ESPACES_EVALUATION_CESAG_26_27.html"
)

GROUP_ORDER = [
    ("376", "Licence 1 (L1)"),
    ("377", "Licence 2 (L2)"),
    ("378", "Licence 3 (L3)"),
    ("379", "Master 1 (M1)"),
    ("380", "Master 2 (M2)"),
    ("375", "MBA & DESCOGEF"),
]


def build_html(courses: list[dict]) -> str:
    grouped: dict[str, list[dict]] = {k: [] for k, _ in GROUP_ORDER}
    for c in courses:
        sid = str(c.get("subcat_id", ""))
        grouped.setdefault(sid, []).append(c)

    sections_html = []
    for sid, label in GROUP_ORDER:
        items = grouped.get(sid, [])
        if not items:
            continue
        rows = []
        for c in items:
            classe = html.escape(c.get("classe", ""))
            fullname = html.escape(c.get("fullname", ""))
            niveau = html.escape(c.get("niveau", ""))
            url = html.escape(c.get("url", ""))
            cid = html.escape(str(c.get("course_id", "")))
            rows.append(
                f'<tr class="course-row" data-niveau="{niveau}" data-search="{html.escape((c.get("classe","") + " " + c.get("fullname","") + " " + label).lower())}">'
                f'<td><span class="badge-code">{classe}</span></td>'
                f'<td><div class="course-name">{fullname}</div><div class="course-meta">ID Moodle : {cid}</div></td>'
                f'<td class="actions-cell">'
                f'<a class="btn-open" href="{url}" target="_blank" rel="noopener">Ouvrir l\'espace &rarr;</a>'
                f'<button type="button" class="btn-copy" onclick="copyLink(\'{url}\', this)">Copier</button>'
                f'</td>'
                f'</tr>'
            )
        sections_html.append(
            f'<section class="group-card" data-group="{html.escape(label)}">'
            f'<div class="group-header"><h2>{html.escape(label)}</h2><span class="group-count">{len(items)} espace(s)</span></div>'
            f'<div class="table-wrap"><table><thead><tr>'
            f'<th style="width:160px;">Cohorte</th><th>Intitulé du programme / cours Moodle</th><th style="width:230px;text-align:right;">Accès direct</th>'
            f'</tr></thead><tbody>{"".join(rows)}</tbody></table></div>'
            f'</section>'
        )

    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CESAG 2026-2027 · Liens des espaces d'évaluation Moodle</title>
  <style>
    :root {{
      --green: #0B4D2E;
      --green-dark: #073821;
      --green-soft: #EEF6F1;
      --gold: #C9962A;
      --border: #DCE7E1;
      --text: #1E293B;
      --muted: #64748B;
      --bg: #F6F8F7;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }}
    .topbar {{
      background: linear-gradient(135deg, var(--green) 0%, var(--green-dark) 100%);
      color: #fff;
      padding: 26px 20px;
      border-bottom: 4px solid var(--gold);
    }}
    .container {{ max-width: 1040px; margin: 0 auto; padding: 0 18px; }}
    .kicker {{
      font-size: 11px; font-weight: 700; letter-spacing: 1.4px;
      text-transform: uppercase; color: #F5D58B; margin-bottom: 6px;
    }}
    h1 {{ margin: 0; font-size: 24px; font-weight: 700; }}
    .subtitle {{ margin: 6px 0 0; font-size: 14px; color: #DCEFE4; }}
    .toolbar {{
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 16px;
      margin: 20px 0;
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
      box-shadow: 0 2px 8px rgba(0,0,0,0.03);
    }}
    .search-input {{
      flex: 1 1 260px;
      padding: 9px 12px;
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      font-size: 14px;
    }}
    .filters {{ display: flex; flex-wrap: wrap; gap: 6px; }}
    .filter-btn {{
      border: 1px solid var(--border);
      background: #fff;
      color: var(--text);
      padding: 7px 12px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }}
    .filter-btn.active {{
      background: var(--green);
      color: #fff;
      border-color: var(--green);
    }}
    .declare-banner {{
      background: #fff;
      border: 1px solid var(--border);
      border-left: 4px solid var(--gold);
      border-radius: 10px;
      padding: 12px 16px;
      margin-bottom: 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 13.5px;
    }}
    .declare-banner a {{
      background: var(--green);
      color: #fff;
      text-decoration: none;
      padding: 8px 14px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 13px;
    }}
    .group-card {{
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 12px;
      margin-bottom: 18px;
      overflow: hidden;
      box-shadow: 0 2px 8px rgba(0,0,0,0.03);
    }}
    .group-header {{
      background: var(--green-soft);
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }}
    .group-header h2 {{ margin: 0; font-size: 16px; color: var(--green); }}
    .group-count {{ font-size: 12.5px; font-weight: 600; color: var(--muted); }}
    .table-wrap {{ overflow-x: auto; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 13.5px; }}
    th {{
      text-align: left; padding: 9px 14px; font-size: 11.5px;
      text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted);
      border-bottom: 1px solid var(--border); background: #FAFDFB;
    }}
    td {{ padding: 10px 14px; border-bottom: 1px solid #F1F5F9; vertical-align: middle; }}
    tr:last-child td {{ border-bottom: none; }}
    .badge-code {{
      display: inline-block;
      background: var(--green-soft);
      color: var(--green);
      font-weight: 700;
      font-size: 12px;
      padding: 4px 9px;
      border-radius: 6px;
      border: 1px solid #C9E2D4;
    }}
    .course-name {{ font-weight: 600; color: var(--text); }}
    .course-meta {{ font-size: 11.5px; color: var(--muted); margin-top: 2px; }}
    .actions-cell {{ text-align: right; white-space: nowrap; }}
    .btn-open {{
      display: inline-block;
      background: var(--green);
      color: #fff;
      text-decoration: none;
      padding: 6px 12px;
      border-radius: 7px;
      font-size: 12.5px;
      font-weight: 600;
      margin-right: 6px;
    }}
    .btn-open:hover {{ background: var(--green-dark); }}
    .btn-copy {{
      background: #F1F5F9;
      border: 1px solid #CBD5E1;
      color: var(--text);
      padding: 6px 10px;
      border-radius: 7px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }}
    .btn-copy.copied {{ background: #DCFCE7; border-color: #86EFAC; color: #166534; }}
    footer {{ text-align: center; font-size: 12px; color: var(--muted); padding: 20px 0 34px; }}
  </style>
</head>
<body>
  <header class="topbar">
    <div class="container">
      <div class="kicker">CESAG · SUIVI-ÉVALUATION 2026-2027</div>
      <h1>Liens d'accès aux espaces d'évaluation Moodle</h1>
      <p class="subtitle">{len(courses)} espaces de cours Moodle (Catégorie 372) — Accès direct pour les responsables de programme et étudiants</p>
    </div>
  </header>

  <main class="container">
    <div class="toolbar">
      <input id="searchBox" class="search-input" type="search" placeholder="Rechercher une classe, un sigle (ex : LCCA 2, MGP 1, MBA)..." oninput="filterRows()">
      <div class="filters">
        <button type="button" class="filter-btn active" onclick="setLevel('ALL', this)">Tous ({len(courses)})</button>
        <button type="button" class="filter-btn" onclick="setLevel('Licence', this)">Licence</button>
        <button type="button" class="filter-btn" onclick="setLevel('Master', this)">Master</button>
        <button type="button" class="filter-btn" onclick="setLevel('MBA', this)">MBA</button>
      </div>
    </div>

    <div class="declare-banner">
      <span><strong>Vous souhaitez déclarer un module terminé pour ouvrir son évaluation ?</strong></span>
      <a href="https://oscarkakpo-create.github.io/cesag-eval-plateforme/" target="_blank" rel="noopener">Accéder à la plateforme de déclaration &rarr;</a>
    </div>

    {"".join(sections_html)}
  </main>

  <footer>
    CESAG Dakar · Direction de la Formation Continue &amp; Innovation Pédagogique (FOAD) · Catégorie Moodle 372
  </footer>

  <script>
    let currentLevel = 'ALL';
    function setLevel(lvl, btn) {{
      currentLevel = lvl;
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      filterRows();
    }}
    function filterRows() {{
      const q = (document.getElementById('searchBox').value || '').trim().toLowerCase();
      document.querySelectorAll('.group-card').forEach(card => {{
        let visibleCount = 0;
        card.querySelectorAll('.course-row').forEach(row => {{
          const okLevel = currentLevel === 'ALL' || row.dataset.niveau === currentLevel;
          const okSearch = !q || row.dataset.search.includes(q);
          const show = okLevel && okSearch;
          row.style.display = show ? '' : 'none';
          if (show) visibleCount++;
        }});
        card.style.display = visibleCount > 0 ? '' : 'none';
      }});
    }}
    function copyLink(url, btn) {{
      navigator.clipboard.writeText(url).then(() => {{
        const prev = btn.textContent;
        btn.textContent = 'Copié !';
        btn.classList.add('copied');
        setTimeout(() => {{ btn.textContent = prev; btn.classList.remove('copied'); }}, 1600);
      }});
    }}
  </script>
</body>
</html>
"""


def main() -> None:
    with open(CATALOG_PATH, encoding="utf-8") as f:
        cat = json.load(f)
    courses = cat.get("moodle_courses", [])
    content = build_html(courses)
    OUT_PUBLIC.write_text(content, encoding="utf-8")
    shutil.copy2(OUT_PUBLIC, OUT_DOCS)
    shutil.copy2(OUT_PUBLIC, OUT_DESKTOP)
    print(f"HTML généré ({len(courses)} espaces) :")
    print(f"  - {OUT_PUBLIC}")
    print(f"  - {OUT_DOCS}")
    print(f"  - {OUT_DESKTOP}")


if __name__ == "__main__":
    main()
