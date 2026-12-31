/* CESAG Évaluations 26-27 — Stockage & API (serveur local / Google Apps Script / navigateur).
   Fichier chargé en script classique : les déclarations de premier niveau sont
   partagées entre les fichiers de js/app/ (ordre de chargement dans index.html). */
"use strict";

/* ------------------------------------------------------------------ */
/* Storage & API Abstraction (Local Server / GAS Cloud / Static LS)   */
/* ------------------------------------------------------------------ */
/* Règle de clôture : une évaluation programmée est « Clôturé » quand sa date
   de clôture est passée, sinon « Feedback ouvert ». Sans date de clôture,
   le statut enregistré dans la Google Sheet est conservé. */
function applyClosingRule(list) {
  const today = todayIso();
  return (list || []).map((d) => {
    if (!d || (d.statut !== "Programmee" && d.statut !== "Realisee")) return d;
    const close = String(d.date_cloture || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(close)) return d;
    // Date passée → clôturé ; date du jour → clôturé seulement si clôturé à la main
    const closed = close < today || (close === today && d.statut === "Realisee");
    const statut = closed ? "Realisee" : "Programmee";
    return statut === d.statut ? d : Object.assign({}, d, { statut });
  });
}

async function detectBackend() {
  if (state.gasUrl) {
    try {
      const res = await fetch(gasListUrl());
      if (res.ok) {
        const data = await res.json();
        state.mode = "cloud";
        state.declarations = applyClosingRule(Array.isArray(data.declarations) ? data.declarations : []);
        updateStorageBadge();
        return;
      }
    } catch (_err) {
      // on traite ci-dessous
    }
    if (OFFICIAL_GAS_URL) {
      // Jamais de bascule silencieuse en « mode navigateur » : les envois iront quand même
      // vers Google, et s'ils échouent, le collègue le saura.
      state.mode = "cloud";
      state.cloudUnreachable = true;
      updateStorageBadge();
      showToast("Connexion au Google Sheet momentanément impossible. Vérifiez internet ; vos envois seront signalés s'ils échouent.", "warn");
      return;
    }
    showToast("URL Google Apps Script inaccessible ; bascule sur le stockage local.", "warn");
  }

  try {
    const health = await fetch("/api/health", { cache: "no-store" });
    if (health.ok) {
      state.mode = "local";
      await loadFromServer();
      updateStorageBadge();
      return;
    }
  } catch (_err) {
    // Not served by server.py
  }

  state.mode = "static";
  const saved = localStorage.getItem(STORAGE_KEY_DECL);
  state.declarations = applyClosingRule(saved ? JSON.parse(saved) : []);
  updateStorageBadge();
}

async function loadFromServer() {
  if (state.mode === "local") {
    const [catRes, declRes] = await Promise.all([
      fetch("/api/catalog", { cache: "no-store" }),
      fetch("/api/declarations", { cache: "no-store" }),
    ]);
    if (catRes.ok) {
      state.catalog = await catRes.json();
    }
    if (declRes.ok) {
      const payload = await declRes.json();
      state.declarations = applyClosingRule(payload.declarations || []);
      state.stats = payload.stats || computeStats(state.declarations);
    }
  } else if (state.mode === "cloud") {
    const res = await fetch(gasListUrl());
    const payload = await res.json();
    state.declarations = applyClosingRule(payload.declarations || []);
    state.stats = computeStats(state.declarations);
  } else {
    localStorage.setItem(STORAGE_KEY_DECL, JSON.stringify(state.declarations));
    state.stats = computeStats(state.declarations);
  }
}

function updateStorageBadge() {
  const badge = $("storageBadge");
  const label = $("storageBadgeText");
  badge.className = "storage-badge";
  if (state.mode === "cloud") {
    badge.classList.add("mode-cloud");
    label.textContent = "Cloud Google Sheets";
  } else if (state.mode === "local") {
    badge.classList.add("mode-local");
    label.textContent = "Serveur Local Python";
  } else {
    badge.classList.add("mode-static");
    label.textContent = "Mode Navigateur";
  }
}

