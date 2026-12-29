/* CESAG Évaluations 26-27 — Déclaration rapide par boîtes de dialogue.
   Fichier chargé en script classique : les déclarations de premier niveau sont
   partagées entre les fichiers de js/app/ (ordre de chargement dans index.html). */
"use strict";

/* ------------------------------------------------------------------ */
/* Déclaration rapide par boîtes de dialogue :                          */
/* Terminé ? Oui/Non → Nom du prof → Êtes-vous sûr ? → Envoyé           */
/* ------------------------------------------------------------------ */
// Symboles façon Apple (traits arrondis, cercle + glyphe)
const SVG_OPEN = '<svg class="sym" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const SYM = {
  check: `${SVG_OPEN}<circle cx="12" cy="12" r="9"/><path d="m8.2 12.4 2.6 2.6 5-5.3"/></svg>`,
  checkFill: `${SVG_OPEN}<circle cx="12" cy="12" r="9.5" fill="currentColor" stroke="none"/><path d="m8.2 12.4 2.6 2.6 5-5.3" stroke="#fff" stroke-width="2.2"/></svg>`,
  question: `${SVG_OPEN}<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.5"/><circle cx="12" cy="16.9" r="1" fill="currentColor" stroke="none"/></svg>`,
  person: `${SVG_OPEN}<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="2.8"/><path d="M7 17.6a5.8 5.8 0 0 1 10 0"/></svg>`,
  alert: `${SVG_OPEN}<circle cx="12" cy="12" r="9"/><path d="M12 7.6v5.4"/><circle cx="12" cy="16.4" r="1" fill="currentColor" stroke="none"/></svg>`,
  xmark: `${SVG_OPEN}<circle cx="12" cy="12" r="9"/><path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6"/></svg>`,
  yes: `${SVG_OPEN}<path d="m5.5 12.5 4.2 4.2 8.8-9.4" stroke-width="2.2"/></svg>`,
  no: `${SVG_OPEN}<path d="m7 7 10 10M17 7 7 17" stroke-width="2.2"/></svg>`,
  send: `${SVG_OPEN}<path d="M21 3 10.5 13.5"/><path d="m21 3-6.5 18-4-7.5L3 9.5z"/></svg>`,
  lock: `${SVG_OPEN}<rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>`,
  bell: `${SVG_OPEN}<path d="M6 9.5a6 6 0 0 1 12 0c0 5.5 2.2 7 2.2 7H3.8S6 15 6 9.5"/><path d="M10.2 19.5a2 2 0 0 0 3.6 0"/></svg>`,
};
const NOTIF_TARGET = "le Chargé de la Planification et du Suivi Évaluation";

function ensureQuickModal() {
  let modal = $("quickDeclareModal");
  if (modal) return modal;
  modal = document.createElement("div");
  modal.id = "quickDeclareModal";
  modal.className = "qd-backdrop hidden";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "qdTitle");
  modal.innerHTML = `<div class="qd-card"><div class="qd-icon" id="qdIcon"></div><p class="qd-kicker" id="qdKicker"></p><h3 id="qdTitle"></h3><div id="qdBody"></div><div class="qd-actions" id="qdActions"></div></div>`;
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal && !modal.dataset.busy) closeQuickModal();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !modal.classList.contains("hidden") && !modal.dataset.busy) closeQuickModal();
  });
  document.body.appendChild(modal);
  return modal;
}

function closeQuickModal() {
  const modal = $("quickDeclareModal");
  if (modal) {
    modal.classList.add("hidden");
    delete modal.dataset.busy;
  }
}

function showQuickStep({ icon, tone, kicker, title, body, actions }) {
  const modal = ensureQuickModal();
  const iconBox = $("qdIcon");
  iconBox.className = `qd-icon qd-${tone || "green"}`;
  iconBox.innerHTML = icon || "";
  iconBox.hidden = !icon;
  $("qdKicker").textContent = kicker || "";
  $("qdTitle").textContent = title || "";
  $("qdBody").innerHTML = body || "";
  const box = $("qdActions");
  box.innerHTML = "";
  (actions || []).forEach((a) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `btn ${a.primary ? "btn-primary" : "btn-outline"}`;
    b.innerHTML = `${a.sym ? SYM[a.sym] : ""}<span>${escapeHtml(a.label)}</span>`;
    b.addEventListener("click", a.onClick);
    box.appendChild(b);
  });
  modal.classList.remove("hidden");
  const focusEl = modal.querySelector("input") || box.querySelector(".btn-primary") || box.querySelector("button");
  setTimeout(() => focusEl && focusEl.focus(), 50);
}

