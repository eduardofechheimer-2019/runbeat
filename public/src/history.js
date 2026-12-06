// Histórico de corridas (Fase 1: tudo no próprio aparelho, sem servidor).
//
// 1. Gravação: enquanto a corrida roda, junta tempo ativo (sem as pausas),
//    distância pelo GPS, SPM/BPM médios e o maior SPM (com a música, a
//    playlist e o gênero daquele momento). Ver sessionStart/… abaixo.
// 2. "Terminar corrida" (app.js) chama sessionFinish(): o registro é salvo
//    no localStorage e aparece a tela "Corrida concluída".
// 3. Dashboard (rodapé → Histórico): abas Dia / Semana / Mês, com
//    "Suas corridas", "Highlights pessoais" e o convite da rede RunBeat
//    (Fase 2). Semanas e meses formam uma janela móvel de 12 meses: na
//    virada do ano a Sem 1 nova entra no lugar da Sem 1 do ano anterior.
//
// Limite do iPhone: com a tela bloqueada o app web não recebe GPS nem o
// sensor de passos — esses trechos entram em linha reta (GPS) ou ficam de
// fora (SPM).

import { t, getLang, onLanguageChange } from "./i18n.js";
import { renderNetwork } from "./network.js";

const KEY = "runbeat_run_history";
const MAX_RUNS = 2000;
const SAMPLE_MS = 2000;
const GPS_MAX_ACCURACY_M = 35;
const GPS_MIN_STEP_M = 4;
const GPS_MAX_SPEED_MS = 8; // ~29 km/h: acima disso é salto do GPS
const MIN_SAVED_MS = 10000;

// ---------------------------------------------------------------------------
// Gravação da corrida

let session = null;

function now() {
  return Date.now();
}

function activeMsOf(s) {
  return s.activeMs + (s.segStart != null ? now() - s.segStart : 0);
}

function haversine(a, b) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function onPosition(pos) {
  const s = session;
  if (!s) return;
  s.gpsOk = true;
  if (s.segStart == null) {
    s.lastPos = null; // pausado: não soma o deslocamento da pausa
    return;
  }
  const { latitude, longitude, accuracy } = pos.coords;
  if (accuracy > GPS_MAX_ACCURACY_M) return;
  const point = { lat: latitude, lon: longitude, ts: pos.timestamp || now() };
  if (!s.lastPos) {
    s.lastPos = point;
    return;
  }
  const d = haversine(s.lastPos, point);
  if (d < GPS_MIN_STEP_M) return; // ruído parado: espera acumular
  const dt = (point.ts - s.lastPos.ts) / 1000;
  if (dt > 0 && d / dt > GPS_MAX_SPEED_MS) {
    s.lastPos = point; // salto do GPS: recomeça daqui sem somar
    return;
  }
  s.distanceM += d;
  s.lastPos = point;
}

function onPositionError(err) {
  if (session && err.code === err.PERMISSION_DENIED) session.gpsDenied = true;
}

function sample() {
  const s = session;
  if (!s || s.segStart == null) {
    if (s) s.lastSampleAt = null;
    return;
  }
  const t0 = now();
  // Peso pelo tempo desde a última amostra (até 5 s — um intervalo maior é
  // tela bloqueada, sem medição de verdade).
  const dt = s.lastSampleAt ? Math.min(t0 - s.lastSampleAt, 5000) : SAMPLE_MS;
  s.lastSampleAt = t0;
  const spm = s.getSpm();
  if (spm > 0) {
    s.spmSum += spm * dt;
    s.spmW += dt;
    if (spm > s.maxSpm) {
      s.maxSpm = spm;
      s.maxInfo = { ...s.track, at: t0 };
    }
  }
  if (s.bpm > 0) {
    s.bpmSum += s.bpm * dt;
    s.bpmW += dt;
  }
}

