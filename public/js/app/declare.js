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

const LEVEL_CONFIGS = [
  { key: "L1", niveau: "Licence", label: "L1", title: "Licence 1ère année", icon: "📘" },
  { key: "L2", niveau: "Licence", label: "L2", title: "Licence 2ème année", icon: "📘" },
  { key: "L3", niveau: "Licence", label: "L3", title: "Licence 3ème année", icon: "📘" },
  { key: "M1", niveau: "Master", label: "M1", title: "Master 1ère année", icon: "🎓" },
  { key: "M2", niveau: "Master", label: "M2", title: "Master 2ème année", icon: "🎓" },
  { key: "MBA", niveau: "MBA", label: "MBA", title: "MBA & Formations Exécutives", icon: "💼" },
];

function getProgramsByNiveau(niveau) {
  const query = normalizeText($("programmeSearch").value);
  const dir = getActiveDirection();
  return (state.catalog.programs || []).filter((p) => {
    if (niveau) {
      if (["L1", "L2", "L3", "M1", "M2"].includes(niveau)) {
        if (!p.annees?.includes(niveau)) return false;
      } else if (niveau === "Licence") {
        if (p.niveau !== "Licence") return false;
      } else if (niveau === "Master") {
        if (p.niveau !== "Master") return false;
      } else if (p.niveau !== niveau) {
        return false;
      }
    }
    if (dir !== "ALL" && programDirection(p) !== dir) return false;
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

function renderNiveauPills() {
  const container = $("niveauPills");
  const dirSel = $("directionFilterSelect");
  const activeDir = dirSel ? dirSel.value : (state.activeDirection || "ALL");

  let visibleLevels = LEVEL_CONFIGS;
  if (activeDir === "DPGELM") {
    visibleLevels = LEVEL_CONFIGS.filter((l) => l.key !== "MBA");
  }

  const validKeys = visibleLevels.map((l) => l.key);
  if (state.activeNiveau === "Licence") state.activeNiveau = "L1";
  if (state.activeNiveau === "Master") state.activeNiveau = "M1";
  if (!validKeys.includes(state.activeNiveau)) {
    state.activeNiveau = validKeys[0];
  }

  container.innerHTML = visibleLevels
    .map((item) => {
      const progs = getProgramsByNiveau(item.key);
      const countProg = progs.length;
      const countEcue = progs.reduce((acc, p) => acc + (Number(p.ecue_count) || 0), 0);
      const active = state.activeNiveau === item.key ? "active" : "";
      return `
        <button class="pill-btn ${active}" type="button" data-niveau="${item.key}" title="${escapeHtml(item.title)}">
          <span>${item.icon} ${item.label}</span>
          <span class="pill-sub">${countProg} filière${countProg > 1 ? "s" : ""} · ${countEcue} cours</span>
        </button>
      `;
    })
    .join("");

  container.querySelectorAll("[data-niveau]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeNiveau = btn.dataset.niveau;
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
  const selectedInProg = Array.from(state.selectedEcues.values()).filter((x) => x.programme === prog.code);
  if (selectedInProg.length > 0) {
    html += `
      <div id="multiDeclareBar" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;margin-bottom:12px;background:#EEF6F1;border:1px solid #C9E2D4;border-radius:10px;">
        <span style="font-size:13px;font-weight:700;color:#0B4D2E;">
          ☑ ${selectedInProg.length} / 4 module(s) coché(s) pour déclaration groupée
        </span>
        <div style="display:flex;gap:8px;">
          <button type="button" id="btnClearMulti" class="btn btn-soft btn-sm">Effacer</button>
          <button type="button" id="btnSubmitMulti" class="btn btn-primary btn-sm">Déclarer la sélection (${selectedInProg.length})</button>
        </div>
      </div>
    `;
  }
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
      const canReopen = existing && (existing.statut === "Programmee" || existing.statut === "Realisee");
      const hoursInfo = e.total_h ? `${e.total_h}h` : "";
      html += `
        <div class="ecue-item ecue-quick ${existing ? "is-locked" : ""} ${isSelected ? "is-selected" : ""}" style="display:flex;align-items:center;gap:10px;">
          ${!existing ? `<input type="checkbox" class="ecue-multi-check" data-multi-code="${escapeHtml(e.code)}" ${isSelected ? "checked" : ""} title="Cocher pour déclarer plusieurs modules (max 4)" aria-label="Cocher ${escapeHtml(e.titre)}" style="width:18px;height:18px;accent-color:#0B5D3B;cursor:pointer;flex-shrink:0;">` : ""}
          <button type="button" class="ecue-item-body" data-quick-code="${escapeHtml(e.code)}" ${existing ? 'disabled aria-disabled="true" title="Déjà déclaré : non modifiable"' : ""} style="background:transparent;border:0;text-align:left;padding:0;flex:1;cursor:${existing ? "default" : "pointer"};color:inherit;">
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
          </button>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            ${existing
              ? `<span class="ecue-quick-cta is-locked lock-${escapeHtml(existing.statut)}">${SYM.lock}<span>${escapeHtml(LOCK_LABELS[existing.statut] || "Déjà déclaré")}</span></span>`
              : `<button type="button" class="ecue-quick-cta" data-quick-code="${escapeHtml(e.code)}" style="border:0;cursor:pointer;">${SYM.check}<span>Terminé</span></button>`}
            ${canReopen
              ? `<button type="button" class="btn btn-xs btn-soft" data-reopen-code="${escapeHtml(e.code)}" title="Demander une réouverture de 3 jours" style="font-size:11.5px;padding:4px 8px;border:1px solid #C9962A;color:#8C6418;background:#FFFBEB;">↻ Rouvrir (+3j)</button>`
              : ""}
          </div>
        </div>
      `;
    });
  });

  container.innerHTML = html;
  container.querySelectorAll("[data-quick-code]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      const ecue = ecues.find((item) => item.code === btn.dataset.quickCode);
      if (ecue) openQuickDeclare(prog, ecue);
    });
  });
  container.querySelectorAll("[data-multi-code]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const ecue = ecues.find((item) => item.code === cb.dataset.multiCode);
      if (!ecue) return;
      const key = `${prog.id}::${ecue.code}`;
      if (cb.checked) {
        if (state.selectedEcues.size >= 4) {
          cb.checked = false;
          showToast("Maximum 4 modules à la fois pour garder l'envoi rapide et léger.", "error");
          return;
        }
        addSelectedEcue(prog, ecue);
      } else {
        state.selectedEcues.delete(key);
        renderEcueChecklist();
      }
    });
  });
  container.querySelectorAll("[data-reopen-code]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ecue = ecues.find((item) => item.code === btn.dataset.reopenCode);
      if (!ecue) return;
      const existing = findExistingDeclarationForClass(currentClasse, ecue.titre) ||
        state.declarations.find((d) =>
          d.statut !== "Annulee" &&
          normalizeText(d.programme) === normalizeText(prog.code) &&
          normalizeText(MODULE_ALIASES[d.module] || d.module) === normalizeText(ecue.titre)
        ) || null;
      if (existing) openReopenModal(prog, ecue, existing);
    });
  });
  const btnClearMulti = $("btnClearMulti");
  if (btnClearMulti) {
    btnClearMulti.addEventListener("click", () => {
      state.selectedEcues.clear();
      renderEcueChecklist();
    });
  }
  const btnSubmitMulti = $("btnSubmitMulti");
  if (btnSubmitMulti) {
    btnSubmitMulti.addEventListener("click", () => openMultiQuickModal(prog));
  }
}