async function apiCreateDeclarations(items, force = false) {
  if (state.mode === "local") {
    const res = await fetch("/api/declarations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items, force }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.message || data.error || "Erreur serveur");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    await loadFromServer();
    return data;
  }

  if (state.mode === "cloud") {
    let res;
    try {
      res = await fetch(state.gasUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(withToken({ action: "submit", items, force })),
      });
      state.cloudUnreachable = false;
    } catch (netErr) {
      // « Failed to fetch » : Google enregistre souvent la ligne mais la réponse se perd
      // (réseau lent, notification e-mail). On relit la Google Sheet avant de crier à l'échec.
      await new Promise((r) => setTimeout(r, 2500));
      try {
        await loadFromServer();
        const key = (x) => `${normalizeText(x.classe)}||${normalizeText(x.module)}`;
        const saved = new Set(state.declarations.filter((d) => d.statut !== "Annulee").map(key));
        if (items.every((it) => saved.has(key(it)))) return { ok: true, recovered: true };
      } catch (_e) { /* relecture impossible */ }
      const err = new Error("Connexion à Google impossible : votre déclaration n'a PAS été envoyée. Vérifiez votre connexion internet puis réessayez.");
      err.cause = netErr;
      throw err;
    }
    const data = await res.json();
    checkGasAuth(data);
    if (data.error) {
      const err = new Error(data.message || data.error);
      err.status = data.status || 409;
      err.data = data;
      throw err;
    }
    await loadFromServer();
    return data;
  }

  // Static fallback
  const activeSet = new Set(
    state.declarations
      .filter((x) => x.statut !== "Annulee")
      .map((x) => `${normalizeText(x.classe)}||${normalizeText(x.module)}`)
  );
  const duplicates = [];
  const added = [];
  const ts = new Date().toISOString();
  let maxNum = state.declarations.reduce((m, x) => {
    const match = String(x.id || "").match(/EVAL-2627-(\d+)/);
    return match ? Math.max(m, Number(match[1])) : m;
  }, 0);

  for (const entry of items) {
    const key = `${normalizeText(entry.classe)}||${normalizeText(entry.module)}`;
    if (activeSet.has(key) && !force) {
      duplicates.push({ classe: entry.classe, module: entry.module });
      continue;
    }
    maxNum += 1;
    added.push({
      id: `EVAL-2627-${String(maxNum).padStart(4, "0")}`,
      statut: "A_programmer",
      cmid: "",
      lien_moodle: "",
      date_ouverture: "",
      date_cloture: "",
      nb_repondants: null,
      source: "mini_plateforme",
      created_at: ts,
      updated_at: ts,
      ...entry,
    });
  }
  if (duplicates.length && !force) {
    const err = new Error(`${duplicates.length} doublon(s) détecté(s)`);
    err.status = 409;
    err.data = { duplicates };
    throw err;
  }
  state.declarations.push(...added);
  await loadFromServer();
  return { added: added.length, items: added };
}

async function apiUpdateDeclaration(id, patch) {
  if (state.mode === "local") {
    const res = await fetch(`/api/declarations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Erreur mise à jour");
    await loadFromServer();
    return data;
  }

  if (state.mode === "cloud") {
    const res = await fetch(state.gasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(withToken({ action: "update", id, patch })),
    });
    const data = await res.json();
    checkGasAuth(data);
    if (data.error) throw new Error(data.error);
    await loadFromServer();
    return data;
  }

  const idx = state.declarations.findIndex((x) => x.id === id);
  if (idx === -1) throw new Error("Introuvable");
  const target = { ...state.declarations[idx], ...patch, updated_at: new Date().toISOString() };
  if (target.cmid && !target.lien_moodle) {
    target.lien_moodle = `${MOODLE_BASE_URL}/mod/feedback/view.php?id=${target.cmid}`;
  }
  state.declarations[idx] = target;
  await loadFromServer();
  return { item: target };
}

async function apiDeleteDeclaration(id) {
  if (state.mode === "local") {
    const res = await fetch(`/api/declarations/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Erreur suppression");
    await loadFromServer();
    return;
  }

  if (state.mode === "cloud") {
    const res = await fetch(state.gasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(withToken({ action: "delete", id })),
    });
    const data = await res.json();
    checkGasAuth(data);
    if (data.error) throw new Error(data.error);
    await loadFromServer();
    return;
  }

  state.declarations = state.declarations.filter((x) => x.id !== id);
  await loadFromServer();
}
