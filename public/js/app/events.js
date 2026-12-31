/* CESAG Évaluations 26-27 — Rendu global et branchement des évènements de l'interface.
   Fichier chargé en script classique : les déclarations de premier niveau sont
   partagées entre les fichiers de js/app/ (ordre de chargement dans index.html). */
"use strict";

function renderAll() {
  renderDatalists();
  renderEcueChecklist();
  renderSelectedModules();
  renderDashboard();
  renderAutomationTab();
}

function bindEvents() {
  // Tab switching with password protection for restricted tabs
  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const targetTab = tab.dataset.tab;
      if ((targetTab === "dashboard" || targetTab === "automation") && !isPlanningUnlocked()) {
        openAuthModal(targetTab);
        return;
      }
      document.querySelectorAll(".nav-tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      $(`tab-${targetTab}`).classList.add("active");
    });
  });

  $("programmeSearch").addEventListener("input", () => renderProgramSelect(true));
  $("programmeSelect").addEventListener("change", (e) => {
    state.activeProgrammeId = e.target.value;
    state.activeSemestre = "ALL";
    renderClasseSuggestions(true);
    renderSemestrePills();
    renderEcueChecklist();
  });

  $("classeInput").addEventListener("input", () => {
    renderClasseSuggestions(false);
    renderEcueChecklist();
    renderSelectedModules();
  });

  $("moduleSearchInput").addEventListener("input", () => renderEcueChecklist());

  $("btnSelectVisibleEcues").addEventListener("click", () => {
    const prog = getSelectedProgram();
    if (!prog) return;
    getFilteredEcues().forEach((e) => addSelectedEcue(prog, e));
    renderEcueChecklist();
    renderSelectedModules();
  });

  $("btnClearSelectedEcues").addEventListener("click", () => {
    state.selectedEcues.clear();
    renderEcueChecklist();
    renderSelectedModules();
  });

  $("btnApplyDefaultDate").addEventListener("click", () => {
    const dateOuv = $("defaultDateOuverture")?.value || todayIso();
    const dateClot = $("defaultDateCloture")?.value || "";
    state.selectedEcues.forEach((item) => {
      item.date_ouverture = dateOuv;
      item.date_cloture = dateClot;
      item.date_fin_module = dateOuv;
    });
    renderSelectedModules();
    showToast(`Dates appliquées : ouverture le ${dateOuv}${dateClot ? ", clôture le " + dateClot : ""}`);
  });

  $("btnSubmitDeclarations").addEventListener("click", handleSubmitDeclarations);

  // Dashboard Filters & Exports
  ["filterStatut", "filterNiveau", "filterProgramme"].forEach((id) => {
    $(id).addEventListener("change", renderDeclarationsTable);
  });
  $("filterSearch").addEventListener("input", renderDeclarationsTable);
  $("btnResetFilters").addEventListener("click", () => {
    $("filterStatut").value = "";
    $("filterNiveau").value = "";
    $("filterProgramme").value = "";
    $("filterSearch").value = "";
    renderDeclarationsTable();
  });

  $("btnExportExcel").addEventListener("click", () => {
    if (state.mode === "local") {
      window.location.href = "/api/export/excel";
    } else {
      // Clean UTF-8 BOM CSV export fallback in browser-only / cloud mode
      const header = ["ID", "Statut", "Niveau", "Programme", "Classe", "Code ECUE", "Module", "Intervenant", "Date Fin", "CMID", "Lien Moodle", "Repondants"];
      const lines = [header.join(";")].concat(
        state.declarations.map((d) =>
          [
            d.id, d.statut, d.niveau, d.programme, d.classe, d.code_ecue, d.module,
            d.intervenant, d.date_fin_module, d.cmid, d.lien_moodle, d.nb_repondants ?? "",
          ]
            .map((v) => {
              let s = String(v ?? "");
              if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // pas de formule à l'ouverture dans Excel
              return `"${s.replace(/"/g, '""')}"`;
            })
            .join(";")
        )
      );
      const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `CESAG_Evaluations_${todayIso()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
  });

  $("btnExportPendingJson").addEventListener("click", downloadPendingBatch);
  $("btnDownloadPendingBatch").addEventListener("click", downloadPendingBatch);
  $("btnCopyAiPrompt").addEventListener("click", copyAiPrompt);

  $("inputMoodleResultsFile").addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    handleMoodleResultsUpload(f);
    e.target.value = "";
  });

  // Modals
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      $(btn.dataset.closeModal).classList.add("hidden");
    });
  });

  function downloadOfficialTemplateCsv() {
    const headers = ["Filière", "Cohorte_Officielle_Moodle", "Code_ECUE", "Intitulé_Module", "Nom_Intervenant", "Date_Fin_Module", "Observations"];
    const sampleRows = [
      ["MACG", "Master en Audit et Contrôle de Gestion - JOUR", "MACG 7.1.4", "Droit de la concurrence", "M. Prénom NOM", "2026-11-20", "Exemple cours acheve"],
      ["LG", "Licence en Gestion - L1", "LG 1.1.2", "Comptabilité générale", "Mme Aminata SOW", "2026-11-22", "Exemple"],
      ["MBA GP", "MBA en Gestion des Projets", "MBAGP 8.2.1", "Gestion de projets agile", "Dr. Mamadou BA", "2026-11-25", "Exemple"],
    ];
    const csvContent = "\uFEFF" + [headers.join(";"), ...sampleRows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";"))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modele_declaration_evaluations_cesag.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Modèle CSV officiel téléchargé !");
  }

  async function downloadOfficialTemplateXlsx() {
    if (await loadXlsx()) {
      const data = [
        ["Filière", "Cohorte_Officielle_Moodle", "Code_ECUE", "Intitulé_Module", "Nom_Intervenant", "Date_Fin_Module", "Observations"],
        ["MACG", "Master en Audit et Contrôle de Gestion - JOUR", "MACG 7.1.4", "Droit de la concurrence", "M. Prénom NOM", "2026-11-20", "Exemple cours achevé"],
        ["LG", "Licence en Gestion - L1", "LG 1.1.2", "Comptabilité générale", "Mme Aminata SOW", "2026-11-22", "Exemple"],
        ["MBA GP", "MBA en Gestion des Projets", "MBAGP 8.2.1", "Gestion de projets agile", "Dr. Mamadou BA", "2026-11-25", "Exemple"],
      ];
      const ws = XLSX.utils.aoa_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Déclarations");
      XLSX.writeFile(wb, "modele_declaration_evaluations_cesag.xlsx");
      showToast("Modèle Excel officiel (.xlsx) téléchargé !");
    } else {
      downloadOfficialTemplateCsv();
    }
  }

  // Landing Page Actions
  const goDeclareTab = () => {
    const tabDeclare = document.querySelector('.nav-tab[data-tab="declare"]');
    if (tabDeclare) tabDeclare.click();
  };
  if ($("btnLandingGoDeclare")) $("btnLandingGoDeclare").addEventListener("click", goDeclareTab);
  if ($("btnLandingBrowseCatalog")) $("btnLandingBrowseCatalog").addEventListener("click", goDeclareTab);

  // Filter Direction (DPGELM vs DPECN)
  const dirFilterEl = $("directionFilterSelect");
  const syncDirBlocks = () => {
    document.querySelectorAll("[data-dir-block]").forEach((b) => {
      const on = dirFilterEl && dirFilterEl.value === b.dataset.dirBlock;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  };
  document.querySelectorAll("[data-dir-block]").forEach((b) => {
    b.addEventListener("click", () => {
      if (!dirFilterEl) return;
      dirFilterEl.value = dirFilterEl.value === b.dataset.dirBlock ? "ALL" : b.dataset.dirBlock;
      dirFilterEl.dispatchEvent(new Event("change"));
    });
  });
  if (dirFilterEl) dirFilterEl.addEventListener("change", syncDirBlocks);
  syncDirBlocks();
  if (dirFilterEl) {
    dirFilterEl.addEventListener("change", () => {
      state.activeDirection = dirFilterEl.value;
      if (state.activeDirection === "DPGELM") {
        state.activeNiveau = "Licence";
      } else if (state.activeDirection === "DPECN") {
        state.activeNiveau = "MBA";
      }
      state.activeProgrammeId = "";
      state.activeSemestre = "ALL";
      renderNiveauPills();
      renderProgramSelect(true);
      renderClasseSuggestions(true);
      renderSemestrePills();
      renderEcueChecklist();
    });
  }

  document.querySelectorAll(".btn-quick-direction").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dir = btn.dataset.direction;
      goDeclareTab();
      if (dirFilterEl) {
        dirFilterEl.value = dir;
        dirFilterEl.dispatchEvent(new Event("change"));
      }
    });
  });

  document.querySelectorAll(".btn-quick-niveau").forEach((btn) => {
    btn.addEventListener("click", () => {
      const niv = btn.dataset.quickNiveau;
      goDeclareTab();
      if (niv) {
        state.activeNiveau = niv;
        state.activeProgrammeId = "";
        renderNiveauPills();
        renderProgramSelect(true);
        renderClasseSuggestions(true);
        renderSemestrePills();
        renderEcueChecklist();
        renderSelectedModules();
      }
    });
  });
  if ($("btnLandingDownloadCsv")) $("btnLandingDownloadCsv").addEventListener("click", downloadOfficialTemplateCsv);
  if ($("btnModalDownloadCsv")) $("btnModalDownloadCsv").addEventListener("click", downloadOfficialTemplateCsv);
  if ($("btnLandingDownloadXlsx")) $("btnLandingDownloadXlsx").addEventListener("click", downloadOfficialTemplateXlsx);
  if ($("btnModalDownloadXlsx")) $("btnModalDownloadXlsx").addEventListener("click", downloadOfficialTemplateXlsx);

  const openImport = () => $("importModal").classList.remove("hidden");
  $("btnOpenImportModal").addEventListener("click", openImport);
  $("btnOpenQuickImportFromDeclare").addEventListener("click", openImport);
  if ($("btnLandingOpenImport")) $("btnLandingOpenImport").addEventListener("click", openImport);

  $("importPasteTextarea").addEventListener("input", (e) => updateImportPreview(e.target.value));
  $("importFileInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.endsWith(".xlsx") || file.name.endsWith(".xls")) {
      if (await loadXlsx()) {
        try {
          const buffer = await file.arrayBuffer();
          const wb = XLSX.read(buffer, { type: "array" });
          const firstSheet = wb.Sheets[wb.SheetNames[0]];
          const csv = XLSX.utils.sheet_to_csv(firstSheet);
          $("importPasteTextarea").value = csv;
          updateImportPreview(csv);
          showToast(`Fichier Excel importé : ${wb.SheetNames[0]} (${file.name})`);
          return;
        } catch (err) {
          showToast(`Erreur lecture Excel : ${err.message}`, "error");
        }
      }
    }
    const text = await file.text();
    $("importPasteTextarea").value = text;
    updateImportPreview(text);
  });
  $("btnConfirmImport").addEventListener("click", confirmImportRows);

  $("editForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("editId").value;
    const patch = {
      statut: $("editStatut").value,
      classe: $("editClasse").value.trim(),
      module: $("editModule").value.trim(),
      intervenant: $("editIntervenant").value.trim(),
      cmid: $("editCmid").value.trim(),
      date_ouverture: $("editDateOuverture").value,
      date_cloture: $("editDateCloture").value,
      lien_moodle: $("editLienMoodle").value.trim(),
      nb_repondants: $("editNbRepondants").value === "" ? null : Number($("editNbRepondants").value),
      observations: $("editObservations").value.trim(),
    };
    try {
      await apiUpdateDeclaration(id, patch);
      $("editModal").classList.add("hidden");
      showToast("Évaluation mise à jour.");
      renderAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Cloud GAS config
  $("btnSaveGasUrl").addEventListener("click", async () => {
    if (OFFICIAL_GAS_URL) {
      showToast("L'adresse du Google Sheet est fixée par le site (config.js) et ne se modifie pas ici.", "warn");
      return;
    }
    const url = $("gasUrlInput").value.trim();
    if (!url) {
      showToast("Collez l'URL Web App Google Apps Script.", "warn");
      return;
    }
    state.gasUrl = url;
    localStorage.setItem(STORAGE_KEY_GAS, url);
    await detectBackend();
    renderAll();
    if (state.mode === "cloud") {
      showToast("Connexion Cloud Google Sheets activée !");
    }
  });

  $("btnSyncNow").addEventListener("click", async () => {
    await loadFromServer();
    renderAll();
    showToast("Synchronisation terminée.");
  });

  $("btnClearGasUrl").addEventListener("click", async () => {
    if (OFFICIAL_GAS_URL) {
      showToast("Le site reste connecté au Google Sheet officiel.", "warn");
      return;
    }
    state.gasUrl = "";
    localStorage.removeItem(STORAGE_KEY_GAS);
    await detectBackend();
    renderAll();
    showToast("Retour en mode local.");
  });
}
