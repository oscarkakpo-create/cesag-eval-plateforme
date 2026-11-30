/* CESAG Évaluations 26-27 — Onglet 2 : tableau de bord, KPI, filtres, édition.
   Fichier chargé en script classique : les déclarations de premier niveau sont
   partagées entre les fichiers de js/app/ (ordre de chargement dans index.html). */
"use strict";

/* ------------------------------------------------------------------ */
/* Tab 2: Dashboard, KPIs, Filters, Edit & Import/Export              */
/* ------------------------------------------------------------------ */
function deriveDeclarationSubNiveau(d) {
  const niv = d.niveau || "";
  const cls = (d.classe || "").toUpperCase();
  const sem = (d.semestre || "").toUpperCase();
  const code = (d.code_ecue || "").toUpperCase();

  if (niv === "MBA") return "MBA";

  if (cls.includes(" L1") || cls.endsWith("L1") || cls.includes("LICENCE 1") || sem.includes("SEMESTRE 1") || sem.includes("SEMESTRE 2") || code.includes(" 1.") || code.includes(" 2.")) {
    if (niv === "Licence" || cls.includes("LICENCE") || cls.startsWith("L")) return "L1";
  }
  if (cls.includes(" L2") || cls.endsWith("L2") || cls.includes("LICENCE 2") || sem.includes("SEMESTRE 3") || sem.includes("SEMESTRE 4") || code.includes(" 3.") || code.includes(" 4.")) {
    if (niv === "Licence" || cls.includes("LICENCE") || cls.startsWith("L")) return "L2";
  }
  if (cls.includes(" L3") || cls.endsWith("L3") || cls.includes("LICENCE 3") || cls.includes("SPÉCIALE") || sem.includes("SEMESTRE 5") || sem.includes("SEMESTRE 6") || code.includes(" 5.") || code.includes(" 6.")) {
    if (niv === "Licence" || cls.includes("LICENCE") || cls.startsWith("L")) return "L3";
  }

  if (cls.includes(" M2") || cls.endsWith("M2") || cls.includes("MASTER 2") || sem.includes("SEMESTRE 9") || sem.includes("SEMESTRE 10") || code.includes(" 9.") || code.includes(" 10.")) {
    return "M2";
  }
  if (cls.includes(" M1") || cls.endsWith("M1") || cls.includes("MASTER 1") || sem.includes("SEMESTRE 7") || sem.includes("SEMESTRE 8") || code.includes(" 7.") || code.includes(" 8.")) {
    return "M1";
  }
  if (niv === "Master") return "M1";
  if (niv === "Licence") return "L3";
  return niv || "Autre";
}