function openQuickDeclare(prog, ecue) {
  const classe = $("classeInput").value.trim();
  if (!classe) {
    showQuickStep({
      icon: SYM.alert, tone: "amber",
      kicker: ecue.titre,
      title: "Choisissez d'abord votre cohorte",
      body: `<p class="qd-text">Sélectionnez la cohorte (classe) au-dessus de la liste des modules, puis recliquez sur le module.</p>`,
      actions: [{ label: "OK", primary: true, onClick: () => { closeQuickModal(); $("classeInput").focus(); } }],
    });
    return;
  }
  const existing = findExistingDeclarationForClass(classe, ecue.titre);
  showQuickStep({
    icon: SYM.question, tone: "blue",
    kicker: `${prog.niveau} ${ecue.annee ? "· " + ecue.annee : ""} · ${classe}`,
    title: `${ecue.titre} : ce cours est-il terminé ?`,
    body: existing
      ? `<p class="qd-warn">Déjà déclaré pour cette cohorte (${escapeHtml(STATUT_LABELS[existing.statut] || existing.statut)}).</p>`
      : "",
    actions: [
      { label: "Non", sym: "no", onClick: closeQuickModal },
      { label: "Oui", sym: "yes", primary: true, onClick: () => askProf(prog, ecue, classe, "") },
    ],
  });
}

// Cours regroupé : un même module fait par la classe avec plusieurs profs
// (ex. groupe A, B, C). Une seule évaluation, profs séparés par " ; ".
const PROF_SEP = " ; ";
const MAX_PROFS = 5;
function splitProfs(value) {
  return String(value || "").split(/\s*;\s*/).map((s) => s.trim()).filter(Boolean);
}

function askProf(prog, ecue, classe, current) {
  let profile = {};
  try { profile = JSON.parse(localStorage.getItem(STORAGE_KEY_PROFILE) || "{}"); } catch (_e) { profile = {}; }
  const savedEmail = ($("declarantEmail")?.value || "").trim() || profile.declarant_email || "";

  showQuickStep({
    icon: SYM.person, tone: "green",
    kicker: ecue.titre,
    title: "Nom du prof",
    body: `<input id="qdProf" class="input qd-prof-input" type="text" list="intervenantsDatalist" placeholder="Ex : M. Diouf" value="${escapeHtml(splitProfs(current)[0] || "")}" autocomplete="off" aria-label="Nom du prof">
      <div id="qdExtraProfs" class="qd-extra"></div>
      <button type="button" id="qdRegroupeToggle" class="qd-link qd-link-red" aria-expanded="false" aria-controls="qdRegroupeInfo">${SYM.alert}<span>Cours regroupé (plusieurs profs) ?</span></button>
      <div id="qdRegroupeInfo" class="qd-regroupe-info" hidden>
        <strong>Attention : cours regroupé</strong>
        <p>Un cours regroupé, c'est <strong>un même module suivi par la classe</strong> mais <strong>assuré par plusieurs profs</strong>. Par exemple, le groupe A l'a fait avec un prof, le groupe B avec un autre, le groupe C avec un troisième.</p>
        <p>Indiquez <strong>le nom de chaque prof</strong> : une seule évaluation sera ouverte, et les étudiants préciseront leur prof dans le formulaire.</p>
        <button type="button" id="qdAddProf" class="qd-link">${SYM.person}<span>Ajouter un autre prof</span></button>
      </div>
      <div style="margin-top:10px;text-align:left;">
        <label class="form-label" for="qdSingleEmail" style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Votre e-mail (facultatif — pour recevoir la confirmation)</label>
        <input id="qdSingleEmail" class="input input-sm" type="email" value="${escapeHtml(savedEmail)}" placeholder="prenom.nom@cesag.edu.sn">
      </div>`,
    actions: [
      { label: "Annuler", onClick: closeQuickModal },
      {
        label: "Valider",
        sym: "yes",
        primary: true,
        onClick: () => {
          const inp = $("qdProf");
          const names = Array.from(document.querySelectorAll("#qdBody .qd-prof-input"))
            .map((i) => (i.value || "").trim())
            .filter(Boolean)
            .filter((n, i, all) => all.findIndex((m) => normalizeText(m) === normalizeText(n)) === i);
          if (!names.length) {
            inp.classList.add("qd-invalid");
            inp.focus();
            return;
          }
          const prof = names.join(PROF_SEP);
          const email = ($("qdSingleEmail")?.value || "").trim();
          const declarant_nom = ($("declarantNom")?.value || "").trim() || profile.declarant_nom || "Responsable de programme";
          if ($("declarantEmail")) $("declarantEmail").value = email;
          localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify({ declarant_nom, declarant_email: email }));
          confirmQuick(prog, ecue, classe, prof);
        },
      },
    ],
  });
  const extraBox = $("qdExtraProfs");
  const info = $("qdRegroupeInfo");
  const toggle = $("qdRegroupeToggle");
  const addBtn = $("qdAddProf");
  const refreshAdd = () => {
    addBtn.hidden = document.querySelectorAll("#qdBody .qd-prof-input").length >= MAX_PROFS;
  };
  const addProfRow = (val) => {
    const row = document.createElement("div");
    row.className = "qd-extra-row";
    row.innerHTML = `<input class="input qd-prof-input" type="text" list="intervenantsDatalist" placeholder="Nom de l'autre prof" value="${escapeHtml(val || "")}" autocomplete="off" aria-label="Nom d'un autre prof"><button type="button" class="qd-remove" aria-label="Retirer ce prof">${SYM.no}</button>`;
    row.querySelector(".qd-remove").addEventListener("click", () => { row.remove(); refreshAdd(); });
    extraBox.appendChild(row);
    refreshAdd();
    return row.querySelector("input");
  };
  const openRegroupe = () => {
    info.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
  };
  toggle.addEventListener("click", () => {
    if (info.hidden) {
      openRegroupe();
      if (!extraBox.children.length) addProfRow("").focus();
    } else {
      info.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
    }
  });
  addBtn.addEventListener("click", () => addProfRow("").focus());
  const others = splitProfs(current).slice(1);
  if (others.length) {
    openRegroupe();
    others.forEach((n) => addProfRow(n));
  }
  $("qdBody").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.matches(".qd-prof-input, #qdSingleEmail")) {
      ev.preventDefault();
      $("qdActions").querySelector(".btn-primary").click();
    }
  });
}

