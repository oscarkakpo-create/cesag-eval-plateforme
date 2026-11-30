/* CESAG Évaluations 26-27 — Onglet 1 : catalogue et sélection multiple des ECUEs.
   Fichier chargé en script classique : les déclarations de premier niveau sont
   partagées entre les fichiers de js/app/ (ordre de chargement dans index.html). */
"use strict";

/* ------------------------------------------------------------------ */
/* Tab 1: Catalog & Multi-Select Declaration Builder                  */
/* ------------------------------------------------------------------ */
// Rattachement des filières aux directions :
// DPECN = MBA + toute la filière comptable DECOGEF / DESCOGEF ; DPGELM = le reste.
function programDirection(p) {
  const key = `${p.id || ""} ${p.code || ""}`.toUpperCase();
  if (p.niveau === "MBA" || key.includes("COGEF")) return "DPECN";
  return "DPGELM";
}

function getActiveDirection() {
  const dirSel = $("directionFilterSelect");
  return (dirSel && dirSel.value) || state.activeDirection || "ALL";
}

function getProgramsByNiveau(niveau) {
  const query = normalizeText($("programmeSearch").value);
  const dir = getActiveDirection();
  const subNiv = state.activeSubNiveau || "ALL";
  return (state.catalog.programs || []).filter((p) => {
    if (niveau && p.niveau !== niveau) return false;
    if (dir !== "ALL" && programDirection(p) !== dir) return false;
    if (subNiv !== "ALL") {
      const annees = p.annees || [];
      if (!annees.includes(subNiv)) return false;
    }
    if (!query) return true;
    return (
      normalizeText(p.code).includes(query) ||
      normalizeText(p.titre).includes(query)
    );
  });
}

function getSelectedProgram() {
  return (state.catalog.programs || []).find((p) => p.id === state.activeProgrammeId) || null;
}

function renderSubNiveauPills() {
  const container = $("subNiveauPills");
  if (!container) return;
  const niv = state.activeNiveau;

  if (niv === "MBA") {
    container.innerHTML = "";
    return;
  }

  let subLevels = [];
  if (niv === "Licence") {
    subLevels = [
      { key: "ALL", label: "Toutes les années (L1, L2, L3)" },
      { key: "L1", label: "📘 Licence 1 (L1)" },
      { key: "L2", label: "📘 Licence 2 (L2)" },
      { key: "L3", label: "📘 Licence 3 (L3)" },
    ];
  } else if (niv === "Master") {
    subLevels = [
      { key: "ALL", label: "Toutes les années (M1, M2)" },
      { key: "M1", label: "🎓 Master 1 (M1)" },
      { key: "M2", label: "🎓 Master 2 (M2)" },
    ];
  }

  const activeSub = state.activeSubNiveau || "ALL";
  container.innerHTML = subLevels
    .map((item) => {
      const active = activeSub === item.key ? "active" : "";
      return `<button class="chip-btn ${active}" type="button" data-subniveau="${item.key}">${escapeHtml(item.label)}</button>`;
    })
    .join("");

  container.querySelectorAll("[data-subniveau]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeSubNiveau = btn.dataset.subniveau;
      state.activeProgrammeId = "";
      renderSubNiveauPills();
      renderProgramSelect(false);
    });
  });
}