function renderDashboard() {
  const stats = state.stats || computeStats(state.declarations);
  $("kpiTotal").textContent = String(stats.total);
  if ($("kpiTotalSub")) $("kpiTotalSub").textContent = `${stats.total} modules déclarés`;
  $("kpiPending").textContent = String(stats.a_programmer);
  $("kpiProgrammed").textContent = String(stats.programmee);
  $("kpiDone").textContent = String(stats.realisee);
  $("kpiDoneSub").textContent = `${stats.total_repondants} répondants enregistrés`;
  $("kpiRate").textContent = `${stats.taux_programmation}%`;
  $("kpiRateBar").style.width = `${Math.min(100, Math.max(3, stats.taux_programmation))}%`;
  $("kpiRealRateSub").textContent = `${stats.programmee_ou_plus} / ${stats.total_annuel} prévues (${stats.taux_programmation}%) · ${stats.realisee} clôturées (${stats.taux_realisation}%)`;

  $("badgeTotalCount").textContent = String(stats.total);
  $("badgePendingCount").textContent = String(stats.a_programmer);

  // Synthèse par Niveau (Licence, Master & MBA) avec détail par année
  const nivGrid = $("niveauSummaryGrid");
  nivGrid.innerHTML = ["Licence", "Master", "MBA"]
    .map((niv) => {
      const d = stats.par_niveau?.[niv] || { total: 0, a_programmer: 0, programmee: 0, realisee: 0 };
      const pct = d.total ? Math.round(((d.programmee + d.realisee) / d.total) * 100) : 0;
      let detailSousNiveaux = "";
      if (niv === "Licence") {
        const l1 = state.declarations.filter((x) => deriveDeclarationSubNiveau(x) === "L1").length;
        const l2 = state.declarations.filter((x) => deriveDeclarationSubNiveau(x) === "L2").length;
        const l3 = state.declarations.filter((x) => deriveDeclarationSubNiveau(x) === "L3").length;
        detailSousNiveaux = `<div class="muted-small" style="margin-top:6px;font-size:11px;display:flex;gap:8px;"><span>L1 : <strong>${l1}</strong></span><span>L2 : <strong>${l2}</strong></span><span>L3 : <strong>${l3}</strong></span></div>`;
      } else if (niv === "Master") {
        const m1 = state.declarations.filter((x) => deriveDeclarationSubNiveau(x) === "M1").length;
        const m2 = state.declarations.filter((x) => deriveDeclarationSubNiveau(x) === "M2").length;
        detailSousNiveaux = `<div class="muted-small" style="margin-top:6px;font-size:11px;display:flex;gap:8px;"><span>M1 : <strong>${m1}</strong></span><span>M2 : <strong>${m2}</strong></span></div>`;
      }
      return `
        <div class="niveau-card">
          <div class="niveau-card-head">
            <strong>${niv}</strong>
            <span class="muted-small">${d.total} module(s) · ${pct}% traité</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
          <div class="niveau-mini-stats">
            <span>À prog. : <strong>${d.a_programmer}</strong></span>
            <span>Ouvertes : <strong>${d.programmee}</strong></span>
            <span>Réalisées : <strong>${d.realisee}</strong></span>
          </div>
          ${detailSousNiveaux}
        </div>
      `;
    })
    .join("");

  // Populate filterProgramme options
  const progFilter = $("filterProgramme");
  const prevProg = progFilter.value;
  const usedProgs = Array.from(
    new Set(state.declarations.map((d) => d.programme).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "fr"));
  progFilter.innerHTML =
    `<option value="">Tous les programmes</option>` +
    usedProgs.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
  if (usedProgs.includes(prevProg)) progFilter.value = prevProg;

  renderDeclarationsTable();
}