/* ---------------------------------------------------------------------------
   TRONC COMMUN : des spécialités différentes qui suivent les MÊMES modules.
   Chaque cohorte reste dans sa spécialité sur Moodle, mais un module déclaré
   pour l'une est aussi déclaré pour les autres du même groupe (même enseignant).
   - Groupe « Jour » : MGP 1 Jour, MGRH 1, MMS 1, semestre 7.
   - Groupe « Soir » : MGP 1 Soir seul pour l'instant. Ajouter ici MGRH 1 Soir
     et MMS 1 Soir quand leurs cohortes existeront dans le catalogue.
   - Semestre 8 : volontairement absent, en attente de sa configuration.
   Pour ajouter une cohorte : { code, classe (nom exact de la cohorte Moodle),
   courseId (numéro du cours Moodle), shortLabel (nom court affiché) }.
--------------------------------------------------------------------------- */
const TRONC_COMMUN_GROUPS = [
  {
    nom: "Jour",
    semestres: ["semestre 7"],
    cohorts: [
      { code: "MGP 1", classe: "Master en Gestion des Projets - JOUR", courseId: "1687", shortLabel: "MGP 1 Jour" },
      { code: "MGRH 1", classe: "Master en Gestion des Ressources Humaines", courseId: "1688", shortLabel: "MGRH 1" },
      { code: "MMS 1", classe: "Master en Marketing et Stratégie", courseId: "1689", shortLabel: "MMS 1" },
    ],
  },
  {
    nom: "Soir",
    semestres: ["semestre 7"],
    cohorts: [
      { code: "MGP 1", classe: "Master en Gestion des Projets - SOIR", courseId: "1710", shortLabel: "MGP 1 Soir" },
      // { code: "MGRH 1", classe: "…nom exact de la cohorte du soir…", courseId: "…", shortLabel: "MGRH 1 Soir" },
      // { code: "MMS 1", classe: "…nom exact de la cohorte du soir…", courseId: "…", shortLabel: "MMS 1 Soir" },
    ],
  },
];

// Autres cohortes du même tronc commun pour ce module (déjà déclarées exclues).
// Le nom historique est gardé : il est appelé depuis plusieurs endroits.
function getTroncCommunS7Targets(prog, ecue, currentClasse) {
  if (!prog || !ecue) return [];
  const semNorm = normalizeText(ecue.semestre);
  const curClsNorm = normalizeText(currentClasse);
  const group = TRONC_COMMUN_GROUPS.find((g) =>
    g.semestres.includes(semNorm) && g.cohorts.some((c) => normalizeText(c.classe) === curClsNorm)
  );
  if (!group) return [];

  const titleNorm = normalizeText(ecue.titre);
  const targets = [];
  for (const cohort of group.cohorts) {
    if (normalizeText(cohort.classe) === curClsNorm) continue;
    const targetProg = (state.catalog.programs || []).find((p) => p.code === cohort.code);
    if (!targetProg) continue;
    const targetEcue = (targetProg.ecues || []).find(
      (e) => normalizeText(e.semestre) === semNorm && normalizeText(e.titre) === titleNorm
    );
    if (!targetEcue) continue;
    if (findExistingDeclarationForClass(cohort.classe, targetEcue.titre)) continue;
    targets.push({ prog: targetProg, ecue: targetEcue, classe: cohort.classe, courseId: cohort.courseId, shortLabel: cohort.shortLabel });
  }
  return targets;
}

