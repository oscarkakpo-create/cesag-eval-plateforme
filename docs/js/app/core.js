/* CESAG Évaluations 26-27 — Noyau : constantes, état partagé, session coordination, utilitaires.
   Fichier chargé en script classique : les déclarations de premier niveau sont
   partagées entre les fichiers de js/app/ (ordre de chargement dans index.html). */
"use strict";

const MOODLE_BASE_URL = "https://formations.cesagonline.com";
const STORAGE_KEY_DECL = "cesag_eval_declarations_v1";
const STORAGE_KEY_GAS = "cesag_eval_gas_url_v1";
const STORAGE_KEY_PROFILE = "cesag_eval_declarant_v1";

const STATUT_LABELS = {
  A_programmer: "À programmer",
  Programmee: "Feedback ouvert",
  Realisee: "Réalisée / Clôturée",
  Annulee: "Annulée",
};

const CONFIG = window.CESAG_CONFIG || {};
// Adresse officielle du script Google : fixée dans config.js, jamais par un paramètre d'URL
// (un lien piégé « ?api=… » pourrait sinon détourner le mot de passe de la coordination).
const OFFICIAL_GAS_URL = CONFIG.GAS_WEB_APP_URL || "";
if (OFFICIAL_GAS_URL) localStorage.removeItem(STORAGE_KEY_GAS);

/** Renvoie le lien seulement s'il pointe vers Moodle CESAG en https, sinon "". */
function safeMoodleUrl(url) {
  const s = String(url || "").trim();
  return /^https:\/\/formations\.cesagonline\.com\//i.test(s) ? s : "";
}

const state = {
  mode: "static", // "local" | "cloud" | "static"
  gasUrl: OFFICIAL_GAS_URL || localStorage.getItem(STORAGE_KEY_GAS) || "",
  catalog: window.CESAG_CATALOG || { programs: [], moodle_courses: [], intervenants_connus: [], classes_connues: [] },
  declarations: [],
  stats: null,
  activeNiveau: "Licence",
  activeProgrammeId: "",
  activeSemestre: "ALL",
  selectedEcues: new Map(), // code -> { code, titre, semestre, ue_code, intervenant, date_fin_module, observations }
  parsedImportRows: [],
};

