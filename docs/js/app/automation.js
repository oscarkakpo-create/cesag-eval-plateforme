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
            Intervenant : <strong>${escapeHtml(item.intervenant)}</strong> (${escapeHtml(item.email_intervenant || "email non renseigné")})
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
  const lines = pending.map((item, idx) => {
    const courseNote = item.moodle_course_id ? ` [Cours Moodle id=${item.moodle_course_id}]` : "";
    const codeNote = item.code_ecue ? ` (${item.code_ecue})` : "";
    return `${idx + 1}. [${item.id}] Classe : ${item.classe}${courseNote} | Module : ${item.module}${codeNote} | Intervenant : ${item.intervenant} | Email : ${item.email_intervenant || "N/A"}`;
  });
  const prompt = [
    "Programme les évaluations des enseignements suivantes sur Moodle CESAG ONLINE (https://formations.cesagonline.com), Catégorie 372 (ÉVALUATION DES ENSEIGNEMENTS 26-27) :",
    "",
    ...lines,
    "",
    "Protocole CESAG à appliquer pour chaque module :",
    "1. Ouvrir le cours cible en catégorie 372 (/course/view.php?id={course_id}&section=1) et localiser le Feedback masqué correspondant à l'intitulé ECUE (ou le premier emplacement masqué 'MODULE X' si le cours n'est pas encore renommé).",
    "2. Dans /course/modedit.php?update={cmid}&return=0 : mettre #id_name = intitulé du module, injecter la carte HTML officielle CESAG (#0B5D3B, bordure or #B7862A, encart 'Confidentialité des réponses', nom du module et de l'enseignant) dans #id_introeditoreditable et #id_intro.",
    "3. Passer #id_visible = '1' (Afficher aux étudiants) et valider avec #id_submitbutton2, tout en gardant les autres modules non demandés strictement masqués (visible = 0).",
    "4. Générer resultats_moodle.json avec {id, cmid, lien_moodle, moodle_course_id, statut: \"Programmee\", date_ouverture} pour réimport dans la mini-plateforme.",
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