function renderNiveauPills() {
  const container = $("niveauPills");
  const dirSel = $("directionFilterSelect");
  const activeDir = dirSel ? dirSel.value : (state.activeDirection || "ALL");

  let levels = ["Licence", "Master", "MBA"];
  if (activeDir === "DPGELM") {
    levels = ["Licence", "Master"];
  } else if (activeDir === "DPECN") {
    levels = ["MBA", "Licence", "Master"]; // MBA + DECOGEF (Licence) + DESCOGEF (Master)
  }

  if (!levels.includes(state.activeNiveau)) {
    state.activeNiveau = levels[0];
  }

  container.innerHTML = levels
    .map((niv) => {
      const info = state.catalog.summary?.by_niveau?.[niv] || {};
      let countProg = info.programmes || (state.catalog.programs || []).filter((p) => p.niveau === niv).length;
      let countEcue = info.ecues || 0;
      if (activeDir === "DPGELM" || activeDir === "DPECN") {
        const scoped = (state.catalog.programs || []).filter((p) => p.niveau === niv && programDirection(p) === activeDir);
        countProg = scoped.length;
        countEcue = scoped.reduce((acc, p) => acc + (Number(p.ecue_count) || 0), 0);
      }
      const active = state.activeNiveau === niv ? "active" : "";
      const icon = niv === "Licence" ? "📘" : (niv === "Master" ? "🎓" : "💼");
      return `
        <button class="pill-btn ${active}" type="button" data-niveau="${niv}">
          <span>${icon} ${niv}</span>
          <span class="pill-sub">${countProg} filière${countProg > 1 ? "s" : ""} · ${countEcue} ECUEs</span>
        </button>
      `;
    })
    .join("");

  renderSubNiveauPills();

  container.querySelectorAll("[data-niveau]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeNiveau = btn.dataset.niveau;
      state.activeSubNiveau = "ALL";
      state.activeProgrammeId = "";
      state.activeSemestre = "ALL";
      renderNiveauPills();
      renderProgramSelect(false);
    });
  });
}

function renderProgramSelect(preserveCurrent = false) {
  const list = getProgramsByNiveau(state.activeNiveau);
  const sel = $("programmeSelect");
  $("programmeCountLabel").textContent = String(list.length);

  if (!list.length) {
    sel.innerHTML = `<option value="">Aucune filière trouvée</option>`;
    state.activeProgrammeId = "";
    renderClasseSuggestions();
    renderSemestrePills();
    renderEcueChecklist();
    return;
  }

  if (!preserveCurrent || !list.some((p) => p.id === state.activeProgrammeId)) {
    state.activeProgrammeId = "";
  }

  const placeholder = `<option value="" ${!state.activeProgrammeId ? "selected" : ""}>-- Choisissez votre filière / programme (${list.length} disponibles) --</option>`;

  sel.innerHTML =
    placeholder +
    list
      .map((p) => {
        const selected = p.id === state.activeProgrammeId ? "selected" : "";
        const tag = p.annees?.length ? p.annees.join(" / ") : p.niveau;
        return `<option value="${escapeHtml(p.id)}" ${selected}>[${tag}] ${escapeHtml(p.code)} — ${escapeHtml(p.titre)} (${p.ecue_count} cours)</option>`;
      })
      .join("");

  renderClasseSuggestions(Boolean(state.activeProgrammeId));
  renderSemestrePills();
  renderEcueChecklist();
}

function renderClasseSuggestions(prefillIfEmpty = false) {
  const prog = getSelectedProgram();
  const container = $("classeSuggestions");

  if (!prog) {
    $("classeInput").value = "";
    $("classeInput").placeholder = "Sélectionnez d'abord une filière ci-dessus…";
    container.innerHTML = `<div class="muted-small" style="padding:4px 0;">Sélectionnez une filière ci-dessus pour afficher ses cohortes officielles Moodle.</div>`;
    return;
  }

  $("classeInput").placeholder = "Sélectionnez ou cliquez sur l'intitulé officiel ci-dessous…";
  const suggestions = prog?.classes_suggerees || [];

  if (prefillIfEmpty && suggestions.length) {
    const currentVal = $("classeInput").value.trim();
    const belongsToCurrent = suggestions.some((s) => normalizeText(s) === normalizeText(currentVal));
    if (!currentVal || !belongsToCurrent) {
      $("classeInput").value = suggestions[0];
    }
  }

  const activeClass = normalizeText($("classeInput").value);
  container.innerHTML = suggestions
    .map((cls) => {
      const isAct = normalizeText(cls) === activeClass ? "active" : "";
      return `<button class="chip-btn ${isAct}" type="button" data-suggest-classe="${escapeHtml(cls)}">${escapeHtml(cls)}</button>`;
    })
    .join("");

  container.querySelectorAll("[data-suggest-classe]").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("classeInput").value = btn.dataset.suggestClasse;
      renderClasseSuggestions(false);
      renderSemestrePills();
      renderEcueChecklist();
      renderSelectedModules();
    });
  });
}

