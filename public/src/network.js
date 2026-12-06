// Rede RunBeat (Fase 2), lado do app: cadastro (só o nome), envio das
// corridas e ranking de pace no Histórico. A API fica em
// netlify/functions/network.mjs; a identidade é a conta do Spotify já
// logada (o app manda o token, o servidor confere no Spotify).
//
// Corridas: só entram as terminadas depois do cadastro (mais as dos
// últimos 35 dias, enviadas na hora do cadastro). Se o envio falhar (sem
// internet), fica numa fila e vai na próxima vez que o Histórico abrir.

import { t, getLang } from "./i18n.js";
import { getValidAccessToken } from "./spotifyAuth.js";

const PROFILE_KEY = "runbeat_network_profile";
const PENDING_KEY = "runbeat_network_pending";
const HISTORY_KEY = "runbeat_run_history";
const REOPEN_KEY = "runbeat_reopen_history";
const BACKFILL_DAYS = 35;

const el = {
  section: document.getElementById("network-section"),
  modal: document.getElementById("network-modal"),
  form: document.getElementById("network-form"),
  name: document.getElementById("network-name"),
  submit: document.getElementById("network-submit"),
  cancel: document.getElementById("network-cancel"),
  error: document.getElementById("network-error"),
};

let profile = readJson(PROFILE_KEY, null);
let lastRows = null;
let lastMode = "day";
let loading = false;

function readJson(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sem armazenamento: segue sem cache */
  }
}

