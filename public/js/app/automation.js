/* CESAG Évaluations 26-27 — Onglet 3 : file Moodle, prompt IA, synchronisation cloud.
   Fichier chargé en script classique : les déclarations de premier niveau sont
   partagées entre les fichiers de js/app/ (ordre de chargement dans index.html). */
"use strict";

/* ------------------------------------------------------------------ */
/* Tab 3: Automation Queue, AI Prompt & Cloud Sync                    */
/* ------------------------------------------------------------------ */
function renderAutomationTab() {
  const pending = state.declarations.filter((d) => d.statut === "A_programmer");
  $("queueCountLabel").textContent = String(pending.length);
  $("btnCopyAiPrompt").disabled = pending.length === 0;
  $("btnDownloadPendingBatch").disabled = pending.length === 0;

  const queueList = $("pendingQueueList");
  if (!pending.length) {
    queueList.innerHTML = `
      <div class="empty-table">
        Aucune évaluation en attente. Dès qu’un responsable déclare la fin d’un module dans l’onglet 1, il apparaît ici.
      </div>
    `;
  } else {
    queueList.innerHTML = pending
      .map(
        (item) => `
        <div class="queue-item">
          <div class="label-between">
            <strong>${escapeHtml(item.classe)} — ${escapeHtml(item.module)}</strong>
            <span class="ecue-code">${escapeHtml(item.code_ecue || item.id)}</span>
          </div>
          <div class="cell-sub">
            Intervenant : <strong>${escapeHtml(item.intervenant)}</strong>
            ${item.moodle_course_id ? ` · Cours Moodle #${escapeHtml(item.moodle_course_id)}` : ""}
            ${item.date_fin_module ? ` · Fin : ${escapeHtml(item.date_fin_module)}` : ""}
          </div>
        </div>
      `
      )
      .join("");
  }

  const previewTarget = pending[0] || state.declarations[0] || {
    module: "Droit de la concurrence",
    intervenant: "M. Prénom NOM",
    classe: "MACG1 Jour A",
  };
  $("cartonVertPreview").innerHTML = buildCartonVertHtml(
    previewTarget.module,
    previewTarget.intervenant,
    previewTarget.classe
  );

  $("gasUrlInput").value = state.gasUrl;
  $("gasUrlInput").readOnly = Boolean(OFFICIAL_GAS_URL);
  if (CONFIG.SPREADSHEET_URL) {
    $("masterSheetBox").classList.remove("hidden");
    $("masterSheetLink").href = CONFIG.SPREADSHEET_URL;
  } else {
    $("masterSheetBox").classList.add("hidden");
  }
  $("gasStatusText").textContent = state.gasUrl
    ? "Connecté au Google Sheet configuré. Tous les collègues partagent la même file."
    : "Aucune URL Cloud configurée : le portail fonctionne avec le serveur local / stockage navigateur.";
}

function downloadJsonFile(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function downloadPendingBatch() {
  if (state.mode === "local") {
    window.location.href = "/api/export/pending";
    return;
  }
  const pending = state.declarations
    .filter((d) => d.statut === "A_programmer")
    .map((item) => ({
      ...item,
      moodle_category_id: 372,
      carton_vert_html: buildCartonVertHtml(item.module, item.intervenant, item.classe),
    }));
  downloadJsonFile(`lot_a_programmer_${todayIso()}.json`, {
    generated_at: new Date().toISOString(),
    moodle_base_url: MOODLE_BASE_URL,
    moodle_category_id: 372,
    count: pending.length,
    items: pending,
  });
}

async function copyAiPrompt() {
  const pending = state.declarations.filter((d) => d.statut === "A_programmer");
  if (!pending.length) return;
  const today = todayIso();
  const plusDays = (iso, n) => {
    const d = new Date(`${iso}T12:00:00`);
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const lines = pending.map((item, idx) => {
    const ouv = item.date_ouverture && String(item.date_ouverture).slice(0, 10) > today ? String(item.date_ouverture).slice(0, 10) : today;
    const clo = item.date_cloture && String(item.date_cloture).slice(0, 10) > ouv ? String(item.date_cloture).slice(0, 10) : plusDays(ouv, 14);
    const course = item.moodle_course_id ? `cours id=${item.moodle_course_id}` : "cours à trouver d'après la classe";
    const code = item.code_ecue ? ` (${item.code_ecue})` : "";
    return `${idx + 1}. [${item.id}] Classe : ${item.classe} (${course}) | Module : ${item.module}${code} | Enseignant : ${item.intervenant} | Ouverture : ${ouv} 00:00 | Clôture : ${clo} 23:55`;
  });
  const prompt = [
    "Tu es connecté à Moodle CESAG ONLINE (https://formations.cesagonline.com) avec mon compte. Programme les évaluations des enseignements suivantes dans la catégorie 372 (ÉVALUATION DES ENSEIGNEMENTS 26-27) :",
    "",
    ...lines,
    "",
    "Pour CHAQUE module, dans l'ordre :",
    "1. Ouvre le cours de la classe (catégorie 372, section 1). Trouve l'activité Feedback qui porte déjà l'intitulé du module ; sinon prends le premier Feedback masqué nommé « MODULE X » (le plus petit numéro) encore libre.",
    "2. Ouvre « Paramètres » de ce Feedback (page /course/modedit.php?update={cmid}) :",
    "   - Nom : l'intitulé exact du module.",
    "   - Description : la carte verte officielle CESAG (en-tête vert #0B4D2E « Évaluation de l'enseignement », texte « Chers étudiants, … évaluation du module : <module> (Enseignant : <enseignant>) », encart à bordure or #C9962A « Confidentialité des réponses »). Reprends la carte d'un Feedback déjà programmé si besoin.",
    "   - Disponibilité : coche « Autoriser les réponses à partir du » = date d'ouverture 00:00, et « Autoriser les réponses jusqu'au » = date de clôture 23:55.",
    "   - Visibilité : « Afficher aux étudiants ».",
    "3. Clique « Enregistrer et revenir au cours ». Ne modifie AUCUN autre Feedback : ceux qui ne sont pas dans la liste restent masqués.",
    "4. Si un cours ou un emplacement est introuvable, passe au module suivant et signale-le à la fin.",
    "",
    "À la fin, donne-moi un fichier resultats_moodle.json (liste JSON) avec, pour chaque module programmé :",
    '{"id": "EVAL-2627-…", "cmid": "…", "moodle_course_id": …, "lien_moodle": "https://formations.cesagonline.com/mod/feedback/view.php?id=…", "statut": "Programmee", "date_ouverture": "AAAA-MM-JJ", "date_cloture": "AAAA-MM-JJ"}',
    "Je l'importerai dans l'onglet Automatisation de la plateforme.",
  ].join("\n");

  try {
    await navigator.clipboard.writeText(prompt);
    showToast(`Prompt IA copié (${pending.length} module(s) inclus) !`);
  } catch (_err) {
    showToast("Copie automatique bloquée par le navigateur ; utilisez le bouton Télécharger JSON.", "warn");
  }
}

async function handleMoodleResultsUpload(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const results = Array.isArray(parsed) ? parsed : parsed.results || parsed.items || [];
    if (!results.length) {
      showToast("Aucune entrée trouvée dans ce fichier JSON.", "warn");
      return;
    }

    if (state.mode === "local") {
      const res = await fetch("/api/import-moodle-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ results }),
      });
      const data = await res.json();
      await loadFromServer();
      showToast(`${data.updated} évaluation(s) mise(s) à jour depuis Moodle !`);
    } else if (state.mode === "cloud") {
      const res = await fetch(state.gasUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(withToken({ action: "importResults", results })),
      });
      const data = await res.json();
      checkGasAuth(data);
      if (data.error) throw new Error(data.error);
      await loadFromServer();
      showToast(`${data.updated} évaluation(s) mise(s) à jour dans Google Sheets !`);
    } else {
      let updated = 0;
      for (const r of results) {
        if (r.id) {
          await apiUpdateDeclaration(r.id, {
            cmid: r.cmid || "",
            lien_moodle: r.lien_moodle || "",
            statut: r.statut || "Programmee",
            date_ouverture: r.date_ouverture || todayIso(),
            nb_repondants: r.nb_repondants ?? null,
          });
          updated++;
        }
      }
      showToast(`${updated} évaluation(s) mise(s) à jour !`);
    }
    renderAll();
  } catch (err) {
    showToast(`Erreur lecture JSON : ${err.message}`, "error");
  }
}