function confirmQuick(prog, ecue, classe, prof, force = false) {
  let profile = {};
  try { profile = JSON.parse(localStorage.getItem(STORAGE_KEY_PROFILE) || "{}"); } catch (_e) { profile = {}; }
  const email = ($("declarantEmail")?.value || "").trim() || profile.declarant_email || "";
  const emailLine = email ? `<br>Notification : <strong>${escapeHtml(email)}</strong>` : "";

  const tcTargets = getTroncCommunS7Targets(prog, ecue, classe);
  const tcHtml = tcTargets.length
    ? `<label style="display:flex;align-items:flex-start;gap:8px;margin-top:10px;padding:9px 11px;background:#F2F9F5;border:1px solid #C9E2D4;border-radius:8px;cursor:pointer;font-size:12.5px;text-align:left;">
        <input id="qdTroncCommun" type="checkbox" checked style="margin-top:2px;accent-color:#0B5D3B;">
        <span><strong>Tronc commun S7</strong> : déclarer aussi pour <strong>${escapeHtml(tcTargets.map((t) => t.shortLabel).join(" & "))}</strong> (même enseignant)</span>
      </label>`
    : "";
  showQuickStep({
    icon: SYM.alert, tone: "amber",
    kicker: "Confirmation",
    title: "Êtes-vous sûr ?",
    body: `<p class="qd-text"><strong>${escapeHtml(ecue.titre)}</strong><br><span style="font-size:12px;color:var(--cesag-green-dark);font-weight:700;">${escapeHtml(prog.niveau)} ${ecue.annee ? "· " + escapeHtml(ecue.annee) : ""}</span> · ${escapeHtml(classe)}<br>${splitProfs(prof).length > 1
        ? `<span class="qd-regroupe-tag">Cours regroupé</span> Profs : <strong>${splitProfs(prof).map((n) => escapeHtml(n)).join(", ")}</strong>`
        : `Prof : <strong>${escapeHtml(prof)}</strong>`}${emailLine}</p>
      ${tcHtml}
      <p class="qd-notice">${SYM.bell}<span>En confirmant, ${NOTIF_TARGET} reçoit immédiatement une notification.</span></p>`,
    actions: [
      { label: "Non", sym: "no", onClick: () => askProf(prog, ecue, classe, prof) },
      {
        label: "Oui, envoyer",
        sym: "send",
        primary: true,
        onClick: () => {
          const tcBox = $("qdTroncCommun");
          const includeTc = tcBox ? tcBox.checked : false;
          sendQuick(prog, ecue, classe, prof, force, includeTc);
        },
      },
    ],
  });
}

async function sendQuick(prog, ecue, classe, prof, force, includeTc = false) {
  showQuickStep({ kicker: ecue.titre, title: "Envoi en cours…", body: `<div class="qd-spinner" aria-hidden="true"></div>`, actions: [] });
  const modal = ensureQuickModal();
  modal.dataset.busy = "1";
  let profile = {};
  try {
    profile = JSON.parse(localStorage.getItem(STORAGE_KEY_PROFILE) || "{}");
  } catch (_e) {
    profile = {};
  }
  const declarant_nom = ($("declarantNom")?.value || "").trim() || profile.declarant_nom || "Responsable de programme";
  const declarant_email = ($("declarantEmail")?.value || "").trim() || profile.declarant_email || "";
  const dateOuv = $("defaultDateOuverture")?.value || todayIso();

  let moodle_course_id = "";
  if (prog && prog.classes_suggerees && prog.moodle_course_ids) {
    const clsNorm = normalizeText(classe);
    const idx = prog.classes_suggerees.findIndex((c) => normalizeText(c) === clsNorm);
    if (idx >= 0 && prog.moodle_course_ids[idx]) {
      moodle_course_id = String(prog.moodle_course_ids[idx]);
    }
  }
  if (!moodle_course_id && prog?.moodle_course_id) {
    moodle_course_id = String(prog.moodle_course_id);
  }
  if (!moodle_course_id && prog?.default_moodle_course_id) {
    moodle_course_id = String(prog.default_moodle_course_id);
  }

  const dateClot = $("defaultDateCloture")?.value || "";
  const buildQuickItem = (p, e, cls, cid) => ({
    niveau: p.niveau,
    programme: p.code,
    semestre: e.semestre,
    classe: cls,
    code_ecue: e.code,
    module: e.titre,
    intervenant: prof,
    date_ouverture: dateOuv,
    date_cloture: dateClot,
    date_fin_module: dateOuv,
    declarant_nom,
    declarant_email,
    moodle_course_id: cid,
    observations: splitProfs(prof).length > 1
      ? `Cours regroupé : ${splitProfs(prof).length} profs (${splitProfs(prof).join(", ")})`
      : "",
    source: "formulaire_collegue",
  });

  const itemsToSend = [buildQuickItem(prog, ecue, classe, moodle_course_id)];
  if (includeTc) {
    for (const tc of getTroncCommunS7Targets(prog, ecue, classe)) {
      itemsToSend.push(buildQuickItem(tc.prog, tc.ecue, tc.classe, tc.courseId));
    }
  }

  try {
    await apiCreateDeclarations(itemsToSend, force);
    delete modal.dataset.busy;
    triggerFlightTakeoff();
    renderAll();
    const sentNote = itemsToSend.length > 1
      ? `L'évaluation de <strong>${escapeHtml(ecue.titre)}</strong> (${itemsToSend.length} cohortes du Tronc commun S7) va être programmée sur Moodle.`
      : `L'évaluation de <strong>${escapeHtml(ecue.titre)}</strong> va être programmée sur Moodle.`;
    showQuickStep({
      icon: SYM.checkFill, tone: "green qd-pop",
      kicker: "C'est parti",
      title: "C'est envoyé",
      body: `<p class="qd-text">${sentNote}</p>
      <p class="qd-notice is-sent">${SYM.bell}<span>Notification envoyée au Chargé de la Planification et du Suivi Évaluation.</span></p>`,
      actions: [{ label: "OK", primary: true, onClick: closeQuickModal }],
    });
  } catch (err) {
    delete modal.dataset.busy;
    if (err.status === 409) {
      showQuickStep({
        icon: SYM.alert, tone: "amber",
        kicker: ecue.titre,
        title: "Déjà déclaré pour cette cohorte",
        body: `<p class="qd-text">Voulez-vous l'envoyer quand même ?</p>`,
        actions: [
          { label: "Non", sym: "no", onClick: closeQuickModal },
          { label: "Oui", sym: "yes", primary: true, onClick: () => sendQuick(prog, ecue, classe, prof, true, includeTc) },
        ],
      });
    } else {
      showQuickStep({
        icon: SYM.xmark, tone: "red",
        kicker: ecue.titre,
        title: "L'envoi n'a pas abouti",
        body: `<p class="qd-text">${escapeHtml(err.message || "Erreur réseau")}. Réessayez dans un instant.</p>`,
        actions: [
          { label: "Fermer", onClick: closeQuickModal },
          { label: "Réessayer", primary: true, onClick: () => sendQuick(prog, ecue, classe, prof, force, includeTc) },
        ],
      });
    }
  }
}