async function api(path, { method = "GET", body } = {}) {
  const token = await getValidAccessToken();
  if (!token) throw new Error("no_token");
  const res = await fetch(`/api/network/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `http_${res.status}`);
  return data;
}

function setProfile(p) {
  profile = p;
  writeJson(PROFILE_KEY, p);
}

// --- Envio das corridas ---

function toNetworkRun(r) {
  return { start: r.start, durationMs: r.durationMs, distanceM: r.distanceM, avgSpm: r.avgSpm };
}

async function flushPending() {
  const pending = readJson(PENDING_KEY, []);
  if (!profile || !pending.length) return;
  try {
    await api("runs", { method: "POST", body: { runs: pending } });
    writeJson(PENDING_KEY, []);
  } catch (err) {
    console.warn("Rede RunBeat: envio das corridas adiado:", err.message);
  }
}

// Chamado quando uma corrida termina (ver endRun em app.js).
export function networkRunFinished(record) {
  if (!profile || !record || record.distanceM == null || record.durationMs < 60000) return;
  const pending = readJson(PENDING_KEY, []);
  pending.push(toNetworkRun(record));
  writeJson(PENDING_KEY, pending.slice(-100));
  flushPending();
}

// --- Ranking ---

const locale = () => (getLang() === "en" ? "en-US" : "pt-BR");

// Início/fim do período atual no fuso do aparelho.
function periodRange(mode) {
  const d = new Date();
  let from;
  let to;
  if (mode === "week") {
    const day = (d.getDay() + 6) % 7;
    from = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
    to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7);
  } else if (mode === "month") {
    from = new Date(d.getFullYear(), d.getMonth(), 1);
    to = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  } else {
    from = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  }
  return { from: from.getTime(), to: to.getTime() };
}

function fmtPace(sec) {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function fmtKm(m) {
  return `${(m / 1000).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`;
}

function esc(text) {
  return String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function renderInvite() {
  el.section.innerHTML = `
    <div class="network-invite">
      <div>
        <p class="network-invite-title">${t("histNetworkShort")}</p>
        <p class="network-invite-text">${t("netInviteText")}</p>
      </div>
      <button type="button" class="network-join-btn" data-net="join">${t("netJoin")}</button>
    </div>`;
}

function renderRanking() {
  const title = `<h3 class="history-section-title"><span>${t("histNetwork")}</span><span class="history-section-tag">${t(`netPeriod_${lastMode}`)}</span></h3>`;
  let body;
  if (loading && !lastRows) body = `<p class="history-empty">${t("netLoading")}</p>`;
  else if (lastRows === "error") body = `<p class="history-empty">${t("netError")}</p>`;
  else if (!lastRows?.length) body = `<p class="history-empty">${t("netEmpty")}</p>`;
  else {
    body = lastRows
      .map((row) => {
        const me = row.id === profile?.id;
        const date = new Date(row.start).toLocaleDateString(locale(), { day: "2-digit", month: "2-digit" });
        return `<div class="rank-row${me ? " is-me" : ""}">
          <span class="rank-pos">${row.rank}</span>
          <span class="rank-name"><b>${esc(row.name)}${me ? ` <small>${t("netYou")}</small>` : ""}</b><span>${date} · ${fmtKm(row.distanceM)}${row.avgSpm ? ` · ${row.avgSpm} SPM` : ""}</span></span>
          <span class="rank-pace">${fmtPace(row.pace)}<small>/km</small></span>
        </div>`;
      })
      .join("");
  }
  el.section.innerHTML = `${title}<div class="history-list">${body}</div>
    <p class="network-footer">${t("netMemberAs", { name: `<b>${esc(profile.name)}</b>` })} · <button type="button" class="network-leave" data-net="leave">${t("netLeave")}</button></p>`;
}

function render() {
  if (!el.section) return;
  if (!profile) renderInvite();
  else renderRanking();
}

async function loadRanking() {
  if (!profile) return;
  loading = true;
  render();
  try {
    const { from, to } = periodRange(lastMode);
    const { rows } = await api(`ranking?from=${from}&to=${to}`);
    lastRows = rows;
  } catch (err) {
    console.warn("Rede RunBeat: ranking indisponível:", err.message);
    lastRows = "error";
  } finally {
    loading = false;
    render();
  }
}

// Chamado pelo Histórico sempre que ele abre ou troca de aba.
export async function renderNetwork(mode) {
  if (mode !== lastMode) lastRows = null;
  lastMode = mode;
  render();
  if (!profile) return;
  await flushPending();
  loadRanking();
}

// Confere no servidor se o cadastro ainda existe (ex. saiu da rede em outro
// aparelho) — sem bloquear a tela.
async function refreshProfile() {
  try {
    const { profile: p } = await api("me");
    setProfile(p);
    render();
  } catch {
    /* offline: fica com o que estava salvo */
  }
}

// --- Cadastro ---

function openModal() {
  el.error.hidden = true;
  el.name.value = "";
  el.modal.hidden = false;
  el.name.focus();
}

function closeModal() {
  el.modal.hidden = true;
}

async function submitForm(event) {
  event.preventDefault();
  el.submit.disabled = true;
  el.error.hidden = true;
  try {
    const { profile: p } = await api("register", { method: "POST", body: { name: el.name.value } });
    setProfile(p);
    // Corridas recentes já salvas no aparelho entram no ranking.
    const since = Date.now() - BACKFILL_DAYS * 86400000;
    const recent = readJson(HISTORY_KEY, []).filter((r) => r.start >= since && r.distanceM != null && r.durationMs >= 60000);
    writeJson(PENDING_KEY, [...readJson(PENDING_KEY, []), ...recent.map(toNetworkRun)].slice(-100));
    await flushPending();
    closeModal();
    // No iPhone, chacoalhar o aparelho oferece "Desfazer digitação" enquanto
    // o nome digitado estiver no histórico de edição da página — e correndo
    // o celular chacoalha o tempo todo. Recarregar limpa esse histórico
    // (fora da corrida; o Histórico reabre sozinho).
    if (document.documentElement.dataset.playerState !== "running") {
      sessionStorage.setItem(REOPEN_KEY, "1");
      location.reload();
      return;
    }
    renderNetwork(lastMode);
  } catch (err) {
    el.error.textContent = err.message === "invalid_name" ? t("netNameInvalid") : t("netError");
    el.error.hidden = false;
  } finally {
    el.submit.disabled = false;
  }
}

async function leave() {
  if (!window.confirm(t("netLeaveConfirm"))) return;
  try {
    await api("me", { method: "DELETE" });
    setProfile(null);
    writeJson(PENDING_KEY, []);
    lastRows = null;
    render();
  } catch {
    window.alert(t("netError"));
  }
}

// true = o Histórico deve reabrir sozinho (depois do recarregamento do
// cadastro).
export function consumeReopenHistory() {
  const flag = sessionStorage.getItem(REOPEN_KEY);
  sessionStorage.removeItem(REOPEN_KEY);
  return flag === "1";
}

export function initNetwork() {
  if (!el.section) return;
  el.section.addEventListener("click", (event) => {
    const action = event.target.closest("[data-net]")?.dataset.net;
    if (action === "join") openModal();
    if (action === "leave") leave();
  });
  el.form.addEventListener("submit", submitForm);
  el.cancel.addEventListener("click", closeModal);
  el.modal.addEventListener("click", (event) => {
    if (event.target === el.modal) closeModal();
  });
  if (profile) refreshProfile();
}
