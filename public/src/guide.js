import { t, onLanguageChange } from "./i18n.js";

// Guia da configuração: um anel destaca no próprio app o passo da vez
// (Conectar → Playlists → Ritmo → Spotify Sync → Play) e um balão do coach
// explica o que fazer. Não bloqueia nada: os toques passam direto pro app.
// O passo da vez é lido do próprio app (cartão ativo e estado do player),
// então o guia acompanha sozinho, inclusive depois do login no Spotify
// (que recarrega a página — por isso o guia ativo fica salvo).

const ACTIVE_KEY = "runbeat_guide_active";
const RING_PAD = 8;
const GAP = 14;

const el = {
  layer: document.getElementById("guide-layer"),
  ring: document.getElementById("guide-ring"),
  balloon: document.getElementById("guide-balloon"),
  stepLabel: document.getElementById("guide-step-label"),
  text: document.getElementById("guide-text"),
  exit: document.getElementById("guide-exit"),
  cards: {
    connect: document.getElementById("card-connect"),
    library: document.getElementById("card-library"),
    pace: document.getElementById("card-pace"),
    run: document.getElementById("card-run"),
  },
  warmupBtn: document.getElementById("warmup-btn"),
  playBtn: document.getElementById("play-pause-btn"),
};

let frame = null;
let lastKey = null;

// Qual o passo agora e o que destacar. null = nada a guiar (corrida já
// começou: o guia termina).
function currentStep() {
  for (const key of ["connect", "library", "pace"]) {
    const card = el.cards[key];
    // O 1º cartão começa sem data-state (só ganha "active" quando o app
    // avança pra ele); concluído/condensado já passou.
    const state = card.dataset.state;
    if (!card.hidden && state !== "completed" && state !== "condensed") {
      const n = { connect: 1, library: 2, pace: 3 }[key];
      return { key, target: card, label: t("guideStepLabel", { n }), text: t(`guide_${key}`) };
    }
  }
  const run = el.cards.run;
  if (!run.hidden) {
    const state = run.dataset.playerState;
    if (state === "running") return null;
    if (state === "ready") return { key: "play", target: el.playBtn, label: t("guideLastLabel"), text: t("guide_play") };
    return { key: "sync", target: el.warmupBtn, label: t("guideLastLabel"), text: t("guide_sync") };
  }
  return { key: "wait", target: null };
}

function place(step) {
  const rect = step.target?.getBoundingClientRect();
  const visible = rect && rect.width > 0 && rect.height > 0;
  el.ring.hidden = !visible;
  el.balloon.hidden = !step.text;
  if (step.key !== lastKey) {
    lastKey = step.key;
    el.stepLabel.textContent = step.label || "";
    el.text.textContent = step.text || "";
  }
  if (!visible) return;
  el.ring.style.left = `${rect.left - RING_PAD}px`;
  el.ring.style.top = `${rect.top - RING_PAD}px`;
  el.ring.style.width = `${rect.width + RING_PAD * 2}px`;
  el.ring.style.height = `${rect.height + RING_PAD * 2}px`;

  // Balão abaixo do destaque se couber, senão acima, senão no pé da tela.
  const h = el.balloon.offsetHeight;
  const vh = window.innerHeight;
  let top;
  if (rect.bottom + RING_PAD + GAP + h < vh - 8) top = rect.bottom + RING_PAD + GAP;
  else if (rect.top - RING_PAD - GAP - h > 8) top = rect.top - RING_PAD - GAP - h;
  else top = vh - h - 16;
  el.balloon.style.top = `${Math.max(8, top)}px`;
}

function tick() {
  frame = null;
  if (el.layer.hidden) return;
  const step = currentStep();
  if (!step) {
    stopGuide();
    return;
  }
  place(step);
  frame = requestAnimationFrame(tick);
}

function activate() {
  el.layer.hidden = false;
  lastKey = null;
  if (!frame) frame = requestAnimationFrame(tick);
}

export function startGuide() {
  localStorage.setItem(ACTIVE_KEY, "1");
  activate();
}

export function stopGuide() {
  localStorage.removeItem(ACTIVE_KEY);
  el.layer.hidden = true;
  if (frame) cancelAnimationFrame(frame);
  frame = null;
}

export function initGuide() {
  el.exit.addEventListener("click", stopGuide);
  onLanguageChange(() => {
    lastKey = null;
  });
  if (localStorage.getItem(ACTIVE_KEY)) activate();
}