function addSelectedEcue(prog, ecue) {
  const key = `${prog.id}::${ecue.code}`;
  if (state.selectedEcues.has(key)) return;
  if (state.selectedEcues.size >= 4) {
    showToast("Maximum 4 modules à la fois.", "error");
    return;
  }
  const dateOuv = $("defaultDateOuverture")?.value || todayIso();
  const dateClot = $("defaultDateCloture")?.value || "";
  state.selectedEcues.set(key, {
    key,
    niveau: prog.niveau,
    programme: prog.code,
    semestre: ecue.semestre,
    code_ecue: ecue.code,
    module: ecue.titre,
    intervenant: "",
    date_ouverture: dateOuv,
    date_cloture: dateClot,
    date_fin_module: dateOuv,
    observations: "",
  });
  renderEcueChecklist();
}

function addDaysIso(iso, days) {
  const base = iso ? new Date(`${iso}T12:00:00`) : new Date();
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

function resolveCourseIdForClass(prog, classe) {
  let cid = "";
  if (prog && prog.classes_suggerees && prog.moodle_course_ids) {
    const clsNorm = normalizeText(classe);
    const idx = prog.classes_suggerees.findIndex((c) => normalizeText(c) === clsNorm);
    if (idx >= 0 && prog.moodle_course_ids[idx]) cid = String(prog.moodle_course_ids[idx]);
  }
  if (!cid && prog?.moodle_course_id) cid = String(prog.moodle_course_id);
  if (!cid && prog?.default_moodle_course_id) cid = String(prog.default_moodle_course_id);
  return cid;
}

function openMultiQuickModal(prog) {
  const classe = $("classeInput").value.trim();
  if (!classe) {
    showToast("Choisissez d'abord votre cohorte.", "error");
    $("classeInput").focus();
    return;
  }
  const entries = Array.from(state.selectedEcues.values()).filter((x) => x.programme === prog.code).slice(0, 4);
  if (!entries.length) return;

  let profile = {};
  try { profile = JSON.parse(localStorage.getItem(STORAGE_KEY_PROFILE) || "{}"); } catch (_e) { profile = {}; }
  const savedEmail = ($("declarantEmail")?.value || "").trim() || profile.declarant_email || "";

  // Tronc commun S7 : les mêmes modules sont aussi déclarés pour les autres masters
  const tcLabels = new Set();
  entries.forEach((e) => {
    getTroncCommunS7Targets(prog, { semestre: e.semestre, titre: e.module }, classe)
      .forEach((tc) => tcLabels.add(tc.shortLabel));
  });
  const tcMultiHtml = tcLabels.size
    ? `<label style="display:flex;align-items:flex-start;gap:8px;margin-top:10px;padding:9px 11px;background:#F2F9F5;border:1px solid #C9E2D4;border-radius:8px;cursor:pointer;font-size:12.5px;text-align:left;">
        <input id="qdMultiTroncCommun" type="checkbox" checked style="margin-top:2px;accent-color:#0B5D3B;">
        <span><strong>Tronc commun S7</strong> : déclarer aussi ces modules pour <strong>${escapeHtml(Array.from(tcLabels).join(" & "))}</strong> (mêmes enseignants)</span>
      </label>`
    : "";

  const fieldsHtml = entries.map((e, i) => `
    <div style="margin-bottom:10px;text-align:left;">
      <label class="form-label" for="qdMultiProf_${i}" style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">
        ${i + 1}. ${escapeHtml(e.module)}
      </label>
      <input id="qdMultiProf_${i}" class="input input-sm" type="text" list="intervenantsDatalist" value="${escapeHtml(e.intervenant || "")}" placeholder="Nom de l'enseignant (ex : M. Diouf)" autocomplete="off">
    </div>
  `).join("");

  showQuickStep({
    icon: SYM.person, tone: "green",
    kicker: `${classe} · ${entries.length} module(s)`,
    title: "Renseigner les enseignants",
    body: `${fieldsHtml}${tcMultiHtml}
      <div style="margin-top:12px;padding-top:10px;border-top:1px solid #E5E7EB;text-align:left;">
        <label class="form-label" for="qdMultiEmail" style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Votre email CESAG (pour recevoir la copie récapitulative)</label>
        <input id="qdMultiEmail" class="input input-sm" type="email" value="${escapeHtml(savedEmail)}" placeholder="prenom.nom@cesag.edu.sn">
      </div>`,
    actions: [
      { label: "Annuler", onClick: closeQuickModal },
      {
        label: `Envoyer (${entries.length})`,
        sym: "send",
        primary: true,
        onClick: async () => {
          const profs = [];
          for (let i = 0; i < entries.length; i++) {
            const inp = $(`qdMultiProf_${i}`);
            const v = (inp?.value || "").trim();
            if (!v) {
              inp?.classList.add("qd-invalid");
              inp?.focus();
              return;
            }
            profs.push(v);
          }
          const email = ($("qdMultiEmail")?.value || "").trim();
          const declarant_nom = ($("declarantNom")?.value || "").trim() || profile.declarant_nom || "Responsable de programme";
          if (email) {
            if ($("declarantEmail")) $("declarantEmail").value = email;
            localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify({ declarant_nom, declarant_email: email }));
          }
          const dateOuv = $("defaultDateOuverture")?.value || todayIso();
          const dateClot = $("defaultDateCloture")?.value || "";
          const cid = resolveCourseIdForClass(prog, classe);
          const payload = entries.map((e, i) => ({
            niveau: prog.niveau,
            programme: prog.code,
            semestre: e.semestre,
            classe,
            code_ecue: e.code_ecue,
            module: e.module,
            intervenant: profs[i],
            date_ouverture: dateOuv,
            date_cloture: dateClot,
            date_fin_module: dateOuv,
            declarant_nom,
            declarant_email: email,
            moodle_course_id: cid,
            observations: "",
            source: "formulaire_collegue_lot",
          }));
          const includeTcMulti = $("qdMultiTroncCommun") ? $("qdMultiTroncCommun").checked : false;
          if (includeTcMulti) {
            entries.forEach((e, i) => {
              getTroncCommunS7Targets(prog, { semestre: e.semestre, titre: e.module }, classe).forEach((tc) => {
                payload.push({
                  niveau: tc.prog.niveau,
                  programme: tc.prog.code,
                  semestre: tc.ecue.semestre,
                  classe: tc.classe,
                  code_ecue: tc.ecue.code,
                  module: tc.ecue.titre,
                  intervenant: profs[i],
                  date_ouverture: dateOuv,
                  date_cloture: dateClot,
                  date_fin_module: dateOuv,
                  declarant_nom,
                  declarant_email: email,
                  moodle_course_id: tc.courseId,
                  observations: `Tronc commun S7 (déclaré depuis ${classe})`,
                  source: "formulaire_collegue_lot",
                });
              });
            });
          }

          showQuickStep({ kicker: `${entries.length} module(s)`, title: "Envoi en cours…", body: `<div class="qd-spinner" aria-hidden="true"></div>`, actions: [] });
          const modal = ensureQuickModal();
          modal.dataset.busy = "1";
          try {
            await apiCreateDeclarations(payload, false);
            delete modal.dataset.busy;
            entries.forEach((e) => state.selectedEcues.delete(e.key));
            triggerFlightTakeoff();
            renderAll();
            showQuickStep({
              icon: SYM.checkFill, tone: "green qd-pop",
              kicker: "C'est parti",
              title: `${payload.length} module(s) envoyé(s)`,
              body: `<p class="qd-text">Vos ${payload.length} évaluations vont être programmées sur Moodle.</p>
                <p class="qd-notice is-sent">${SYM.bell}<span>Notification envoyée au Chargé de la Planification et du Suivi Évaluation.</span></p>`,
              actions: [{ label: "OK", primary: true, onClick: closeQuickModal }],
            });
          } catch (err) {
            delete modal.dataset.busy;
            showQuickStep({
              icon: SYM.xmark, tone: "red",
              kicker: "Envoi groupé",
              title: err.status === 409 ? "Un module est déjà déclaré" : "L'envoi n'a pas abouti",
              body: `<p class="qd-text">${escapeHtml(err.message || "Erreur réseau")}</p>`,
              actions: [{ label: "Fermer", onClick: closeQuickModal }],
            });
          }
        },
      },
    ],
  });
}

