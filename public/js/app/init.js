/* CESAG Évaluations 26-27 — Fenêtres d'aide, connexion coordination et démarrage.
   Fichier chargé en script classique : les déclarations de premier niveau sont
   partagées entre les fichiers de js/app/ (ordre de chargement dans index.html). */
"use strict";

// Guide Modal (Pop-up collègues)
function initGuideModal() {
  const modal = $("guideModal");
  const closeBtn = $("btnCloseGuideModal");
  const startBtn = $("btnStartDeclareFromGuide");
  const dontShowChk = $("chkDontShowGuideAgain");
  const openGuideBtn = $("btnOpenGuideModal");

  function openGuide() {
    if (modal) {
      modal.classList.remove("hidden");
      modal.hidden = false;
    }
  }

  function closeGuide() {
    if (modal) {
      modal.classList.add("hidden");
      modal.hidden = true;
    }
    if (dontShowChk && dontShowChk.checked) {
      localStorage.setItem("CESAG_HIDE_GUIDE", "true");
    }
  }

  if (closeBtn) closeBtn.addEventListener("click", closeGuide);
  if (startBtn) {
    startBtn.addEventListener("click", () => {
      closeGuide();
      const tabDeclare = document.querySelector('.nav-tab[data-tab="declare"]');
      if (tabDeclare) tabDeclare.click();
    });
  }
  if (openGuideBtn) openGuideBtn.addEventListener("click", openGuide);
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeGuide();
    });
  }

  // La fenêtre d'aide ne s'ouvre plus au démarrage (parcours en boîtes de dialogue).
}

// Password Protection for Dashboard & Automation Tabs
let pendingRestrictedTab = null;

function openAuthModal(targetTab) {
  pendingRestrictedTab = targetTab || "dashboard";
  const modal = $("authModal");
  const input = $("planningPasswordInput");
  const err = $("authErrorMsg");
  if (err) err.style.display = "none";
  if (input) input.value = "";
  if (modal) {
    modal.classList.remove("hidden");
    modal.hidden = false;
  }
  setTimeout(() => { if (input) input.focus(); }, 150);
}

function closeAuthModal() {
  const modal = $("authModal");
  if (modal) {
    modal.classList.add("hidden");
    modal.hidden = true;
  }
  pendingRestrictedTab = null;
}

function initPlanningAuth() {
  const modal = $("authModal");
  const form = $("authForm");
  const closeBtn = $("btnCloseAuthModal");
  const cancelBtn = $("btnCancelAuth");
  const input = $("planningPasswordInput");
  const err = $("authErrorMsg");

  if (closeBtn) closeBtn.addEventListener("click", closeAuthModal);
  if (cancelBtn) cancelBtn.addEventListener("click", closeAuthModal);
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeAuthModal();
    });
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = (input.value || "").trim();
      const submitBtn = form.querySelector('button[type="submit"]');
      let ok = false;
      let message = "Mot de passe incorrect.";
      if (state.mode === "cloud") {
        if (submitBtn) submitBtn.disabled = true;
        try {
          const res = await fetch(state.gasUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action: "login", password: val }),
          });
          const data = await res.json();
          if (data.token) {
            setAdminToken(data.token);
            ok = true;
          } else if (data.error) {
            message = data.error;
          }
        } catch (_err) {
          message = "Serveur Google Apps Script injoignable. Réessayez.";
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      } else if (state.mode === "local") {
        // Serveur local (127.0.0.1) : données uniquement sur ce poste.
        try { sessionStorage.setItem("CESAG_PLANNING_AUTH", "true"); } catch (_e) { /* ignore */ }
        ok = true;
      } else {
        message = "Connexion impossible : serveur Google Apps Script injoignable. Rechargez la page et réessayez.";
      }
      if (ok) {
        closeAuthModal();
        showToast("🔓 Accès coordination déverrouillé.");
        if (state.mode === "cloud") {
          try { await loadFromServer(); renderAll(); } catch (_err) { /* affichage précédent conservé */ }
        }
        const target = pendingRestrictedTab || "dashboard";
        const tabBtn = document.querySelector(`.nav-tab[data-tab="${target}"]`);
        if (tabBtn) {
          document.querySelectorAll(".nav-tab").forEach((t) => t.classList.remove("active"));
          document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
          tabBtn.classList.add("active");
          $(`tab-${target}`).classList.add("active");
        }
      } else {
        if (err) {
          err.textContent = message;
          err.style.display = "block";
        }
        if (input) {
          input.focus();
          input.select();
        }
      }
    });
  }
}

async function init() {
  if ($("defaultDateOuverture")) $("defaultDateOuverture").value = todayIso();
  if ($("defaultDateCloture")) {
    const d7 = new Date();
    d7.setDate(d7.getDate() + 7);
    $("defaultDateCloture").value = d7.toISOString().slice(0, 10);
  }
  try {
    const savedProfile = JSON.parse(localStorage.getItem(STORAGE_KEY_PROFILE) || "{}");
    if (savedProfile.declarant_nom) $("declarantNom").value = savedProfile.declarant_nom;
    if (savedProfile.declarant_email) $("declarantEmail").value = savedProfile.declarant_email;
  } catch (_err) {
    // Ignore malformed profile
  }

  initDakarWeather();
  initCockpitMode();
  initGuideModal();
  initPlanningAuth();
  // Les boutons répondent tout de suite, sans attendre la réponse de Google.
  renderNiveauPills();
  renderProgramSelect(true);
  bindEvents();
  renderAll();
  await detectBackend();
  renderAll();
}

document.addEventListener("DOMContentLoaded", init);