function getActiveAnneeForClasse(prog, classe) {
  if (!prog || !classe) return null;
  const clsNorm = normalizeText(classe);
  if (
    clsNorm.includes(" m2") ||
    clsNorm.includes(" 2e annee") ||
    clsNorm.includes(" 2eme annee")
  ) {
    return "M2";
  }
  if (
    clsNorm.includes(" m1") ||
    clsNorm.includes(" 1ere annee") ||
    (prog.niveau === "Master" && prog.annees?.includes("M1") && !clsNorm.includes("m2"))
  ) {
    if (prog.annees?.length > 1 && prog.annees.includes("M1") && prog.annees.includes("M2")) {
      return "M1";
    }
  }
  if (clsNorm.includes(" l1") || clsNorm.includes(" 1ere annee")) return "L1";
  if (clsNorm.includes(" l2") || clsNorm.includes(" 2eme annee")) return "L2";
  if (clsNorm.includes(" l3") || clsNorm.includes(" 3e annee") || clsNorm.includes("speciale")) return "L3";
  return null;
}

function renderSemestrePills() {
  const prog = getSelectedProgram();
  const container = $("semestrePills");
  if (!prog) {
    container.innerHTML = "";
    return;
  }
  const currentClasse = $("classeInput")?.value?.trim() || "";
  const activeAnnee = getActiveAnneeForClasse(prog, currentClasse);
  let sems = prog.semestres || [];
  if (activeAnnee) {
    const anneeSems = (prog.ecues || [])
      .filter((e) => e.annee === activeAnnee)
      .map((e) => e.semestre);
    const uniqueAnneeSems = [...new Set(anneeSems)];
    if (uniqueAnneeSems.length) sems = uniqueAnneeSems;
  }

  if (state.activeSemestre !== "ALL" && !sems.includes(state.activeSemestre)) {
    state.activeSemestre = "ALL";
  }

  const pills = [{ key: "ALL", label: activeAnnee ? `Tous (${activeAnnee})` : "Tous" }, ...sems.map((s) => ({ key: s, label: s }))];
  container.innerHTML = pills
    .map((item) => {
      const active = state.activeSemestre === item.key ? "active" : "";
      return `<button class="pill-btn ${active}" type="button" data-sem="${escapeHtml(item.key)}">${escapeHtml(item.label)}</button>`;
    })
    .join("");

  container.querySelectorAll("[data-sem]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeSemestre = btn.dataset.sem;
      renderSemestrePills();
      renderEcueChecklist();
    });
  });
}

function getFilteredEcues() {
  const prog = getSelectedProgram();
  if (!prog) return [];
  const q = normalizeText($("moduleSearchInput").value);
  const currentClasse = $("classeInput")?.value?.trim() || "";
  const activeAnnee = getActiveAnneeForClasse(prog, currentClasse);

  return (prog.ecues || []).filter((e) => {
    if (activeAnnee && e.annee && e.annee !== activeAnnee) return false;
    if (state.activeSemestre !== "ALL" && e.semestre !== state.activeSemestre) return false;
    if (!q) return true;
    return (
      normalizeText(e.code).includes(q) ||
      normalizeText(e.titre).includes(q) ||
      normalizeText(e.ue_titre).includes(q)
    );
  });
}

// Libellés du verrou dans la liste des modules (module non modifiable)
const LOCK_LABELS = {
  A_programmer: "À programmer",
  Programmee: "Feedback ouvert",
  Realisee: "Clôturé",
};

// Intitulés saisis avec une faute dans la Google Sheet → intitulé officiel du catalogue
const MODULE_ALIASES = {
  "Système de management – Qualité, Hygiène, Sécurité, Environmt": "Système de management – Qualité, Hygiène, Sécurité, Environnement",
  "Techniques quantitatives de prise de décison1": "Techniques quantitatives de prise de décision 1",
  "Opérations, Maintenance et Support des Systèmes d'Information (CISA 4)": "Maintenance et Support des Systèmes d'Information (CISA 4)",
};

function findExistingDeclarationForClass(classe, moduleTitle) {
  const clsNorm = normalizeText(classe);
  const modNorm = normalizeText(moduleTitle);
  if (!clsNorm || !modNorm) return null;
  return state.declarations.find(
    (d) =>
      d.statut !== "Annulee" &&
      normalizeText(d.classe) === clsNorm &&
      normalizeText(d.module) === modNorm
  ) || null;
}