function renderDeclarationsTable() {
  const fStatut = $("filterStatut").value;
  const fNiveau = $("filterNiveau").value;
  const fProg = $("filterProgramme").value;
  const fQuery = normalizeText($("filterSearch").value);

  const rows = state.declarations
    .filter((d) => {
      if (fStatut && d.statut !== fStatut) return false;
      if (fNiveau) {
        if (fNiveau === "Licence" && d.niveau !== "Licence") return false;
        else if (fNiveau === "Master" && d.niveau !== "Master") return false;
        else if (fNiveau === "MBA" && d.niveau !== "MBA") return false;
        else if (["L1", "L2", "L3", "M1", "M2"].includes(fNiveau)) {
          if (deriveDeclarationSubNiveau(d) !== fNiveau) return false;
        }
      }
      if (fProg && d.programme !== fProg) return false;
      if (fQuery) {
        const blob = normalizeText(
          `${d.id} ${d.classe} ${d.programme} ${d.code_ecue} ${d.module} ${d.intervenant} ${d.cmid}`
        );
        if (!blob.includes(fQuery)) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      const order = { A_programmer: 0, Programmee: 1, Realisee: 2, Annulee: 3 };
      const diff = (order[a.statut] ?? 9) - (order[b.statut] ?? 9);
      if (diff !== 0) return diff;
      return String(b.updated_at || "").localeCompare(String(a.updated_at || ""));
    });

  const tbody = $("declarationsTableBody");
  const emptyState = $("tableEmptyState");

  if (!rows.length) {
    tbody.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }
  emptyState.classList.add("hidden");

  tbody.innerHTML = rows
    .map((d) => {
      const statutLabel = STATUT_LABELS[d.statut] || d.statut;
      const subNiv = deriveDeclarationSubNiveau(d);
      const badgeCls = subNiv.startsWith("L")
        ? "badge-licence"
        : subNiv.startsWith("M") && subNiv !== "MBA"
        ? "badge-master"
        : "badge-mba";

      const moodleCell = d.lien_moodle
        ? `<a class="moodle-link" href="${escapeHtml(d.lien_moodle)}" target="_blank" rel="noopener">CMID ${escapeHtml(d.cmid || "Ouvrir")} ↗</a>`
        : d.moodle_course_id
        ? `<a class="moodle-link" href="${MOODLE_BASE_URL}/course/view.php?id=${escapeHtml(d.moodle_course_id)}&section=1" target="_blank" rel="noopener">Cours #${escapeHtml(d.moodle_course_id)} ↗</a>`
        : `<span class="muted-small">—</span>`;

      const quickNextBtn =
        d.statut === "A_programmer"
          ? `<button class="btn btn-xs btn-soft" type="button" data-quick-statut="Programmee" data-id="${escapeHtml(d.id)}">Ouverte</button>`
          : d.statut === "Programmee"
          ? `<button class="btn btn-xs btn-soft" type="button" data-quick-statut="Realisee" data-id="${escapeHtml(d.id)}">Réalisée</button>`
          : "";

      return `
        <tr>
          <td>
            <span class="status-badge status-${escapeHtml(d.statut)}">${escapeHtml(statutLabel)}</span>
            <div class="cell-sub">${escapeHtml(d.id)}</div>
          </td>
          <td>
            <div class="cell-main" style="display:flex;align-items:center;gap:6px;">
              <span class="badge-subniveau ${badgeCls}">${escapeHtml(subNiv)}</span>
              <span>${escapeHtml(d.classe)}</span>
            </div>
            <div class="cell-sub">${escapeHtml(d.niveau || "")} ${d.programme ? "· " + escapeHtml(d.programme) : ""}</div>
          </td>
          <td>
            <div class="cell-main">${escapeHtml(d.module)}</div>
            <div class="cell-sub">${d.code_ecue ? escapeHtml(d.code_ecue) + " · " : ""}${escapeHtml(d.semestre || "")}</div>
          </td>
          <td>
            <div class="cell-main">${escapeHtml(d.intervenant)}</div>
          </td>
          <td>${escapeHtml(d.date_fin_module || d.date_ouverture || "—")}</td>
          <td>
            ${moodleCell}
            ${d.date_ouverture ? `<div class="cell-sub">Ouv. ${escapeHtml(d.date_ouverture)}</div>` : ""}
          </td>
          <td>${d.nb_repondants !== null && d.nb_repondants !== undefined && d.nb_repondants !== "" ? escapeHtml(String(d.nb_repondants)) : "—"}</td>
          <td>
            <div class="row-actions">
              ${quickNextBtn}
              <button class="btn btn-xs btn-outline" type="button" data-edit-id="${escapeHtml(d.id)}">Éditer</button>
              <button class="btn btn-xs btn-danger-soft" type="button" data-delete-id="${escapeHtml(d.id)}">Suppr.</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll("[data-quick-statut]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.id;
      const nextStatut = btn.dataset.quickStatut;
      const patch = { statut: nextStatut };
      if (nextStatut === "Programmee") patch.date_ouverture = todayIso();
      if (nextStatut === "Realisee") patch.date_cloture = todayIso();
      try {
        await apiUpdateDeclaration(id, patch);
        showToast(`Statut mis à jour : ${STATUT_LABELS[nextStatut]}`);
        renderAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  tbody.querySelectorAll("[data-edit-id]").forEach((btn) => {
    btn.addEventListener("click", () => openEditModal(btn.dataset.editId));
  });

  tbody.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.deleteId;
      if (!confirm(`Supprimer l'entrée ${id} ?`)) return;
      try {
        await apiDeleteDeclaration(id);
        showToast("Entrée supprimée.");
        renderAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}

function openEditModal(id) {
  const item = state.declarations.find((x) => x.id === id);
  if (!item) return;
  $("editId").value = item.id;
  $("editStatut").value = item.statut || "A_programmer";
  $("editClasse").value = item.classe || "";
  $("editModule").value = item.module || "";
  $("editIntervenant").value = item.intervenant || "";
  $("editCmid").value = item.cmid || "";
  $("editDateOuverture").value = item.date_ouverture || "";
  $("editDateCloture").value = item.date_cloture || "";
  $("editLienMoodle").value = item.lien_moodle || "";
  $("editNbRepondants").value = item.nb_repondants ?? "";
  $("editObservations").value = item.observations || "";
  $("editModal").classList.remove("hidden");
}