export function sessionStart({ getSpm }) {
  sessionDiscard();
  session = {
    startedAt: now(),
    activeMs: 0,
    segStart: now(),
    distanceM: 0,
    lastPos: null,
    gpsOk: false,
    gpsDenied: false,
    watchId: null,
    spmSum: 0,
    spmW: 0,
    bpmSum: 0,
    bpmW: 0,
    bpm: 0,
    maxSpm: 0,
    maxInfo: null,
    track: null,
    lastSampleAt: null,
    getSpm,
    timer: setInterval(sample, SAMPLE_MS),
  };
  if ("geolocation" in navigator) {
    session.watchId = navigator.geolocation.watchPosition(onPosition, onPositionError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 30000,
    });
  } else {
    session.gpsDenied = true;
  }
}

export function sessionPause() {
  const s = session;
  if (!s || s.segStart == null) return;
  sample();
  s.activeMs += now() - s.segStart;
  s.segStart = null;
  s.lastPos = null;
}

export function sessionResume() {
  const s = session;
  if (!s || s.segStart != null) return;
  s.segStart = now();
  s.lastSampleAt = null;
}

// Faixa tocando agora: { track: "Nome — Artista", playlist, genre }.
export function sessionSetTrack(info) {
  if (session) session.track = info;
}

export function sessionSetBpm(bpm) {
  if (session) session.bpm = bpm || 0;
}

export function sessionActive() {
  return !!session;
}

function stopSession() {
  const s = session;
  if (!s) return;
  clearInterval(s.timer);
  if (s.watchId != null) navigator.geolocation.clearWatch(s.watchId);
  session = null;
}

export function sessionDiscard() {
  stopSession();
}

// Encerra e devolve o registro da corrida (salvo, se durou o mínimo).
export function sessionFinish() {
  const s = session;
  if (!s) return null;
  sample();
  const durationMs = activeMsOf(s);
  const record = {
    id: s.startedAt,
    start: s.startedAt,
    durationMs,
    distanceM: s.gpsOk && !s.gpsDenied ? Math.round(s.distanceM) : null,
    avgSpm: s.spmW ? Math.round(s.spmSum / s.spmW) : null,
    avgBpm: s.bpmW ? Math.round(s.bpmSum / s.bpmW) : null,
    maxSpm: s.maxSpm || null,
    maxInfo: s.maxInfo,
    gpsDenied: s.gpsDenied,
  };
  stopSession();
  if (durationMs >= MIN_SAVED_MS) saveRun(record);
  return record;
}

// ---------------------------------------------------------------------------
// Armazenamento

function loadRuns() {
  try {
    const runs = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(runs) ? runs : [];
  } catch {
    return [];
  }
}

function saveRun(record) {
  const runs = loadRuns().filter((r) => r.id !== record.id);
  runs.push(record);
  runs.sort((a, b) => b.start - a.start);
  try {
    localStorage.setItem(KEY, JSON.stringify(runs.slice(0, MAX_RUNS)));
  } catch (err) {
    console.warn("Falha ao salvar o histórico:", err.message);
  }
}

// ---------------------------------------------------------------------------
// Formatação

const locale = () => (getLang() === "en" ? "en-US" : "pt-BR");

function fmtDate(ms) {
  return new Date(ms).toLocaleDateString(locale(), { day: "2-digit", month: "2-digit", year: "numeric" });
}

function fmtTime(ms) {
  return new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", hour12: false });
}

function fmtDuration(ms) {
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? h + ":" : ""}${mm}:${String(s).padStart(2, "0")}`;
}

function fmtKm(m) {
  if (m == null) return "—";
  return `${(m / 1000).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`;
}

// Pace = tempo por km (min:seg /km). Sem distância suficiente, "—".
function paceOf(durationMs, distanceM) {
  if (!distanceM || distanceM < 50) return null;
  return durationMs / 1000 / (distanceM / 1000);
}

function fmtPace(secPerKm) {
  if (!secPerKm || !isFinite(secPerKm)) return "—";
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")} /km`;
}

const num = (v) => (v == null ? "—" : String(v));