function openReopenModal(prog, ecue, existing) {
  const classe = $("classeInput").value.trim() || existing.classe || "";
  let profile = {};
  try { profile = JSON.parse(localStorage.getItem(STORAGE_KEY_PROFILE) || "{}"); } catch (_e) { profile = {}; }
  const savedEmail = ($("declarantEmail")?.value || "").trim() || profile.declarant_email || "";
  const ouv = todayIso();
  const clo = addDaysIso(ouv, 3);

  showQuickStep({
    icon: SYM.alert, tone: "amber",
    kicker: `${classe} · Réouverture (+3 jours)`,
    title: `Rouvrir : ${ecue.titre} ?`,
    body: `<p class="qd-text">Demander la réouverture temporaire du <strong>${escapeHtml(ouv)}</strong> au <strong>${escapeHtml(clo)}</strong>.</p>
      <div style="text-align:left;margin-top:8px;">
        <label class="form-label" for="qdReopenMotif" style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">Motif (facultatif)</label>
        <input id="qdReopenMotif" class="input input-sm" type="text" placeholder="Ex : Taux de participation insuffisant">
        <label class="form-label" for="qdReopenEmail" style="display:block;font-size:12px;font-weight:700;margin:8px 0 4px;">Votre email CESAG (confirmation)</label>
        <input id="qdReopenEmail" class="input input-sm" type="email" value="${escapeHtml(savedEmail)}" placeholder="prenom.nom@cesag.edu.sn">
      </div>`,
    actions: [
      { label: "Annuler", onClick: closeQuickModal },
      {
        label: "Demander réouverture (+3j)",
        sym: "send",
        primary: true,
        onClick: async () => {
          const motif = ($("qdReopenMotif")?.value || "").trim();
          const email = ($("qdReopenEmail")?.value || "").trim();
          const declarant_nom = ($("declarantNom")?.value || "").trim() || profile.declarant_nom || "Responsable de programme";
          if (email) {
            if ($("declarantEmail")) $("declarantEmail").value = email;
            localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify({ declarant_nom, declarant_email: email }));
          }
          const cid = existing.moodle_course_id || resolveCourseIdForClass(prog, classe);
          const item = {
            niveau: prog.niveau,
            programme: prog.code,
            semestre: ecue.semestre,
            classe,
            code_ecue: ecue.code,
            module: ecue.titre,
            intervenant: existing.intervenant || "Enseignant",
            date_ouverture: ouv,
            date_cloture: clo,
            date_fin_module: ouv,
            declarant_nom,
            declarant_email: email,
            moodle_course_id: String(cid || ""),
            observations: motif ? `DEMANDE DE RÉOUVERTURE (+3j) : ${motif}` : "DEMANDE DE RÉOUVERTURE (+3j)",
            source: "demande_reouverture",
          };
          showQuickStep({ kicker: ecue.titre, title: "Envoi de la demande…", body: `<div class="qd-spinner" aria-hidden="true"></div>`, actions: [] });
          const modal = ensureQuickModal();
          modal.dataset.busy = "1";
          try {
            await apiCreateDeclarations([item], true);
            delete modal.dataset.busy;
            renderAll();
            showQuickStep({
              icon: SYM.checkFill, tone: "green qd-pop",
              kicker: "Réouverture demandée",
              title: "Demande transmise (+3 jours)",
              body: `<p class="qd-text">La réouverture de <strong>${escapeHtml(ecue.titre)}</strong> jusqu'au <strong>${escapeHtml(clo)}</strong> a été transmise à la coordination.</p>`,
              actions: [{ label: "OK", primary: true, onClick: closeQuickModal }],
            });
          } catch (err) {
            delete modal.dataset.busy;
            showQuickStep({
              icon: SYM.xmark, tone: "red",
              kicker: ecue.titre,
              title: "L'envoi n'a pas abouti",
              body: `<p class="qd-text">${escapeHtml(err.message || "Erreur réseau")}</p>`,
              actions: [{ label: "Fermer", onClick: closeQuickModal }],
            });
          }
        },
      },
    ],
  });
}