function renderEcueChecklist() {
  const container = $("ecueChecklist");
  const prog = getSelectedProgram();

  if (!prog) {
    $("ecueStatsLabel").textContent = "";
    container.innerHTML = `
      <div class="empty-selection" style="padding:48px 16px;text-align:center;">
        <div style="font-size:36px;margin-bottom:10px;">👆</div>
        <p style="font-size:15px;font-weight:700;color:var(--cesag-green-dark);margin-bottom:6px;">Choisissez votre filière dans la liste ci-dessus</p>
        <p class="muted-small" style="max-width:420px;margin:0 auto;line-height:1.5;">
          Sélectionnez votre programme (ex : MACG, MCGF, MBF, MBA…) pour afficher directement ses cohortes officielles Moodle et ses modules à cocher.
        </p>
      </div>
    `;
    return;
  }

  const ecues = getFilteredEcues();
  const currentClasse = $("classeInput").value.trim();

  $("ecueStatsLabel").textContent = `${ecues.length} ECUE(s) affiché(s) sur ${prog.ecue_count}`;

  if (!ecues.length) {
    container.innerHTML = `<div class="empty-table">Aucun ECUE trouvé pour ce filtre.</div>`;
    return;
  }

  // Group by UE
  const groups = new Map();
  ecues.forEach((e) => {
    const groupKey = `${e.semestre} :: ${e.ue_code} — ${e.ue_titre || "UE"}`;
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push(e);
  });

  let html = "";
  groups.forEach((items, header) => {
    const [semPart, uePart] = header.split(" :: ");
    html += `<div class="ue-group-header"><span>${escapeHtml(uePart)}</span><span>${escapeHtml(semPart)}</span></div>`;
    items.forEach((e) => {
      const key = `${prog.id}::${e.code}`;
      const isSelected = state.selectedEcues.has(key);
      // Déjà déclaré : même cohorte, ou à défaut même filière + même module (anciens noms de classe)
      const existing = findExistingDeclarationForClass(currentClasse, e.titre) ||
        state.declarations.find((d) =>
          d.statut !== "Annulee" &&
          normalizeText(d.programme) === normalizeText(prog.code) &&
          normalizeText(MODULE_ALIASES[d.module] || d.module) === normalizeText(e.titre)
        ) || null;
      const existingBadge = existing
        ? `<span class="status-badge status-${escapeHtml(existing.statut)}">${escapeHtml(STATUT_LABELS[existing.statut] || existing.statut)}</span>`
        : "";
      const hoursInfo = e.total_h ? `${e.total_h}h` : "";
      html += `
        <button type="button" class="ecue-item ecue-quick ${existing ? "is-locked" : ""}" data-quick-code="${escapeHtml(e.code)}" ${existing ? 'disabled aria-disabled="true" title="Déjà déclaré : non modifiable"' : ""}>
          <div class="ecue-item-body">
            <div class="ecue-item-top">
              <span class="ecue-code">${escapeHtml(e.code)}</span>
              <span class="ecue-title">${escapeHtml(e.titre)}</span>

            </div>
            <div class="ecue-meta">
              <span>${escapeHtml(e.annee || "")}</span>
              ${hoursInfo ? `<span>Volume : ${hoursInfo}</span>` : ""}
              ${e.cm ? `<span>CM ${e.cm}h</span>` : ""}
              ${e.td_tp ? `<span>TD ${e.td_tp}h</span>` : ""}
            </div>
          </div>
          ${existing
            ? `<span class="ecue-quick-cta is-locked lock-${escapeHtml(existing.statut)}">${SYM.lock}<span>${escapeHtml(LOCK_LABELS[existing.statut] || "Déjà déclaré")}</span></span>`
            : `<span class="ecue-quick-cta">${SYM.check}<span>Terminé</span></span>`}
        </button>
      `;
    });
  });

  container.innerHTML = html;
  container.querySelectorAll("[data-quick-code]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ecue = ecues.find((item) => item.code === btn.dataset.quickCode);
      if (ecue) openQuickDeclare(prog, ecue);
    });
  });
}
