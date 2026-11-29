/* CESAG Évaluations 26-27 — Import Excel / CSV du tableau collègue (4 colonnes).
   Fichier chargé en script classique : les déclarations de premier niveau sont
   partagées entre les fichiers de js/app/ (ordre de chargement dans index.html). */
"use strict";

/* ------------------------------------------------------------------ */
/* Import Excel / CSV Colleague Table (4 columns)                     */
/* ------------------------------------------------------------------ */
function parseDelimitedText(rawText) {
  const lines = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const first = lines[0];
  const delim = first.includes("\t") ? "\t" : first.includes(";") ? ";" : ",";

  const splitLine = (line) => {
    const cols = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        cols.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  };

  const parsedRows = lines.map(splitLine);
  const headerNorm = parsedRows[0].map(normalizeText);
  const hasHeader =
    headerNorm.some((h) => h.includes("module")) &&
    headerNorm.some((h) => h.includes("intervenant") || h.includes("classe"));

  let idxMod = 0;
  let idxInt = 1;
  let idxCls = 2;
  let idxMail = 3;
  let startRow = 0;

  if (hasHeader) {
    startRow = 1;
    idxMod = headerNorm.findIndex((h) => h.includes("module") || h.includes("ecue") || h.includes("cours"));
    idxInt = headerNorm.findIndex((h) => h.includes("intervenant") || h.includes("enseignant") || h.includes("prof"));
    idxCls = headerNorm.findIndex((h) => h.includes("classe") || h.includes("filiere") || h.includes("cohorte"));
    idxMail = headerNorm.findIndex((h) => h.includes("mail") || h.includes("courriel"));
  }

  const rows = [];
  for (let i = startRow; i < parsedRows.length; i++) {
    const cols = parsedRows[i];
    const mod = (cols[idxMod] || "").trim();
    const prof = (cols[idxInt] || "").trim();
    const cls = (cols[idxCls] || "").trim();
    const mail = idxMail >= 0 ? (cols[idxMail] || "").trim() : "";
    if (!mod && !prof && !cls) continue;
    rows.push({
      Modules: mod,
      Intervenants: prof,
      Classe: cls,
      "Adresse email": mail,
    });
  }
  return rows;
}

function updateImportPreview(rawText) {
  const rows = parseDelimitedText(rawText);
  state.parsedImportRows = rows;
  const preview = $("importPreviewArea");
  const btn = $("btnConfirmImport");
  if (!rows.length) {
    preview.classList.add("hidden");
    preview.innerHTML = "";
    btn.disabled = true;
    btn.textContent = "Importer dans « À programmer »";
    return;
  }

  preview.classList.remove("hidden");
  btn.disabled = false;
  btn.textContent = `Importer ${rows.length} ligne(s) dans « À programmer »`;
  preview.innerHTML = `
    <table class="data-table">
      <thead>
        <tr><th>Modules</th><th>Intervenants</th><th>Classe</th><th>Adresse email</th></tr>
      </thead>
      <tbody>
        ${rows
          .slice(0, 15)
          .map(
            (r) => `<tr>
              <td>${escapeHtml(r.Modules)}</td>
              <td>${escapeHtml(r.Intervenants)}</td>
              <td>${escapeHtml(r.Classe)}</td>
              <td>${escapeHtml(r["Adresse email"])}</td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table>
    ${rows.length > 15 ? `<div class="muted-small" style="padding:8px 12px;">… et ${rows.length - 15} autre(s) ligne(s).</div>` : ""}
  `;
}

async function confirmImportRows() {
  if (!state.parsedImportRows.length) return;
  const declarant_nom = $("importDeclarantNom").value.trim() || "Import Fichier Collègue";
  try {
    if (state.mode === "local") {
      const res = await fetch("/api/import-rows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: state.parsedImportRows, declarant_nom }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur d'import");
      await loadFromServer();
      showToast(`Import terminé : ${data.added} ajouté(s), ${data.skipped_duplicates} doublon(s) ignoré(s).`);
    } else if (state.mode === "cloud") {
      const res = await fetch(state.gasUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(withToken({ action: "importRows", rows: state.parsedImportRows, declarant_nom })),
      });
      const data = await res.json();
      checkGasAuth(data);
      if (data.error) throw new Error(data.error);
      await loadFromServer();
      showToast(`Import Cloud terminé : ${data.added} ajouté(s), ${data.skipped_duplicates || 0} doublon(s) ignoré(s).`);
    } else {
      const mapped = state.parsedImportRows
        .filter((r) => r.Modules && r.Intervenants && r.Classe)
        .map((r) => ({
          classe: r.Classe,
          module: r.Modules,
          intervenant: r.Intervenants,
          email_intervenant: r["Adresse email"] || "",
          declarant_nom,
          source: "import_collegue",
        }));
      const res = await apiCreateDeclarations(mapped, false);
      showToast(`${res.added || mapped.length} module(s) importé(s) !`);
    }
    $("importModal").classList.add("hidden");
    $("importPasteTextarea").value = "";
    $("importFileInput").value = "";
    state.parsedImportRows = [];
    renderAll();
  } catch (err) {
    showToast(err.message, "error");
  }
}