function getKnownLecturers() {
  const map = new Map();
  (state.catalog.intervenants_connus || []).forEach((x) => {
    if (x.nom) map.set(normalizeText(x.nom), { nom: x.nom });
  });
  state.declarations.forEach((d) => {
    if (d.intervenant) {
      const k = normalizeText(d.intervenant);
      if (!map.has(k)) map.set(k, { nom: d.intervenant });
    }
  });
  return Array.from(map.values()).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

function renderDatalists() {
  const lecturers = getKnownLecturers();
  $("intervenantsDatalist").innerHTML = lecturers
    .map((l) => `<option value="${escapeHtml(l.nom)}">${l.email ? escapeHtml(l.email) : ""}</option>`)
    .join("");

  const classes = new Set(state.catalog.classes_connues || []);
  state.declarations.forEach((d) => {
    if (d.classe) classes.add(d.classe);
  });
  $("classesDatalist").innerHTML = Array.from(classes)
    .sort((a, b) => a.localeCompare(b, "fr"))
    .map((c) => `<option value="${escapeHtml(c)}">`)
    .join("");
}

function renderSelectedModules() {
  const container = $("selectedModulesContainer");
  const items = Array.from(state.selectedEcues.values());
  const count = items.length;
  const currentClasse = $("classeInput").value.trim();

  $("selectedCountBadge").textContent = String(count);
  const isCockpit = document.body.classList.contains("mode-cockpit");
  $("btnSubmitDeclarations").textContent = isCockpit ? `🛫 Autorisation de décollage · Transmettre signal (${count} module${count > 1 ? "s" : ""})` : `🚀 Envoyer le signal pour programmation (${count} module${count > 1 ? "s" : ""})`;
  $("btnSubmitDeclarations").disabled = count === 0;

  if (!count) {
    $("duplicateWarningBanner").classList.add("hidden");
    container.innerHTML = `
      <div class="empty-selection">
        <div class="empty-icon">☑</div>
        <p><strong>Aucun module sélectionné</strong></p>
        <p class="muted-small">Cochez un ou plusieurs ECUEs à gauche pour renseigner les intervenants et les envoyer à la programmation.</p>
      </div>
    `;
    return;
  }

  const dupNames = [];

  container.innerHTML = items
    .map((item) => {
      const existing = findExistingDeclarationForClass(currentClasse, item.module);
      if (existing) dupNames.push(`${item.module} (${STATUT_LABELS[existing.statut] || existing.statut})`);
      return `
        <div class="selected-module-card ${existing ? "is-duplicate" : ""}" data-card-key="${escapeHtml(item.key)}">
          <div class="selected-card-head">
            <div>
              <span class="ecue-code">${escapeHtml(item.code_ecue)}</span>
              <span class="selected-card-title">${escapeHtml(item.module)}</span>
              ${existing ? `<div class="cell-sub" style="color:#B45309;">Déjà enregistré pour ${escapeHtml(currentClasse)} : ${escapeHtml(STATUT_LABELS[existing.statut] || existing.statut)}</div>` : ""}
            </div>
            <button class="btn btn-xs btn-danger-soft" type="button" data-remove-key="${escapeHtml(item.key)}">Retirer</button>
          </div>
          <div>
            <div class="form-group">
              <label class="form-label">Intervenant <span class="muted-small">(ex : M. Diouf)</span></label>
              <input class="input input-sm" type="text" list="intervenantsDatalist" data-field="intervenant" data-key="${escapeHtml(item.key)}" value="${escapeHtml(item.intervenant)}" placeholder="Nom de l'enseignant (ou laisser vide)">
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Date début programmation (ouverture)</label>
              <input class="input input-sm" type="date" data-field="date_ouverture" data-key="${escapeHtml(item.key)}" value="${escapeHtml(item.date_ouverture || todayIso())}">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Date de clôture <span class="muted-small">(facultatif)</span></label>
              <input class="input input-sm" type="date" data-field="date_cloture" data-key="${escapeHtml(item.key)}" value="${escapeHtml(item.date_cloture || '')}">
            </div>
          </div>
          <div class="form-group" style="margin-top:6px;margin-bottom:0;">
            <label class="form-label">Note / Observation <span class="muted-small">(facultatif)</span></label>
            <input class="input input-sm" type="text" data-field="observations" data-key="${escapeHtml(item.key)}" value="${escapeHtml(item.observations)}" placeholder="Ex : cours achevé, évaluation demandée">
          </div>
        </div>
      `;
    })
    .join("");

  const warnBanner = $("duplicateWarningBanner");
  if (dupNames.length) {
    warnBanner.classList.remove("hidden");
    warnBanner.innerHTML = `<strong>Attention :</strong> ${dupNames.length} module(s) déjà présent(s) pour la classe <strong>${escapeHtml(currentClasse)}</strong> (${escapeHtml(dupNames.join(", "))}). Cochez « Autoriser si déjà présent » pour confirmer un nouvel envoi.`;
  } else {
    warnBanner.classList.add("hidden");
  }

  container.querySelectorAll("[data-remove-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedEcues.delete(btn.dataset.removeKey);
      renderEcueChecklist();
      renderSelectedModules();
    });
  });

  container.querySelectorAll("input[data-field]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const entry = state.selectedEcues.get(inp.dataset.key);
      if (!entry) return;
      const field = inp.dataset.field;
      entry[field] = inp.value;
    });
  });
}

