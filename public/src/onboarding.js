import { STORAGE_KEYS } from "./config.js";
import { t, getLang, onLanguageChange } from "./i18n.js";
import { coachTopics } from "./coachContent.js";
import { startGuide, initGuide } from "./guide.js";

// Tutorial em três partes:
//   1. Boas-vindas (só na primeira vez): "Conhecer o RunBeat" abre o coach;
//      "Só configurar" vai direto pro guia da configuração.
//   2. Coach em chat: 7 temas (ver coachContent.js), cada um com mensagens
//      que aparecem uma a uma. "Pular tudo" vai pro guia.
//   3. Guia da configuração (ver guide.js): destaques sobre o próprio app.
// Depois, "Tutorial" no rodapé abre a lista de temas pra
// rever só o que quiser.

const LOGO = "img/logo-mark.png";

const el = {
  overlay: document.getElementById("onboarding-overlay"),
  welcome: document.getElementById("coach-welcome"),
  chat: document.getElementById("coach-chat"),
  topics: document.getElementById("coach-topics"),
  howto: document.getElementById("coach-howto"),
  howtoBack: document.getElementById("coach-howto-back"),
  start: document.getElementById("coach-start"),
  setupOnly: document.getElementById("coach-setup-only"),
  topicLabel: document.getElementById("coach-topic-label"),
  progress: document.getElementById("coach-progress"),
  messages: document.getElementById("coach-messages"),
  next: document.getElementById("coach-next"),
  skip: document.getElementById("coach-skip"),
  topicList: document.getElementById("coach-topic-list"),
  topicsClose: document.getElementById("coach-topics-close"),
  topicsAll: document.getElementById("coach-topics-all"),
  helpBtn: document.getElementById("help-btn"),
  settingsModal: document.getElementById("settings-modal"),
  settingsClose: document.getElementById("settings-modal-close"),
  replayTutorialBtn: document.getElementById("nav-tutorial"),
  settingsFirstRow: document.getElementById("settings-spotify-account"),
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Estado do chat: tema atual, quantas mensagens já apareceram e o modo
// ("full" = sequência dos 7 temas; "single" = rever um tema pela lista).
let topicIdx = 0;
let shown = 0;
let mode = "full";
let typingTimer = null;

const topicsNow = () => coachTopics(getLang());

function markSeen() {
  localStorage.setItem(STORAGE_KEYS.onboardingSeen, "1");
}

function showView(view) {
  el.overlay.hidden = false;
  el.welcome.hidden = view !== "welcome";
  el.chat.hidden = view !== "chat";
  el.topics.hidden = view !== "topics";
  el.howto.hidden = view !== "howto";
}

function closeOverlay() {
  clearTimeout(typingTimer);
  el.overlay.hidden = true;
}

// --- Mensagens ---

const ICONS = {
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  phone: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M11 17h2"/>',
  next: '<path d="M5 4l10 8-10 8z"/><path d="M19 5v14"/>',
};

function bubbleHtml(msg) {
  switch (msg.t) {
    case "clock":
      return `<span class="coach-card-caption">${msg.caption}</span>
        <div class="coach-clock">
          <div><span class="coach-clock-num">164</span><span class="coach-clock-label">${msg.spm}</span></div>
          <span class="coach-clock-eq">=</span>
          <div><span class="coach-clock-num coach-hl">164</span><span class="coach-clock-label">${msg.bpm}</span></div>
        </div>`;
    case "ratio":
      return `<div class="coach-ratio">
          <div><span class="coach-ratio-big">1:1</span><span class="coach-ratio-text">${msg.one}</span><b>80 BPM</b></div>
          <div><span class="coach-ratio-big">1:2</span><span class="coach-ratio-text">${msg.two}</span><b>160 BPM</b></div>
        </div>`;
    case "steps":
      return `<ol class="coach-steps">${msg.items.map((item, i) => `<li><span class="coach-step-num">${i + 1}</span><span>${item}</span></li>`).join("")}</ol>`;
    case "pacer":
      return `<div class="coach-pacer"><span>${msg.label}</span><span class="coach-switch" aria-hidden="true"></span></div>
        <div class="coach-pulse"><i></i><i class="dim"></i><i></i><i class="dim"></i><i></i><span>${msg.caption}</span></div>`;
    case "bonus":
      return `<div class="coach-bonus-field">${msg.placeholder}</div>
        <div class="coach-bonus-actions"><span class="coach-bonus-save">${msg.save}</span><span class="coach-bonus-play">${msg.play}</span></div>`;
    case "lock":
      return `<ul class="coach-lock">${msg.items
        .map((item) => `<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[item.icon]}</svg><span>${item.html}</span></li>`)
        .join("")}</ul>`;
    default:
      return msg.html;
  }
}

// Cada mensagem do coach vira uma linha com avatar; o avatar só aparece na
// última mensagem de cada sequência do coach (como num app de chat).
function appendMessage(msg) {
  if (msg.t === "user") {
    const row = document.createElement("div");
    row.className = "coach-msg coach-msg-user";
    row.innerHTML = msg.html;
    el.messages.appendChild(row);
    return;
  }
  const prev = el.messages.lastElementChild;
  if (prev?.classList.contains("coach-row")) prev.classList.add("is-followed");
  const row = document.createElement("div");
  row.className = "coach-row";
  row.innerHTML = `<div class="coach-avatar"><img src="${LOGO}" alt="" /></div>
    <div class="coach-msg coach-msg-coach${msg.t !== "text" ? " coach-msg-card" : ""}${msg.accent ? " is-accent" : ""}">${bubbleHtml(msg)}</div>`;
  el.messages.appendChild(row);
}