function esc(text) {
  return String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

// ---------------------------------------------------------------------------
// Períodos (semana ISO, segunda a domingo; mês do calendário)

function isoWeek(ms) {
  const d = new Date(ms);
  const day = (d.getDay() + 6) % 7; // segunda = 0
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
  const thursday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 3);
  const firstThursday = new Date(thursday.getFullYear(), 0, 4);
  const firstMonday = new Date(firstThursday.getFullYear(), 0, 4 - ((firstThursday.getDay() + 6) % 7));
  const week = 1 + Math.round((monday - firstMonday) / (7 * 86400000));
  return { key: `${thursday.getFullYear()}-W${week}`, week, monday };
}

function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function monthKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}`;
}

// Janela móvel de 12 meses: a mesma semana/mês do ano anterior sai quando
// a do ano novo entra.
function inWindow(ms, mode) {
  const nowD = new Date();
  if (mode === "week") {
    const start = isoWeek(nowD.getTime()).monday;
    start.setDate(start.getDate() - 7 * 51);
    return ms >= start.getTime();
  }
  if (mode === "month") {
    const start = new Date(nowD.getFullYear(), nowD.getMonth() - 11, 1);
    return ms >= start.getTime();
  }
  return true;
}

function periodLabel(ms, mode) {
  if (mode === "week") {
    const { week, monday } = isoWeek(ms);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    const short = (d) => d.toLocaleDateString(locale(), { day: "2-digit", month: "2-digit" });
    return { main: t("histWeekLabel", { n: week }), sub: `${short(monday)}–${short(sunday)}` };
  }
  if (mode === "month") {
    const d = new Date(ms);
    const name = d.toLocaleDateString(locale(), { month: "short" }).replace(".", "");
    return { main: name.charAt(0).toUpperCase() + name.slice(1), sub: String(d.getFullYear()) };
  }
  return { main: fmtDate(ms), sub: fmtTime(ms) };
}

function groupRuns(runs, mode) {
  if (mode === "day") return runs.map((r) => ({ key: r.id, start: r.start, runs: [r] }));
  const keyOf = mode === "week" ? (ms) => isoWeek(ms).key : monthKey;
  const groups = new Map();
  for (const r of runs) {
    if (!inWindow(r.start, mode)) continue;
    const k = keyOf(r.start);
    if (!groups.has(k)) groups.set(k, { key: k, start: r.start, runs: [] });
    groups.get(k).runs.push(r);
  }
  return [...groups.values()];
}

function summarize(runs) {
  let dur = 0;
  let durWithDist = 0;
  let dist = 0;
  let hasDist = false;
  let spm = 0;
  let spmW = 0;
  let bpm = 0;
  let bpmW = 0;
  for (const r of runs) {
    dur += r.durationMs;
    if (r.distanceM != null) {
      hasDist = true;
      dist += r.distanceM;
      durWithDist += r.durationMs;
    }
    if (r.avgSpm) {
      spm += r.avgSpm * r.durationMs;
      spmW += r.durationMs;
    }
    if (r.avgBpm) {
      bpm += r.avgBpm * r.durationMs;
      bpmW += r.durationMs;
    }
  }
  return {
    durationMs: dur,
    distanceM: hasDist ? dist : null,
    avgSpm: spmW ? Math.round(spm / spmW) : null,
    avgBpm: bpmW ? Math.round(bpm / bpmW) : null,
    pace: hasDist ? paceOf(durWithDist, dist) : null,
  };
}

// ---------------------------------------------------------------------------
// Telas

const el = {
  summary: document.getElementById("run-summary-view"),
  summaryBack: document.getElementById("run-summary-back"),
  summaryBody: document.getElementById("run-summary-body"),
  history: document.getElementById("history-view"),
  historyBack: document.getElementById("history-back"),
  tabs: document.querySelectorAll(".history-tab"),
  runsBody: document.getElementById("history-runs"),
  highlights: document.getElementById("history-highlights"),
  hero: document.getElementById("history-hero"),
  navHistory: document.getElementById("nav-history"),
};

let mode = "day";
let lastSummary = null;

function statTile(label, value, extra = "") {
  return `<div class="run-stat${extra}"><span class="run-stat-label">${label}</span><span class="run-stat-value">${value}</span></div>`;
}

function renderSummary(rec) {
  const pace = paceOf(rec.durationMs, rec.distanceM);
  const info = rec.maxInfo;
  el.summaryBody.innerHTML = `
    <p class="run-summary-date">${fmtDate(rec.start)} · ${fmtTime(rec.start)}</p>
    <div class="run-stats">
      ${statTile(t("histDuration"), fmtDuration(rec.durationMs), " is-hero")}
      ${statTile(t("histDistance"), fmtKm(rec.distanceM))}
      ${statTile(t("histPace"), fmtPace(pace))}
      ${statTile(t("histAvgSpm"), num(rec.avgSpm))}
      ${statTile(t("histAvgBpm"), num(rec.avgBpm))}
    </div>
    ${
      rec.maxSpm
        ? `<div class="run-highlight">
            <span class="run-stat-label">${t("histMaxSpmRun")}</span>
            <span class="run-highlight-value">${rec.maxSpm} <small>SPM</small></span>
            ${info?.track ? `<span class="run-highlight-track">${esc(info.track)}</span>` : ""}
            ${info?.playlist || info?.genre ? `<span class="run-highlight-meta">${esc(info.playlist || "")}${info.playlist && info.genre ? " · " : ""}${esc(info.genre || "")}</span>` : ""}
          </div>`
        : ""
    }
    ${rec.gpsDenied ? `<p class="run-summary-note">${t("histNoGps")}</p>` : ""}
    ${rec.durationMs < MIN_SAVED_MS ? `<p class="run-summary-note">${t("histTooShort")}</p>` : ""}`;
}

const PREVIEW = 3; // itens visíveis antes do "Ver mais"
let expanded = { runs: false, hl: false };

function runsCount(n) {
  return n === 1 ? t("histOneRun") : t("histRunsCount", { n });
}

function moreButton(section, total) {
  if (total <= PREVIEW) return "";
  return `<button type="button" class="history-more" data-more="${section}">${expanded[section] ? t("histLess") : t("histMore")}</button>`;
}

function metric(label, value) {
  return `<div class="run-card-metric"><small>${label}</small><b>${value}</b></div>`;
}

// Resumo do período atual (hoje / esta semana / este mês) no topo.
function renderHero(runs) {
  const nowMs = Date.now();
  const keyOf = mode === "week" ? (ms) => isoWeek(ms).key : mode === "month" ? monthKey : dayKey;
  const current = runs.filter((r) => keyOf(r.start) === keyOf(nowMs));
  const sum = summarize(current);
  let label;
  if (mode === "week") {
    const p = periodLabel(nowMs, "week");
    label = `${t("histHeroWeek")} · ${p.main} (${p.sub})`;
  } else if (mode === "month") {
    const p = periodLabel(nowMs, "month");
    label = `${t("histHeroMonth")} · ${p.main} ${p.sub}`;
  } else {
    label = `${t("histHeroToday")} · ${fmtDate(nowMs)}`;
  }
  const km = ((sum.distanceM || 0) / 1000).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  el.hero.innerHTML = `
    <span class="history-hero-label">${label}</span>
    <div class="history-hero-big"><b>${km}</b><span>km · ${runsCount(current.length)}</span></div>
    <div class="history-hero-kpis">
      ${metric(t("histAvgPace"), fmtPace(sum.pace))}
      ${metric(t("histDurationShort"), current.length ? fmtDuration(sum.durationMs) : "—")}
      ${metric(t("histAvgSpm"), num(sum.avgSpm))}
    </div>`;
}

function renderRuns(runs) {
  const groups = groupRuns(runs, mode);
  if (!groups.length) {
    el.runsBody.innerHTML = `<p class="history-empty">${t("histEmpty")}</p>`;
    return;
  }
  const shown = expanded.runs ? groups : groups.slice(0, PREVIEW);
  const cards = shown
    .map((g) => {
      const sum = summarize(g.runs);
      const label = periodLabel(g.start, mode);
      const sub = mode === "day" ? label.sub : `${label.sub} · ${runsCount(g.runs.length)}`;
      const pace = fmtPace(sum.pace).replace(" /km", "");
      return `<div class="run-card">
        <div class="run-card-head">
          <span class="run-card-title">${label.main}<small>${sub}</small></span>
          <span class="run-card-pace">${pace}${sum.pace ? "<small>/km</small>" : ""}</span>
        </div>
        <div class="run-card-metrics">
          ${metric(t("histDistanceShort"), fmtKm(sum.distanceM))}
          ${metric(t("histDurationShort"), fmtDuration(sum.durationMs))}
          ${metric("SPM", num(sum.avgSpm))}
          ${metric("BPM", num(sum.avgBpm))}
        </div>
      </div>`;
    })
    .join("");
  el.runsBody.innerHTML = cards + moreButton("runs", groups.length);
}

function renderHighlights(runs) {
  let groups;
  if (mode === "day") {
    const map = new Map();
    for (const r of runs) {
      const k = dayKey(r.start);
      if (!map.has(k)) map.set(k, { start: r.start, runs: [] });
      map.get(k).runs.push(r);
    }
    groups = [...map.values()];
  } else {
    groups = groupRuns(runs, mode);
  }
  const items = groups
    .map((g) => {
      const best = g.runs.filter((r) => r.maxSpm).sort((a, b) => b.maxSpm - a.maxSpm)[0];
      if (!best) return "";
      const info = best.maxInfo || {};
      const tag =
        mode === "day"
          ? new Date(best.start).toLocaleDateString(locale(), { day: "2-digit", month: "2-digit" })
          : periodLabel(g.start, mode).main;
      const meta = [info.playlist, info.genre, new Date(best.start).toLocaleDateString(locale(), { day: "2-digit", month: "2-digit" })]
        .filter(Boolean)
        .map(esc)
        .join(" · ");
      return `<div class="hl-item">
        <span class="hl-num">${best.maxSpm}<small>${esc(tag)}</small></span>
        <span class="hl-text"><b>${esc(info.track || "—")}</b><span>${meta}</span></span>
      </div>`;
    })
    .filter(Boolean);
  if (!items.length) {
    el.highlights.innerHTML = `<p class="history-empty">${t("histEmpty")}</p>`;
    return;
  }
  el.highlights.innerHTML = (expanded.hl ? items : items.slice(0, PREVIEW)).join("") + moreButton("hl", items.length);
}

function renderHistory() {
  const runs = loadRuns();
  for (const tab of el.tabs) tab.classList.toggle("is-active", tab.dataset.mode === mode);
  renderHero(runs);
  renderRuns(runs);
  renderHighlights(runs);
}

function setNavActive(on) {
  el.navHistory.classList.toggle("is-active", on);
}

export function closeViews() {
  el.summary.hidden = true;
  el.history.hidden = true;
  setNavActive(false);
}

export function openHistory() {
  el.summary.hidden = true;
  renderHistory();
  renderNetwork(mode);
  el.history.hidden = false;
  el.history.scrollTop = 0;
  setNavActive(true);
}

export function showRunSummary(record) {
  lastSummary = record;
  el.history.hidden = true;
  renderSummary(record);
  el.summary.hidden = false;
  el.summary.scrollTop = 0;
  setNavActive(false);
}

export function initHistory() {
  el.summaryBack.addEventListener("click", openHistory);
  el.historyBack.addEventListener("click", closeViews);
  for (const tab of el.tabs) {
    tab.addEventListener("click", () => {
      mode = tab.dataset.mode;
      expanded = { runs: false, hl: false };
      renderHistory();
      renderNetwork(mode);
    });
  }
  // "Ver mais" / "Ver menos" de cada seção.
  el.history.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-more]");
    if (!btn) return;
    expanded[btn.dataset.more] = !expanded[btn.dataset.more];
    renderHistory();
  });
  onLanguageChange(() => {
    if (!el.history.hidden) {
      renderHistory();
      renderNetwork(mode);
    }
    if (!el.summary.hidden && lastSummary) renderSummary(lastSummary);
  });
}