async function handleSubmitDeclarations() {
  const classe = $("classeInput").value.trim();
  if (!classe) {
    showToast("Veuillez préciser la classe / cohorte.", "error");
    $("classeInput").focus();
    return;
  }
  const items = Array.from(state.selectedEcues.values());
  if (!items.length) return;

  const declarant_nom = $("declarantNom").value.trim() || "Responsable de programme";
  const declarant_email = $("declarantEmail").value.trim();
  localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify({ declarant_nom, declarant_email }));

  const payloadItems = items.map((x) => ({
    niveau: x.niveau,
    programme: x.programme,
    semestre: x.semestre,
    classe,
    code_ecue: x.code_ecue,
    module: x.module,
    intervenant: x.intervenant.trim() || "Enseignant à préciser",
    date_ouverture: x.date_ouverture || $("defaultDateOuverture")?.value || todayIso(),
    date_cloture: x.date_cloture || $("defaultDateCloture")?.value || "",
    date_fin_module: x.date_ouverture || $("defaultDateOuverture")?.value || todayIso(),
    declarant_nom,
    declarant_email,
    observations: x.observations.trim(),
    source: "formulaire_collegue",
  }));

  const force = $("forceDuplicateCheck").checked;
  try {
    const res = await apiCreateDeclarations(payloadItems, force);
    triggerFlightTakeoff();
    const isCockpit = document.body.classList.contains("mode-cockpit");
    const msg = isCockpit
      ? `🛫 Vol autorisé 5/5 : ${res.added || payloadItems.length} module(s) transmis à la Tour de Contrôle Oscar Kakpo !`
      : `${res.added || payloadItems.length} module(s) enregistré(s) dans « À programmer » !`;
    showToast(msg);
    state.selectedEcues.clear();
    $("forceDuplicateCheck").checked = false;
    renderAll();
  } catch (err) {
    if (err.status === 409) {
      showToast("Doublon détecté pour cette classe. Cochez la case ou retirez le module déjà programmé.", "warn");
    } else {
      showToast(err.message || "Erreur lors de l'enregistrement", "error");
    }
  }
}