/* Session coordination : jeton délivré par Apps Script (jamais de mot de passe dans ce fichier). */
const ADMIN_TOKEN_KEY = "CESAG_ADMIN_TOKEN";
function adminToken() {
  try { return sessionStorage.getItem(ADMIN_TOKEN_KEY) || ""; } catch (_e) { return ""; }
}
function setAdminToken(tok) {
  try {
    if (tok) sessionStorage.setItem(ADMIN_TOKEN_KEY, tok);
    else sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch (_e) { /* stockage indisponible */ }
}
function isPlanningUnlocked() {
  if (state.mode === "cloud") return Boolean(adminToken());
  if (state.mode !== "local") return false;
  try { return sessionStorage.getItem("CESAG_PLANNING_AUTH") === "true"; } catch (_e) { return false; }
}
function gasListUrl() {
  const sep = state.gasUrl.includes("?") ? "&" : "?";
  const tok = adminToken();
  return `${state.gasUrl}${sep}action=list${tok ? `&token=${encodeURIComponent(tok)}` : ""}`;
}
function withToken(payload) {
  const tok = adminToken();
  return tok ? Object.assign({ token: tok }, payload) : payload;
}
/* SheetJS (~300 Ko) chargé uniquement au premier import/export Excel. */
const XLSX_SRC = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
let xlsxPromise = null;
function loadXlsx() {
  if (window.XLSX) return Promise.resolve(true);
  if (!xlsxPromise) {
    xlsxPromise = new Promise((resolve) => {
      const sc = document.createElement("script");
      sc.src = XLSX_SRC;
      sc.async = true;
      sc.onload = () => resolve(Boolean(window.XLSX));
      sc.onerror = () => { xlsxPromise = null; resolve(false); };
      document.head.appendChild(sc);
    });
  }
  return xlsxPromise;
}

function checkGasAuth(data) {
  if (data && data.status === 401) {
    setAdminToken("");
    showToast("Session coordination expirée : reconnectez-vous.", "warn");
  }
}

const $ = (id) => document.getElementById(id);
// Lecture seule pour les widgets d'affichage (tableau des départs)
window.CESAG_STATE = state;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeText(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function showToast(message, type = "info") {
  const area = $("toastArea");
  const el = document.createElement("div");
  el.className = `toast ${type === "error" ? "toast-error" : type === "warn" ? "toast-warn" : ""}`;
  el.textContent = message;
  area.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 4500);
}

function buildCartonVertHtml(moduleName, intervenantName, _classeName) {
  const mod = escapeHtml((moduleName || "Intitulé du module").trim());
  const prof = escapeHtml((intervenantName || "Nom de l'enseignant").trim());
  return (
    `<div style="font-family:Arial,Helvetica,sans-serif;max-width:820px;margin:0 auto;background:#ffffff;border:1px solid #E3E7E4;border-radius:14px;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,0.06);">` +
    `<div style="background:#0B5D3B;padding:20px 24px;color:#ffffff;">` +
    `<div style="font-size:21px;font-weight:700;line-height:1.3;">Évaluation de l’enseignement</div>` +
    `<div style="margin-top:5px;font-size:13px;color:#DDE9E2;">Votre retour contribue à l’amélioration continue de la qualité académique</div>` +
    `</div>` +
    `<div style="padding:24px;color:#1A2B23;font-size:15px;line-height:1.65;">` +
    `<p style="margin:0 0 14px 0;">Chers étudiants,</p>` +
    `<p style="margin:0 0 16px 0;">Nous vous invitons à bien vouloir procéder à l’évaluation du module : <strong>${mod}</strong> (Enseignant : <strong>${prof}</strong>). Votre appréciation nous permet de mieux comprendre votre expérience et d’identifier les axes d’amélioration.</p>` +
    `<div style="background:#F5F7F6;border-left:4px solid #B7862A;padding:14px 16px;margin:18px 0;border-radius:6px;">` +
    `<strong style="color:#0B5D3B;">Confidentialité des réponses</strong><br>` +
    `Cette évaluation n’est pas anonyme afin de nous permettre de nous assurer de la participation de tous. Les réponses sont toutefois traitées de manière confidentielle.` +
    `</div>` +
    `<p style="margin:0;">Nous vous remercions de répondre avec sincérité, objectivité et responsabilité.</p>` +
    `</div>` +
    `<div style="background:#F5F7F6;padding:13px 24px;border-top:1px solid #E3E7E4;color:#5A6862;font-size:12px;">` +
    `CESAG – Amélioration continue de la qualité des enseignements` +
    `</div></div>`
  );
}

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

function computeStats(items) {
  const active = items.filter((x) => x.statut !== "Annulee");
  const a_programmer = items.filter((x) => x.statut === "A_programmer").length;
  const programmee = items.filter((x) => x.statut === "Programmee").length;
  const realisee = items.filter((x) => x.statut === "Realisee").length;
  const annul = items.filter((x) => x.statut === "Annulee").length;
  const progPlus = programmee + realisee;
  const totalActives = active.length;
  // Objectif annuel global de programmation (1 665 évaluations prévues dans la maquette Catégorie 372)
  const TOTAL_ANNUEL_PREVU = 1665;
  const taux_programmation = Math.round((progPlus / TOTAL_ANNUEL_PREVU) * 1000) / 10;
  const taux_realisation = progPlus ? Math.round((realisee / progPlus) * 1000) / 10 : 0;
  const total_repondants = items.reduce((acc, x) => acc + (Number(x.nb_repondants) || 0), 0);

  const par_niveau = {};
  ["L1", "L2", "L3", "M1", "M2", "MBA", "Licence", "Master"].forEach((niv) => {
    const sub = items.filter((x) => {
      if (["Licence", "Master"].includes(niv)) return x.niveau === niv;
      return deriveDeclarationSubNiveau(x) === niv;
    });
    par_niveau[niv] = {
      total: sub.length,
      a_programmer: sub.filter((x) => x.statut === "A_programmer").length,
      programmee: sub.filter((x) => x.statut === "Programmee").length,
      realisee: sub.filter((x) => x.statut === "Realisee").length,
    };
  });

  return {
    total: items.length,
    total_annuel: TOTAL_ANNUEL_PREVU,
    total_actives: totalActives,
    a_programmer,
    programmee,
    realisee,
    annulee: annul,
    programmee_ou_plus: progPlus,
    taux_programmation,
    taux_realisation,
    total_repondants,
    par_niveau,
  };
}