function scrollToEnd() {
  el.messages.scrollTop = el.messages.scrollHeight;
}

function typingDelay(msg) {
  if (reducedMotion.matches) return 0;
  const len = (msg.html || "").replace(/<[^>]+>/g, "").length;
  return msg.t === "user" ? 700 : Math.min(450 + len * 14, 1600);
}

function updateFooter() {
  const msgs = topicsNow()[topicIdx].msgs;
  const done = shown >= msgs.length;
  el.next.disabled = !done;
  if (!done) el.next.textContent = "…";
  else if (mode === "single") el.next.textContent = t("coachBackToTopics");
  else el.next.textContent = topicIdx === topicsNow().length - 1 ? t("coachSetupNow") : t("coachNext");
}

function showNextMessage() {
  const msgs = topicsNow()[topicIdx].msgs;
  if (shown >= msgs.length) return;
  appendMessage(msgs[shown]);
  shown++;
  scrollToEnd();
  updateFooter();
  if (shown < msgs.length) typingTimer = setTimeout(showNextMessage, typingDelay(msgs[shown]));
}

// Toque na conversa: mostra o resto do tema de uma vez (pra quem lê rápido).
function revealAll() {
  clearTimeout(typingTimer);
  const msgs = topicsNow()[topicIdx].msgs;
  while (shown < msgs.length) appendMessage(msgs[shown++]);
  scrollToEnd();
  updateFooter();
}

function renderHeader() {
  const topics = topicsNow();
  el.topicLabel.textContent = t("coachTopicLabel", { n: topicIdx + 1, total: topics.length, title: topics[topicIdx].title });
  el.progress.innerHTML = topics.map((_, i) => `<span class="${i <= topicIdx ? "is-done" : ""}"></span>`).join("");
  el.progress.hidden = mode === "single";
  el.skip.textContent = mode === "single" ? t("coachBackToTopics") : t("coachSkipAll");
}

function openTopic(idx, { instant = false } = {}) {
  clearTimeout(typingTimer);
  topicIdx = idx;
  shown = 0;
  el.messages.innerHTML = "";
  showView("chat");
  renderHeader();
  if (instant) revealAll();
  else typingTimer = setTimeout(showNextMessage, reducedMotion.matches ? 0 : 250);
  updateFooter();
}

function startCoach() {
  mode = "full";
  openTopic(0);
}

function goToSetup() {
  markSeen();
  closeOverlay();
  startGuide();
}

function onNext() {
  if (el.next.disabled) return;
  if (mode === "single") {
    showTopicList();
    return;
  }
  if (topicIdx < topicsNow().length - 1) openTopic(topicIdx + 1);
  else goToSetup();
}

// --- Lista de temas (rever) ---

function showTopicList() {
  clearTimeout(typingTimer);
  el.topicList.innerHTML = "";
  topicsNow().forEach((topic, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "coach-topic-row";
    btn.innerHTML = `<span class="coach-step-num">${i + 1}</span><span>${topic.title}</span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
    btn.addEventListener("click", () => {
      mode = "single";
      openTopic(i);
    });
    el.topicList.appendChild(btn);
  });
  showView("topics");
}

// --- "Mais" (rodapé) e Tutorial ---

function openSettings() {
  el.settingsModal.hidden = false;
  el.settingsFirstRow.focus({ preventScroll: true });
}

function closeSettings() {
  el.settingsModal.hidden = true;
}

function initSettings() {
  el.helpBtn.addEventListener("click", openSettings);
  el.settingsClose.addEventListener("click", () => {
    closeSettings();
    el.helpBtn.focus({ preventScroll: true });
  });
  el.settingsModal.addEventListener("click", (event) => {
    if (event.target === el.settingsModal) closeSettings();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !el.settingsModal.hidden) closeSettings();
  });
  el.replayTutorialBtn.addEventListener("click", () => {
    closeSettings();
    showTopicList();
  });
}

export function initOnboarding() {
  el.start.addEventListener("click", () => {
    markSeen();
    startCoach();
  });
  el.setupOnly.addEventListener("click", goToSetup);
  el.next.addEventListener("click", onNext);
  el.skip.addEventListener("click", () => {
    if (mode === "single") showTopicList();
    else goToSetup();
  });
  // "Cole o link" (tema Faixa bônus) abre o passo a passo de como pegar o
  // link no Spotify; "Voltar à conversa" volta pro tema como estava.
  el.messages.addEventListener("click", (event) => {
    if (event.target.closest('[data-action="bonus-howto"]')) {
      revealAll();
      showView("howto");
      el.howto.querySelector(".coach-howto-list").scrollTop = 0;
      return;
    }
    revealAll();
  });
  el.howtoBack.addEventListener("click", () => showView("chat"));
  el.topicsClose.addEventListener("click", closeOverlay);
  el.topicsAll.addEventListener("click", startCoach);
  initSettings();
  initGuide();

  if (!localStorage.getItem(STORAGE_KEYS.onboardingSeen)) showView("welcome");

  // Troca de idioma com o chat aberto: refaz o tema atual já completo no
  // idioma novo (o texto estático usa data-i18n e já se atualiza sozinho).
  onLanguageChange(() => {
    if (!el.chat.hidden) openTopic(topicIdx, { instant: true });
    else if (!el.topics.hidden) showTopicList();
  });
}
