/* CESAG Évaluations 26-27 — Habillage facultatif : météo Dakar et mode Cockpit.
   Fichier chargé en script classique : les déclarations de premier niveau sont
   partagées entre les fichiers de js/app/ (ordre de chargement dans index.html). */
"use strict";

function initDakarWeather() {
  const text = $("weatherText");
  const icon = $("weatherIcon");
  if (!text) return;
  fetch("https://api.open-meteo.com/v1/forecast?latitude=14.6928&longitude=-17.4467&current_weather=true")
    .then((r) => r.json())
    .then((data) => {
      if (data && data.current_weather) {
        const temp = Math.round(data.current_weather.temperature);
        const code = data.current_weather.weathercode;
        let ic = "☀️";
        if (code >= 1 && code <= 3) ic = "🌤️";
        else if (code >= 45 && code <= 48) ic = "🌫️";
        else if (code >= 51 && code <= 67) ic = "🌧️";
        else if (code >= 80) ic = "🌦️";
        if (icon) icon.textContent = ic;
        text.setAttribute("data-temp", String(temp));
        const isCockpit = document.body.classList.contains("mode-cockpit");
        text.textContent = isCockpit ? `GOBD / DSS · ${temp}°C · CAVOK` : `Dakar ${temp}°C`;
      }
    })
    .catch(() => {
      text.setAttribute("data-temp", "28");
      const isCockpit = document.body.classList.contains("mode-cockpit");
      text.textContent = isCockpit ? "GOBD / DSS · 28°C · CAVOK" : "Dakar 28°C";
    });
}

function playCabinChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") ctx.resume();
    const now = ctx.currentTime;
    
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(587.33, now);
    gain1.gain.setValueAtTime(0.16, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.45);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(440.0, now + 0.20);
    gain2.gain.setValueAtTime(0.14, now + 0.20);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.20);
    osc2.stop(now + 0.75);
  } catch (_e) {}
}

function triggerFlightTakeoff() {
  playCabinChime();
  const plane = $("flightTakeoffAnim");
  if (plane) {
    plane.classList.remove("flying");
    void plane.offsetWidth;
    plane.classList.add("flying");
    setTimeout(() => plane.classList.remove("flying"), 2500);
  }
}

function updateWeatherAviation(cockpitActive) {
  const text = $("weatherText");
  if (!text) return;
  const rawTemp = text.getAttribute("data-temp") || "28";
  if (cockpitActive) {
    text.textContent = `GOBD / DSS · ${rawTemp}°C · CAVOK`;
  } else {
    text.textContent = `Dakar ${rawTemp}°C`;
  }
}

function initCockpitMode() {
  const btn = $("btnToggleCockpit");
  if (!btn) return;
  const isCockpit = localStorage.getItem("CESAG_COCKPIT_MODE") === "true";
  if (isCockpit) {
    document.body.classList.add("mode-cockpit");
    btn.classList.add("active");
    const label = btn.querySelector("span:last-child");
    if (label) label.textContent = "✈️ Cockpit ON";
  }

  btn.addEventListener("click", () => {
    const active = document.body.classList.toggle("mode-cockpit");
    btn.classList.toggle("active", active);
    const label = btn.querySelector("span:last-child");
    if (label) label.textContent = active ? "✈️ Cockpit ON" : "✈️ Cockpit";
    localStorage.setItem("CESAG_COCKPIT_MODE", active ? "true" : "false");
    triggerFlightTakeoff();
    updateWeatherAviation(active);
    if (active) {
      showToast("🛫 Tour de Contrôle CESAG : Mode Cockpit activé · Contact radio 5/5 avec Oscar Kakpo !");
    } else {
      showToast("Retour au mode standard.");
    }
    renderSelectedModules();
  });
}
