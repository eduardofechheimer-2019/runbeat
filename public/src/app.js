import {
  STORAGE_KEYS,
  END_OF_TRACK_LEAD_MS,
  LATE_TIMER_TOLERANCE_MS,
  FALLBACK_TRACK_DURATION_MS,
  CADENCE_DISPLAY_INTERVAL_MS,
  RETRY_AFTER_ERROR_MS,
  MAX_TRANSPARENT_TRACK_RETRIES,
  CADENCE_WAIT_HINT_DELAY_MS,
  FIXED_PACE_OPTIONS,
  VISIBLE_QUEUE_RESERVE,
  LOCKED_QUEUE_RESERVE,
} from "./config.js";
import * as auth from "./spotifyAuth.js";
import * as api from "./spotifyApi.js";
import { buildBpmPool } from "./bpmSource.js";
import { loadCatalogRefs, loadCatalogGenres, loadRemixesCatalogRefs, lookupTracksByIds } from "./catalogSource.js";
import { amIAdmin, getDisabledIds, disableTrack, enableTrack } from "./catalogAdmin.js";
import { CadenceTracker, requestMotionPermission, motionWasDenied } from "./cadence.js";
import { pickTrackForCadence, pickTrackForLevels } from "./matcher.js";
import { initOnboarding } from "./onboarding.js";
import {
  initHistory,
  openHistory,
  closeViews,
  showRunSummary,
  sessionStart,
  sessionPause,
  sessionResume,
  sessionSetTrack,
  sessionSetBpm,
  sessionFinish,
} from "./history.js";
import { initNetwork, networkRunFinished, consumeReopenHistory } from "./network.js";
import { t, getLang, setLang, onLanguageChange, initI18n } from "./i18n.js";

const el = {
  splashScreen: document.getElementById("splash-screen"),
  status: document.getElementById("status"),
  connectBtn: document.getElementById("connect-btn"),
  disconnectBtn: document.getElementById("disconnect-btn"),
  cardConnect: document.getElementById("card-connect"),
  cardLibrary: document.getElementById("card-library"),
  cardPace: document.getElementById("card-pace"),
  cardRun: document.getElementById("card-run"),
  playlistSelect: document.getElementById("playlist-select"),
  playlistSummaryBtn: document.getElementById("playlist-summary-btn"),
  catalogGenreGroup: document.getElementById("catalog-genre-group"),
  catalogGenreSelect: document.getElementById("catalog-genre-select"),
  catalogGenreSummaryBtn: document.getElementById("catalog-genre-summary-btn"),
  multiselectModal: document.getElementById("multiselect-modal"),
  multiselectModalTitle: document.getElementById("multiselect-modal-title"),
  multiselectModalPanel: document.getElementById("multiselect-modal-panel"),
  multiselectModalClose: document.getElementById("multiselect-modal-close"),
  buildPoolBtn: document.getElementById("build-pool-btn"),
  poolProgress: document.getElementById("pool-progress"),
  modeSelect: document.getElementById("mode-select"),
  paceGroup: document.getElementById("pace-group"),
  paceSelect: document.getElementById("pace-select"),
  confirmPaceBtn: document.getElementById("confirm-pace-btn"),
  playPauseBtn: document.getElementById("play-pause-btn"),
  playPauseLabel: document.getElementById("play-pause-label"),
  iconPlay: document.querySelector("#play-pause-btn .icon-play"),
  iconPause: document.querySelector("#play-pause-btn .icon-pause"),
  prevBtn: document.getElementById("prev-btn"),
  nextBtn: document.getElementById("next-btn"),
  cadenceLastLabel: document.getElementById("cadence-last-label"),
  cadenceLastValue: document.getElementById("cadence-last-value"),
  cadenceLiveValue: document.getElementById("cadence-live-value"),
  trackNameValue: document.getElementById("track-name-value"),
  trackSourceValue: document.getElementById("track-source-value"),
  trackGenreRow: document.getElementById("track-genre-row"),
  trackGenreValue: document.getElementById("track-genre-value"),
  beatBpmValue: document.getElementById("beat-bpm-value"),
  runError: document.getElementById("run-error"),
  connectSummary: document.getElementById("connect-summary"),
  librarySummary: document.getElementById("library-summary"),
  paceSummary: document.getElementById("pace-summary"),
  openSpotifyLink: document.getElementById("open-spotify-link"),
  bpmRatioBadge: document.getElementById("bpm-ratio-badge"),
  warmupRow: document.getElementById("warmup-row"),
  warmupBtn: document.getElementById("warmup-btn"),
  warmupHint: document.getElementById("warmup-hint"),
  warmupStatus: document.getElementById("warmup-status"),
  beatVisualTitle: document.getElementById("beat-visual-title"),
  beatVisual: document.getElementById("beat-visual"),
  audiblePulseToggle: document.getElementById("audible-pulse-toggle"),
  audioStatus: document.getElementById("audio-status"),
  cadenceWaitHint: document.getElementById("cadence-wait-hint"),
  navLang: document.getElementById("nav-lang"),
  navLangLabel: document.getElementById("nav-lang-label"),
  navPace: document.getElementById("nav-pace"),
  navLibrary: document.getElementById("nav-library"),
  navHistory: document.getElementById("nav-history"),
  endRunBtn: document.getElementById("end-run-btn"),
  settingsModal: document.getElementById("settings-modal"),
  settingsSpotifyAccount: document.getElementById("settings-spotify-account"),
  curationModeRow: document.getElementById("curation-mode-row"),
  curationModeToggle: document.getElementById("curation-mode-toggle"),
  curationDisableBtn: document.getElementById("curation-disable-btn"),
  curationDisableBtnLabel: document.getElementById("curation-disable-btn-label"),
  curationDisabledRow: document.getElementById("curation-disabled-row"),
  curationDisabledCount: document.getElementById("curation-disabled-count"),
  curationDisabledModal: document.getElementById("curation-disabled-modal"),
  curationDisabledModalClose: document.getElementById("curation-disabled-modal-close"),
  curationDisabledError: document.getElementById("curation-disabled-error"),
  curationDisabledList: document.getElementById("curation-disabled-list"),
  boostConfigure: document.getElementById("boost-configure"),
  boostTrackInput: document.getElementById("boost-track-input"),
  boostSaveBtn: document.getElementById("boost-save-btn"),
  boostConfigured: document.getElementById("boost-configured"),
  boostBtn: document.getElementById("boost-btn"),
  boostChangeBtn: document.getElementById("boost-change-btn"),
  boostError: document.getElementById("boost-error"),
};

// Os 4 cartões ficam todos montados na página, mas durante os passos 1-3
// (Conectar, Playlists, Ritmo) só um fica visível por vez — uma tela por
// passo, os já concluídos somem em vez de empilhar (ver revealStep). Só ao
// alcançar o cartão de corrida (passo 4) os 3 primeiros voltam a aparecer
// juntos, "condensados" numa linha cada, resumindo a jornada acima dos
// controles da corrida.
const STEP_ORDER = ["connect", "library", "pace", "run"];
const STEP_CARDS = {
  connect: el.cardConnect,
  library: el.cardLibrary,
  pace: el.cardPace,
  run: el.cardRun,
};

function setStepControlsDisabled(card, disabled) {
  for (const ctrl of card.querySelectorAll("button, select, input")) {
    ctrl.disabled = disabled;
  }
}

// Cartão ativo no momento — precisa disso pra saber qual cartão está
// "terminando agora" (o único que merece a espera + o check antes de
// recuar) quando advanceTo() é chamado.
let activeStep = STEP_ORDER[0];
// true depois que a tela de corrida apareceu ao menos uma vez (configuração
// concluída): a partir daí o rodapé marca qual cartão foi reaberto.
let runReachedOnce = false;

// Avança (ou recua, no caso de reabrir um cartão já concluído) pro cartão
// `stepKey`. Se algum cartão estiver "terminando agora" (ficando pra trás
// do novo alvo), o novo cartão só aparece DEPOIS da espera + check do
// anterior (ver finishStep) — nunca ao mesmo tempo, senão os dois surgem
// juntos e a sequência fica confusa/imperceptível.
// `preDelayMs`/`extraHoldMs`: usados só na conexão do Spotify (ver
// refreshAuthedUi) — atraso antes do check aparecer, e tempo extra
// segurando ele antes de revelar o próximo cartão.
function advanceTo(stepKey, { preDelayMs = 0, extraHoldMs = 0 } = {}) {
  const idx = STEP_ORDER.indexOf(stepKey);
  const finishingStep = activeStep;
  const finishingIdx = STEP_ORDER.indexOf(finishingStep);
  activeStep = stepKey;

  if (finishingIdx >= 0 && finishingIdx < idx) {
    finishStep(STEP_CARDS[finishingStep], () => revealStep(stepKey, idx), { preDelayMs, extraHoldMs });
  } else {
    revealStep(stepKey, idx);
  }
}

// Mostra o cartão `stepKey` em destaque. Durante os passos 1-3 (Conectar,
// Playlists, Ritmo), só o cartão da vez fica visível — uma tela por passo,
// sem empilhar os já concluídos. Só ao alcançar o cartão de corrida (depois
// de "Continuar" no passo 3) os 3 primeiros aparecem juntos, "condensados"
// (resumidos numa linha só, ver CSS), liberando o resto da tela pros
// controles da corrida. Tudo depois do alvo ainda nem foi alcançado, então
// fica escondido.
function revealStep(stepKey, idx) {
  STEP_ORDER.forEach((key, i) => {
    const card = STEP_CARDS[key];
    if (i < idx) {
      card.hidden = stepKey !== "run";
      if (stepKey === "run") card.dataset.state = "condensed";
    } else if (i === idx) {
      card.hidden = false;
      card.dataset.state = "active";
      setStepControlsDisabled(card, false);
      // "Carregar BPM" tem uma regra própria de habilitado/desabilitado
      // (só libera com uma seleção válida) — a linha acima reabilita todos
      // os controles do cartão de forma genérica, então precisa reaplicar
      // essa regra específica na hora, senão o botão reabre sempre
      // clicável mesmo sem nada selecionado.
      if (key === "library") updateBuildPoolAvailability();
    } else {
      card.hidden = true;
    }
  });
  if (stepKey === "run") runReachedOnce = true;
  STEP_CARDS[stepKey].scrollIntoView({ behavior: "smooth", block: "start" });
  updateBottomNav();
}

// Quanto tempo o sinal verde de passo concluído fica visível antes do
// cartão recuar pra "sem destaque" (ver .step-card[data-state="completed"]
// no CSS) e só ENTÃO chamar `onDone` (que revela o próximo cartão).
const STEP_CHECK_HOLD_MS = 1500;

function finishStep(card, onDone, { preDelayMs = 0, extraHoldMs = 0 } = {}) {
  const check = card.querySelector(".step-check");
  setTimeout(() => {
    if (check) check.hidden = false;
    setTimeout(() => {
      if (check) check.hidden = true;
      card.dataset.state = "completed";
      setStepControlsDisabled(card, true);
      onDone();
    }, STEP_CHECK_HOLD_MS + extraHoldMs);
  }, preDelayMs);
}

// Tocar no título de um cartão já concluído (sem destaque) reabre ele pra
// edição — esconde de novo tudo que vinha depois, já que essas escolhas
// dependiam do que está sendo mudado agora. O gatilho fica só no <h2>, não
// no cartão inteiro: um clique em qualquer botão/select lá dentro (ex.
// "Continuar") já muda o cartão pra "completed" na hora, e como esse clique
// também borbulha até o cartão, um listener no cartão inteiro acabaria
// reabrindo o próprio cartão que acabou de avançar.
// O cartão de corrida não tem título (nem nunca fica "completed"/"condensed"
// como os 3 primeiros, já que é sempre o último passo) — não entra nesse
// comportamento de reabrir ao tocar no <h2>.
for (const key of STEP_ORDER) {
  if (key === "run") continue;
  STEP_CARDS[key].querySelector("h2").addEventListener("click", () => {
    const state = STEP_CARDS[key].dataset.state;
    if (state === "completed" || state === "condensed") advanceTo(key);
  });
}

let bpmPool = [];
let tracker = null;
let displayTimer = null;
let bootstrapTimer = null;
let endOfTrackTimer = null;
let currentTrackId = null;
let activeMode = "auto"; // "auto" (cadência real) | "fixed" (faixa de BPM fixa)
let fixedRange = null; // {min, max} do nível ESCOLHIDO quando activeMode === "fixed"
// Nível que está tocando de fato no ritmo fixo ({ idx, dir } sobre
// FIXED_PACE_OPTIONS): começa no escolhido e avança sozinho quando ele
// esgota (ver pickTrackForLevels em matcher.js).
let fixedLevelPos = null;
// Cadência (passos/min) usada pra escolher a faixa que está tocando agora
// (modo automático) — congelada no momento da troca, diferente da leitura
// "tempo real" que segue atualizando (ver updateCadenceDisplay). Mostra o
// "porquê" dessa faixa mesmo que a cadência real já tenha mudado desde
// então.
let lastMatchCadence = 0;
let runActive = false; // true desde o primeiro "Play" até fechar/recarregar a página
// true enquanto pausado (Spotify pausado + troca automática de faixa
// suspensa) — não confundir com runActive=false, que é o estado inicial
// antes de qualquer "Play". Ver pauseRun()/resumeRun().
let runPaused = false;
// Quanto tempo (ms) falta pra faixa atual acabar, contado a partir de
// trackSegmentStartedAt — usado pra retomar o agendamento de troca de
// faixa no ponto certo depois de um pause, em vez de recomeçar a
// contagem do zero. Atualizado em pauseRun() (desconta o tempo já
// tocado) e lido em resumeRun() (reagenda com o que sobrou).
let trackRemainingMs = null;
let trackSegmentStartedAt = null;
// true quando a última tentativa de tocar falhou por falta de dispositivo
// ativo e está esperando RETRY_AFTER_ERROR_MS pra tentar de novo sozinha —
// usado pra pular direto pra essa nova tentativa assim que o usuário volta
// pro RunBeat (ver visibilitychange), sem esperar o intervalo inteiro.
let noDeviceRetryPending = false;
// true logo depois de abrir o Spotify pelo "Spotify sync" — usado pra
// esconder a dica "Voltar é só tocar..." e o status "Abrindo o Spotify..."
// assim que o usuário volta pro RunBeat (pela pílula do iOS ou trocando de
// app manualmente), já que nenhum dos dois faz mais sentido depois disso
// (ver visibilitychange).
let warmupPending = false;
// Timer do aviso "Pode começar a correr!" (ver waitForFirstCadence) —
// guardado à parte do bootstrapTimer pra poder cancelar/escondê-lo de forma
// independente sempre que a espera pela primeira cadência for interrompida
// (pause, troca pro modo fixo, faixa começou a tocar).
let cadenceWaitHintTimer = null;
// Guardado só pra poder recalcular o resumo do passo 2 ("(N Items)") na
// língua nova quando o idioma muda — ver refreshDynamicTexts().
let lastLibraryItemCount = null;
let playRequestSeq = 0; // invalida trocas de faixa que ficaram pra trás no tempo
// Contagem de tentativas seguidas de "faixa não existe mais no Spotify" —
// zera a cada troca bem-sucedida (ver playNextAndSchedule). Protege contra
// um loop apertado no cenário raro do pool inteiro estar com faixas
// quebradas (ver MAX_TRANSPARENT_TRACK_RETRIES em config.js).
let notFoundRetryCount = 0;
let history = []; // faixas já tocadas nesta corrida, em ordem — pra "Anterior"
const playedIds = new Set();
// Faixas que o RunBeat já pôs em "Próximas na fila" do Spotify e que ainda
// não tocaram, na ordem da fila — reserva pra tela bloqueada (ver
// topUpQueueReserve e VISIBLE_QUEUE_RESERVE/LOCKED_QUEUE_RESERVE em config.js).
let queuedReserve = [];
let reserveBusy = false;
// Todas as faixas que o RunBeat pôs na fila do Spotify nesta corrida — pra
// reconhecer na volta uma faixa nossa que já tinha saído da reserva (ex. a
// leitura da fila logo depois de uma troca veio incompleta).
let queuedThisRun = [];

// "Faixa Bônus" — faixa fixa escolhida pelo próprio usuário (link colado,
// não vem do pool) que toca por cima da faixa atual quando o botão é
// apertado. Persiste entre visitas (localStorage), já resolvida
// (nome/artista/BPM) no momento em que foi salva, pra o botão não precisar
// esperar nenhuma chamada de API na hora do toque.
let boostTrack = null;

// Pulso sonoro — agenda cliques via Web Audio API, cujo relógio é bem mais
// preciso que setTimeout pra esse fim.
let audioCtx = null;
let audiblePulseEnabled = false;
let clickSchedulerHandle = null;
let clickPeriodSec = null;
let nextClickTime = 0;
let currentEffectiveBpm = null; // pra religar o pulso se o checkbox for marcado no meio de uma faixa

// Screen Wake Lock — mantém a tela ligada durante a corrida (iOS 18.4+ em
// PWA instalado) pra evitar que o app fique em segundo plano por timeout
// automático de tela. Não impede o usuário de apertar o botão físico de
// bloquear — a API não tem como interceptar isso.
let wakeLock = null;

function populatePaceOptions() {
  el.paceSelect.innerHTML = "";
  for (const opt of FIXED_PACE_OPTIONS) {
    const option = document.createElement("option");
    option.value = opt.id;
    option.textContent = `${opt.label} (${opt.min}–${opt.max} bpm)`;
    el.paceSelect.appendChild(option);
  }
}

function levelPosForSelection() {
  const idx = Math.max(0, FIXED_PACE_OPTIONS.findIndex((o) => o.id === el.paceSelect.value));
  return { idx, dir: idx === FIXED_PACE_OPTIONS.length - 1 ? -1 : 1 };
}

// Escolhe a faixa do ritmo fixo percorrendo os níveis antes de repetir.
// `allowRestart`: com tudo esgotado, libera as repetições (zera as
// "já tocadas", menos a atual) e continua do nível onde está.
// A reserva da fila (allowRestart=false) não muda o nível atual: a faixa
// leva o nível em `levelPos`, aplicado só quando ela toca de fato (ver
// adoptReserveTrackIfPlaying). Ela parte do nível da última faixa reservada,
// pra seguir a mesma ordem de níveis.
function pickFixedTrack(exclude, { allowRestart }) {
  const from = allowRestart ? fixedLevelPos : queuedReserve.at(-1)?.levelPos ?? fixedLevelPos;
  let result = pickTrackForLevels(bpmPool, FIXED_PACE_OPTIONS, from, exclude);
  if (result?.exhausted) {
    if (!allowRestart) return null;
    playedIds.clear();
    if (currentTrackId) playedIds.add(currentTrackId);
    result = pickTrackForLevels(bpmPool, FIXED_PACE_OPTIONS, from, notPlayable());
    if (result?.exhausted) result = pickTrackForLevels(bpmPool, FIXED_PACE_OPTIONS, from, playedIds);
  }
  if (!result?.track) return null;
  if (allowRestart) fixedLevelPos = result.pos;
  return { ...result.track, levelPos: result.pos };
}

function currentFixedRange() {
  const opt = FIXED_PACE_OPTIONS.find((o) => o.id === el.paceSelect.value);
  return opt ? { min: opt.min, max: opt.max } : null;
}

// Resumo exibido ao lado do título do passo 3 depois de concluído (ex.
// "(Automático)" ou "(Warming Up)") — ver o mesmo padrão em connect-summary
// e library-summary.
function updatePaceSummary() {
  if (el.modeSelect.value === "fixed") {
    const opt = FIXED_PACE_OPTIONS.find((o) => o.id === el.paceSelect.value);
    el.paceSummary.textContent = opt ? `(${opt.label})` : "";
  } else {
    el.paceSummary.textContent = t("autoSummary");
  }
}

// Aplica imediatamente uma troca de modo/velocidade feita em pleno andamento
// da corrida — antes, essas trocas só valiam na próxima vez que "Iniciar
// corrida" fosse clicado, o que fazia o app ignorar qualquer mudança de
// modo/ritmo escolhida depois de já ter começado.
function applyLiveModeChange() {
  if (!runActive) return;
  const newMode = el.modeSelect.value;
  const newRange = newMode === "fixed" ? currentFixedRange() : null;
  const unchanged =
    newMode === activeMode && (newMode !== "fixed" || (newRange?.min === fixedRange?.min && newRange?.max === fixedRange?.max));
  if (unchanged) return;
  activeMode = newMode;
  fixedRange = newRange;
  fixedLevelPos = newMode === "fixed" ? levelPosForSelection() : null;
  clearInterval(bootstrapTimer);
  clearCadenceWaitHint();
  clearTimeout(endOfTrackTimer);
  playNextAndSchedule().catch((err) => showRunError(err.message));
}

// Mostra "1:1" ou "1:2" ao lado do relógio conforme a relação da faixa que
// está tocando (ver variantsOf em matcher.js). Sem relação conhecida, esconde.
function updateBpmRatioBadge(track) {
  const ratio = track?.bpmRatio;
  el.bpmRatioBadge.hidden = !ratio;
  if (ratio) el.bpmRatioBadge.textContent = `1:${ratio}`;
}

function startBeatPulse(effectiveBpm) {
  if (!effectiveBpm || effectiveBpm <= 0) return;
  currentEffectiveBpm = effectiveBpm;
  sessionSetBpm(effectiveBpm);
  el.beatBpmValue.textContent = String(Math.round(effectiveBpm));
  el.beatVisualTitle.hidden = false;
  el.beatVisual.hidden = false;
  // Chamada em toda troca de faixa (não só quando o checkbox é marcado) —
  // sem o catch, uma falha aqui (ex. iOS recusando o resume() do
  // AudioContext depois que o Spotify retoma a sessão de áudio pra tocar a
  // faixa nova) virava uma rejeição de Promise não tratada, silenciosa: o
  // pulso simplesmente parava de funcionar sem nem atualizar o aviso "🔇
  // iOS não liberou o som" que já existe pra esse tipo de situação.
  startAudiblePulse(effectiveBpm).catch((err) => console.warn("Falha ao (re)iniciar áudio do pulso:", err.message));
}

// --- Pulso sonoro ---
// Um clique curto a cada batida, tocado no navegador (não no Spotify). Não
// temos como saber a fase real do áudio da faixa — é um metrônomo
// independente, não uma sobreposição travada no áudio. Também não é
// garantido que o iOS misture esse som com o Spotify em vez de abafar um
// dos dois — daí ser opcional.
// A criação do AudioContext (linha de baixo) precisa acontecer de forma
// síncrona dentro do gesto de toque do usuário — isso já acontece (é
// chamada direto no "change" do checkbox). O resume() em si pode demorar
// um pouco pra resolver no Safari/iOS, daí o await — mas isso não invalida
// o gesto, porque o pedido de resume já foi disparado de forma síncrona.
async function ensureAudioContext() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioCtx();
    // No iOS o contexto pode ir pra "interrupted" quando o Spotify retoma a
    // sessão de áudio numa troca de faixa — aí o clique some até alguém
    // chamar resume(). Tenta retomar sozinho e atualiza o aviso na tela.
    audioCtx.addEventListener("statechange", () => {
      if (!audiblePulseEnabled) return;
      if (audioCtx.state !== "running" && audioCtx.state !== "closed") audioCtx.resume().catch(() => {});
      updateAudioStatus(audioCtx);
    });
  }
  // Além de "suspended", o Safari do iOS usa "interrupted" (ver acima).
  if (audioCtx.state !== "running" && audioCtx.state !== "closed") {
    try {
      await audioCtx.resume();
    } catch {
      // O estado abaixo (ctx.state) reflete a falha — não precisa de mais nada aqui.
    }
  }
  return audioCtx;
}

// iOS às vezes cria o contexto mas não sai de "suspended" (ou toca sem som
// nenhum sair, por causa do interruptor de silêncio do aparelho, ou por já
// ter o Spotify ocupando a sessão de áudio) — mostra isso na tela, já que
// não dá pra abrir o console do navegador num iPhone sem um Mac por perto.
function updateAudioStatus(ctx) {
  if (!audiblePulseEnabled) {
    el.audioStatus.hidden = true;
    return;
  }
  const blocked = ctx.state !== "running";
  el.audioStatus.hidden = false;
  el.audioStatus.textContent = blocked ? t("audioBlocked") : t("audioActive");
  el.audioStatus.classList.toggle("audio-status-warn", blocked);
}

function playClick(time) {
  // Tom intermediário (nem o bipe agudo original, nem o surdo grave) —
  // frequência começa em 400Hz e cai até 180Hz, mais parecido com uma
  // batida de tom/caixa do que um bipe eletrônico ou um grave de bumbo.
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(400, time);
  osc.frequency.exponentialRampToValueAtTime(180, time + 0.05);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(0.7, time + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.1);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(time);
  osc.stop(time + 0.12);
}

function scheduleClicks() {
  if (!audiblePulseEnabled || !clickPeriodSec || !audioCtx) return;
  // Com o app congelado (tela bloqueada), este intervalo para e o relógio do
  // áudio pode seguir andando: na volta, o laço abaixo criaria de uma vez
  // centenas de cliques "atrasados". Recomeça a contagem a partir de agora.
  if (nextClickTime < audioCtx.currentTime - 0.1) nextClickTime = audioCtx.currentTime + 0.05;
  while (nextClickTime < audioCtx.currentTime + 0.2) {
    playClick(nextClickTime);
    nextClickTime += clickPeriodSec;
  }
}

async function startAudiblePulse(effectiveBpm) {
  if (!audiblePulseEnabled || !effectiveBpm) return;
  const ctx = await ensureAudioContext();
  if (!audiblePulseEnabled) return; // pode ter sido desmarcado enquanto o resume() rodava
  updateAudioStatus(ctx);
  clickPeriodSec = 60 / effectiveBpm;
  nextClickTime = ctx.currentTime + 0.05;
  clearInterval(clickSchedulerHandle);
  clickSchedulerHandle = setInterval(scheduleClicks, 50);
}

function resumePulseOnTouch() {
  if (!audiblePulseEnabled || !audioCtx || runPaused || !currentEffectiveBpm) return;
  if (audioCtx.state !== "running") {
    audioCtx.resume().catch(() => {});
    startAudiblePulse(currentEffectiveBpm).catch(() => {});
  }
}

function stopAudiblePulse() {
  clearInterval(clickSchedulerHandle);
  clickSchedulerHandle = null;
  clickPeriodSec = null;
}

function setStatus(text) {
  el.status.textContent = text;
}

function showRunError(message) {
  el.runError.textContent = message;
  el.runError.hidden = !message;
}

// Mostra um link "https://open.spotify.com/track/<id>" — Universal Link, não
// o esquema customizado "spotify:track:<id>". Abrir esse link no celular
// manda o app Spotify começar a tocar essa faixa sozinho (sem precisar
// procurar nada lá dentro), desde que nada mais esteja tocando ainda — igual
// ao esquema customizado nesse sentido. A diferença é que, por ser um
// Universal Link (domínio verificado), o iOS costuma mostrar sozinho a
// pilula "‹ Voltar pro RunBeat" no topo da tela depois de abrir — volta com
// um toque só, em vez do usuário precisar lembrar de trocar de app de
// volta manualmente (isso não acontece com o esquema customizado).
function showNoDeviceLink(track) {
  el.openSpotifyLink.href = spotifyTrackWebUrl(track.id);
  el.openSpotifyLink.hidden = false;
}

function spotifyTrackWebUrl(trackId) {
  return `https://open.spotify.com/track/${trackId}`;
}

function hideNoDeviceLink() {
  el.openSpotifyLink.hidden = true;
}

// Troca qual dos dois botões está em destaque: antes do sync funcionar,
// "Spotify sync" chama mais atenção que o Play (ainda esmaecido); assim que
// funciona, a ênfase inverte — Play vira a ação óbvia, "Spotify sync" recua
// pro segundo plano (ver .warmup-btn.is-highlighted/.play-pause-btn.is-muted
// no CSS).
function setSyncHighlight(syncIsHighlighted) {
  el.warmupBtn.classList.toggle("is-highlighted", syncIsHighlighted);
  el.playPauseBtn.classList.toggle("is-muted", syncIsHighlighted);
}

// Faixa fixa usada pra "aquecer" o Spotify — escolhida pelo usuário
// especificamente por ser tranquila/discreta (não uma música real do pool,
// que tocaria em volume normal e sem relação nenhuma com a corrida ainda).
// Antes disso o app tentava achar dinamicamente uma faixa "silenciosa" via
// busca no catálogo do Spotify — trocado por uma faixa fixa e conhecida,
// que é mais previsível que depender do resultado de uma busca.
const WARMUP_TRACK_ID = "3ccQUpgvYqmgblII6yzyDM"; // https://open.spotify.com/track/3ccQUpgvYqmgblII6yzyDM

// "Aquece" o Spotify abrindo o app de verdade (Universal Link — ver
// showNoDeviceLink pra mais detalhes de por que Universal Link em vez do
// esquema customizado "spotify:track:<id>") — a mesma técnica do fallback
// "sem dispositivo ativo" (ver showNoDeviceLink), que é a única que se
// provou 100% confiável em testes reais. Uma versão anterior tentava tocar
// remoto via API (device_id) sem sair do RunBeat, mas o Spotify às vezes
// lista o dispositivo como disponível e ainda assim recusa o comando —
// testado e descartado por instável. Como aqui SEMPRE troca de app
// (diferente da tentativa anterior), abre sempre a mesma faixa fixa
// (WARMUP_TRACK_ID) em vez de uma música real do pool.
// Sem a permissão de movimento o app não mede os passos, então não começa
// (em nenhum modo). O iOS só pergunta de novo depois de fechar e abrir o
// app, então em vez de repetir o erro o app explica isso.
function blockedByMotionDenial() {
  if (!motionWasDenied()) return false;
  showRunError(t("motionDeniedHelp"));
  return true;
}

function warmUpSpotify() {
  // Recusou o acesso ao movimento nesta abertura do app: não adianta ir pro
  // Spotify, a corrida não vai começar (ver blockedByMotionDenial).
  // O aviso do iOS fica no Play, NÃO aqui: abrir o app do Spotify exige que
  // a navegação aconteça no próprio toque, e esperar a resposta do aviso
  // fazia o iOS abrir o Spotify dentro do RunBeat (navegador) em vez do app.
  if (blockedByMotionDenial()) return;
  el.warmupHint.hidden = false;
  el.warmupStatus.hidden = false;
  el.warmupStatus.textContent = t("openingSpotify");
  warmupPending = true;

  setSyncHighlight(false);
  // O Spotify vai abrir e tocar essa faixa sozinho — o Play pulsa até o
  // primeiro toque pra deixar claro que precisa voltar e apertar logo (ver
  // startRun(), que tira o pulso assim que a corrida realmente começa).
  el.playPauseBtn.classList.add("is-attention");
  window.location.href = spotifyTrackWebUrl(WARMUP_TRACK_ID);
}

async function requestWakeLock() {
  if (!("wakeLock" in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener("release", () => {
      wakeLock = null;
    });
  } catch (err) {
    console.warn("Wake Lock indisponível:", err.message);
  }
}

function releaseWakeLock() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}

async function loadPlaylistOptions() {
  el.playlistSelect.innerHTML = "";

  // "Todos" é uma opção exclusiva (ver playlistExclusivity) — seleciona de
  // uma vez só tudo que existe: toda a biblioteca do Spotify (playlists
  // próprias + Músicas Curtidas) E a Playlist RunBeat com todos os gêneros.
  // Vem primeiro, depois a Playlist RunBeat (Catálogo) isolada, depois as
  // playlists próprias do usuário.
  const allOpt = document.createElement("option");
  allOpt.value = "__all__";
  allOpt.textContent = t("allOption");
  el.playlistSelect.appendChild(allOpt);

  const catalogOpt = document.createElement("option");
  catalogOpt.value = "__catalog__";
  catalogOpt.textContent = "RunBeat";
  el.playlistSelect.appendChild(catalogOpt);

  // Playlist RunBeat-remixes: segundo catálogo próprio do RunBeat (ver
  // catalogSource.js), disponível pra qualquer usuário igual à Playlist
  // RunBeat — não é uma playlist do Spotify de ninguém.
  const catalogRemixesOpt = document.createElement("option");
  catalogRemixesOpt.value = "__catalog_remixes__";
  catalogRemixesOpt.textContent = "RunBeat-remixes";
  el.playlistSelect.appendChild(catalogRemixesOpt);

  const myUserId = await api.getCurrentUserId();
  const playlists = await api.getMyPlaylists();
  // Só as playlists de propriedade do usuário aparecem na lista — playlists
  // de outras contas que ele segue/colabora ficam de fora (continuam
  // incluídas em "Todos", só não viram opção individual aqui).
  const ownPlaylists = playlists.filter((p) => p.ownerId === myUserId);
  for (const p of ownPlaylists) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    el.playlistSelect.appendChild(opt);
  }

  // Nenhuma opção começa marcada — o passo 2 sempre abre em branco, sem
  // herdar seleção de uma visita anterior.
  playlistExclusivity.sync();
  updateCatalogGenreVisibility();
  updateMultiselectSummary(el.playlistSelect, el.playlistSummaryBtn, "onePlaylist", "nPlaylists");
  updateBuildPoolAvailability();
}

// Opção "Todos" dentro de um <select multiple>: marcar ela marca todas as
// opções, desmarcar desmarca todas, e desmarcar qualquer outra tira só o
// "Todos" — um <select multiple> nativo não tem esse conceito sozinho, por
// isso o rastreamento da seleção anterior (pra saber o que acabou de mudar). Reaproveitado tanto pro <select> de
// playlists ("Todos") quanto pro de gêneros do Catálogo ("Todos").
function makeExclusivityEnforcer(selectEl, exclusiveValue) {
  let previous = new Set();

  function sync() {
    previous = new Set(Array.from(selectEl.selectedOptions).map((o) => o.value));
  }

  function enforce() {
    const options = Array.from(selectEl.options);
    const current = new Set(options.filter((o) => o.selected).map((o) => o.value));
    const exclusiveJustSelected = current.has(exclusiveValue) && !previous.has(exclusiveValue);
    const exclusiveJustDeselected = !current.has(exclusiveValue) && previous.has(exclusiveValue);
    const otherJustDeselected = [...previous].some((v) => v !== exclusiveValue && !current.has(v));

    // "Todos" marca todas as opções (antes desmarcava as outras); desmarcar
    // "Todos" desmarca tudo; desmarcar qualquer outra com "Todos" marcado
    // tira só o "Todos", e a seleção vira a lista que sobrou.
    if (exclusiveJustSelected) {
      for (const o of options) o.selected = true;
    } else if (exclusiveJustDeselected) {
      for (const o of options) o.selected = false;
    } else if (current.has(exclusiveValue) && otherJustDeselected) {
      options.find((o) => o.value === exclusiveValue).selected = false;
    }

    sync();
  }

  return { sync, enforce };
}

const playlistExclusivity = makeExclusivityEnforcer(el.playlistSelect, "__all__");
const genreExclusivity = makeExclusivityEnforcer(el.catalogGenreSelect, "__all__");

// O passo 2 só libera "Carregar BPM" com uma seleção válida — playlist
// escolhida (ou "Todos") e, se a Playlist RunBeat estiver marcada
// isoladamente, também ao menos um gênero (ou "Todos" dentre eles). Sem
// seleção nenhuma, o botão fica desabilitado — não existe mais um estado
// implícito de "nada marcado = tudo incluído".
function hasValidPoolSelection() {
  if (el.playlistSelect.selectedOptions.length === 0) return false;
  const catalogAloneSelected = isCatalogSelectedAlone();
  if (catalogAloneSelected && el.catalogGenreSelect.selectedOptions.length === 0) return false;
  return true;
}

function updateBuildPoolAvailability() {
  el.buildPoolBtn.disabled = !hasValidPoolSelection();
}

// --- Multiselect de playlists/gêneros (UI própria por cima do <select
// multiple> — o resumo nativo "N Items"/"..." do iOS pra <select multiple>
// não pode ser restilizado nem traduzido). O campo fica fechado por
// padrão; tocar nele abre um pop-up modal (compartilhado entre playlists e
// gêneros, só um por vez) com a lista de marcar/desmarcar — cada linha é
// tocável por inteiro e marca/desmarca com destaque de cor e um checkbox
// próprio ao lado do texto. O <select> original continua escondido no DOM como
// "fonte da verdade" — toda a lógica de seleção/exclusividade continua
// lendo e escrevendo nele normalmente; as funções abaixo só espelham o
// estado dele no pop-up.
let activeMultiselect = null; // { selectEl, summaryBtnEl } — qual campo está aberto no modal agora

function renderMultiselectPanel(selectEl, panelEl) {
  panelEl.innerHTML = "";
  for (const opt of selectEl.options) {
    const row = document.createElement("div");
    row.className = "multiselect-option";
    row.dataset.value = opt.value;
    row.classList.toggle("is-selected", opt.selected);

    const check = document.createElement("span");
    check.className = "multiselect-check";
    row.appendChild(check);

    const label = document.createElement("span");
    label.className = "multiselect-label";
    if (opt.value === "__catalog__" || opt.value === "__catalog_remixes__") {
      // Linha da Playlist RunBeat (e da RunBeat-remixes, mesmo destaque)
      // ganha a logo + o nome com a mesma tipografia do cabeçalho do app,
      // em vez de texto puro — reforça que é catálogo próprio do RunBeat,
      // não uma playlist qualquer do usuário.
      const logo = document.createElement("img");
      logo.src = "img/logo-mark.png";
      logo.alt = "";
      logo.className = "multiselect-option-logo";
      label.appendChild(logo);
      const brand = document.createElement("span");
      brand.className = "brand-runbeat";
      brand.textContent = opt.textContent;
      label.appendChild(brand);
    } else {
      label.textContent = opt.textContent;
    }
    row.appendChild(label);

    panelEl.appendChild(row);
  }
}

function syncMultiselectSelection(selectEl, panelEl) {
  const selected = new Set(Array.from(selectEl.selectedOptions).map((o) => o.value));
  for (const row of panelEl.querySelectorAll(".multiselect-option")) {
    row.classList.toggle("is-selected", selected.has(row.dataset.value));
  }
}

// Campo fechado por padrão — o resumo mostra "Selecione" sem nada marcado,
// ou a contagem depois de qualquer seleção. `oneKey`/`nKey`: chaves i18n
// pro singular/plural — cada chamador passa o par certo ("onePlaylist"/
// "nPlaylists" ou "oneGenre"/"nGenres") pra o resumo ficar contextual
// ("1 playlist"/"2 gêneros") em vez do "Item(s)" genérico de antes.
function updateMultiselectSummary(selectEl, summaryBtnEl, oneKey, nKey) {
  const n = selectEl.selectedOptions.length;
  const allSelected = Array.from(selectEl.selectedOptions).some((o) => o.value === "__all__");
  summaryBtnEl.textContent =
    n === 0 ? t("selectPlaceholder") : allSelected ? t("allOption") : t(n === 1 ? oneKey : nKey, { n });
  summaryBtnEl.classList.toggle("is-placeholder", n === 0);
}

// Se `selectEl` for o campo aberto no momento no modal, re-renderiza o
// destaque das linhas — necessário porque uma mudança pode vir de outro
// lugar além de um toque direto no pop-up (ex. exclusividade de "toda a
// biblioteca" desmarcando outras opções).
function refreshMultiselectModalIfOpen(selectEl) {
  if (activeMultiselect?.selectEl === selectEl) {
    syncMultiselectSelection(selectEl, el.multiselectModalPanel);
  }
}

function openMultiselectModal(selectEl, summaryBtnEl, title) {
  activeMultiselect = { selectEl, summaryBtnEl };
  el.multiselectModalTitle.textContent = title;
  renderMultiselectPanel(selectEl, el.multiselectModalPanel);
  el.multiselectModal.hidden = false;
}

function closeMultiselectModal() {
  el.multiselectModal.hidden = true;
  activeMultiselect = null;
}

let catalogGenresLoaded = false;

// Mostra/esconde o dropdown de gêneros do Catálogo RunBeat conforme a
// Playlist RunBeat estiver marcada isoladamente entre as fontes
// selecionadas — quando "Todos" está marcado, todos os gêneros já estão
// implícitos, então o dropdown de gêneros fica escondido. Popula o
// dropdown na primeira vez que ficar visível.
// Playlist RunBeat marcada sem o "Todos" — com "Todos", a RunBeat também
// fica marcada (todas as opções ficam), mas os gêneros já estão implícitos.
function isCatalogSelectedAlone() {
  const values = Array.from(el.playlistSelect.selectedOptions).map((o) => o.value);
  return values.includes("__catalog__") && !values.includes("__all__");
}

function updateCatalogGenreVisibility() {
  const catalogSelected = isCatalogSelectedAlone();
  el.catalogGenreGroup.hidden = !catalogSelected;
  if (catalogSelected && !catalogGenresLoaded) {
    catalogGenresLoaded = true;
    populateCatalogGenreOptions().catch((err) => {
      catalogGenresLoaded = false; // permite tentar de novo na próxima seleção
      console.warn("Falha ao carregar gêneros do Catálogo RunBeat:", err.message);
    });
  }
}

async function populateCatalogGenreOptions() {
  const genres = await loadCatalogGenres();
  el.catalogGenreSelect.innerHTML = "";

  // "Todos" é uma opção exclusiva (ver genreExclusivity), igual à de
  // playlists — marcar ela marca todos os gêneros; desmarcar um gênero tira o "Todos".
  const allOpt = document.createElement("option");
  allOpt.value = "__all__";
  allOpt.textContent = t("allOption");
  el.catalogGenreSelect.appendChild(allOpt);

  for (const genre of genres) {
    const opt = document.createElement("option");
    opt.value = genre;
    opt.textContent = genre;
    el.catalogGenreSelect.appendChild(opt);
  }

  // Idem: nenhum gênero começa marcado — só libera "Carregar BPM" depois
  // de uma escolha explícita (específica ou "Todos").
  genreExclusivity.sync();
  updateMultiselectSummary(el.catalogGenreSelect, el.catalogGenreSummaryBtn, "oneGenre", "nGenres");
  updateBuildPoolAvailability();
}

// "__all__" vira lista vazia pro catalogSource.js — que já trata "sem
// filtro" como "catálogo inteiro" (com "Todos" marcado, todos os gêneros
// também ficam marcados, então dá no mesmo). Antes, a exclusividade garantia que
// "Todos" nunca fica marcado junto com gêneros específicos.
function selectedCatalogGenres() {
  const values = Array.from(el.catalogGenreSelect.selectedOptions).map((o) => o.value);
  return values.includes("__all__") ? [] : values;
}

function dedupeRefs(listOfRefLists) {
  const seenIds = new Set();
  const refs = [];
  for (const list of listOfRefLists) {
    for (const track of list) {
      if (!seenIds.has(track.id)) {
        seenIds.add(track.id);
        refs.push(track);
      }
    }
  }
  return refs;
}

// Busca as faixas de uma fonte sem deixar uma falha isolada (ex. playlist
// sem permissão de leitura) derrubar a análise inteira — devolve refs
// vazio e o nome/motivo da fonte em `failure` nesse caso.
async function fetchSourceRefs(id, label, catalogGenres) {
  try {
    let refs;
    if (id === "__catalog__") refs = await loadCatalogRefs(catalogGenres);
    else if (id === "__catalog_remixes__") refs = await loadRemixesCatalogRefs();
    else if (id === "__liked__") refs = await api.getLikedSongRefs();
    else refs = await api.getPlaylistTrackRefs(id);
    // Marca cada faixa com o nome da fonte de onde veio (playlist, Músicas
    // Curtidas ou Playlist RunBeat) — usado na tela de corrida pra mostrar
    // de onde a faixa que está tocando agora foi tirada (ver "Tocando agora").
    return { refs: refs.map((r) => ({ ...r, source: label })), failure: null };
  } catch (err) {
    console.warn(`Falha ao buscar faixas de "${label}":`, err.message);
    return { refs: [], failure: { label, message: err.message } };
  }
}

// Resolve o BPM de `refs` e atualiza a tela — usado tanto pra análise das
// playlists selecionadas quanto pra "toda a biblioteca".
async function resolvePool(refs, failures = [], itemCount = 0) {
  const { tracks, diagnostic } = await buildBpmPool(refs, (done, total) => {
    el.poolProgress.textContent = t("resolvingBpm", { done, total });
  });
  bpmPool = tracks;

  let text = t("poolReady", { found: bpmPool.length, total: refs.length });
  if (failures.length > 0) {
    const names = failures.map((f) => f.label).join(", ");
    text += t("poolFailuresSuffix", { count: failures.length, names });
    text += t("poolFirstFailureReason", { message: failures[0].message });
  }
  el.poolProgress.textContent = text;
  if (bpmPool.length === 0) {
    el.poolProgress.textContent += t("poolNoTracksResolved");
    if (diagnostic) {
      el.poolProgress.textContent += t("poolDiagnostic", { diagnostic });
    }
  } else {
    lastLibraryItemCount = itemCount;
    updateLibrarySummary();
    // Cartão 2 concluído — avança pro cartão 3 (Ritmo). Reabre e refaz o
    // cartão 3 mesmo se o usuário só queria trocar de playlist com a
    // corrida já em andamento — mantém o modelo simples e previsível.
    advanceTo("pace");
  }
}

// Extraído de resolvePool() pra poder recalcular na língua nova quando o
// idioma muda (ver refreshDynamicTexts) sem precisar reconstruir o pool.
function updateLibrarySummary() {
  if (lastLibraryItemCount == null) return;
  const n = lastLibraryItemCount;
  el.librarySummary.textContent = `(${t(n === 1 ? "oneItem" : "nItems", { n })})`;
}

async function buildPool() {
  const selectedOptions = Array.from(el.playlistSelect.selectedOptions);
  if (!hasValidPoolSelection()) {
    el.poolProgress.hidden = false;
    el.poolProgress.textContent =
      selectedOptions.length === 0 ? t("chooseAtLeastOnePlaylist") : t("chooseAtLeastOneGenre");
    return;
  }
  const catalogGenres = selectedCatalogGenres();

  el.buildPoolBtn.disabled = true;
  el.poolProgress.hidden = false;
  el.poolProgress.textContent = t("fetchingTracks");

  const results = await Promise.all(
    selectedOptions.map((opt) => fetchSourceRefs(opt.value, opt.textContent, catalogGenres))
  );
  const failures = results.map((r) => r.failure).filter(Boolean);
  await resolvePool(dedupeRefs(results.map((r) => r.refs)), failures, selectedOptions.length);

  updateBuildPoolAvailability();
}

// "Todos" junta literalmente tudo: Músicas Curtidas + todas as playlists da
// conta + a Playlist RunBeat inteira (todos os gêneros do catálogo) — sem
// precisar escolher uma por uma. O "banco de BPM" cresce conforme mais
// faixas vão sendo analisadas (o cache de BPM em bpmSource.js já persiste
// entre usos).
async function buildPoolFromEverything() {
  el.buildPoolBtn.disabled = true;
  el.poolProgress.hidden = false;
  el.poolProgress.textContent = t("fetchingLibraryPlaylists");

  const myUserId = await api.getCurrentUserId();
  const playlists = await api.getMyPlaylists();
  const sources = [
    { id: "__liked__", name: t("likedSongs") },
    ...playlists.map((p) => ({
      id: p.id,
      name: p.ownerId && p.ownerId !== myUserId ? t("playlistByOwner", { name: p.name, owner: p.ownerName }) : p.name,
    })),
    { id: "__catalog__", name: "RunBeat" },
    { id: "__catalog_remixes__", name: "RunBeat-remixes" },
  ];

  const refLists = [];
  const failures = [];
  for (let i = 0; i < sources.length; i++) {
    const source = sources[i];
    el.poolProgress.textContent = t("fetchingTracksSource", { i: i + 1, total: sources.length, name: source.name });
    const { refs, failure } = await fetchSourceRefs(source.id, source.name, []);
    refLists.push(refs);
    if (failure) failures.push(failure);
  }

  await resolvePool(dedupeRefs(refLists), failures, sources.length);

  updateBuildPoolAvailability();
}

// Compara a cadência real com a batida da faixa tocando (currentEffectiveBpm)
// e pinta "Tempo real (SPM)" — verde se já alcançou/passou a batida, amarelo
// se está até 10 SPM abaixo, vermelho se mais que isso. Sem cadência real
// ainda (0) ou sem faixa tocando (currentEffectiveBpm null, ex. antes do
// primeiro Play), fica na cor padrão (nenhuma classe).
function updateLiveCadenceColor(liveCadence) {
  el.cadenceLiveValue.classList.remove("cadence-live-good", "cadence-live-warn", "cadence-live-bad");
  if (liveCadence <= 0 || !currentEffectiveBpm) return;
  const diff = currentEffectiveBpm - liveCadence; // positivo = cadência abaixo da batida
  if (diff <= 0) {
    el.cadenceLiveValue.classList.add("cadence-live-good");
  } else if (diff <= 10) {
    el.cadenceLiveValue.classList.add("cadence-live-warn");
  } else {
    el.cadenceLiveValue.classList.add("cadence-live-bad");
  }
}

function updateCadenceDisplay() {
  const liveCadence = tracker?.getCurrentSpm() ?? 0;
  el.cadenceLiveValue.textContent = liveCadence > 0 ? String(liveCadence) : t("measuring");
  updateLiveCadenceColor(liveCadence);

  if (activeMode === "fixed") {
    el.cadenceLastLabel.textContent = t("targetLabel");
    // Mostra o nível que está tocando agora — pode ter avançado sozinho
    // depois de esgotar o escolhido (ver pickFixedTrack).
    const level = fixedLevelPos ? FIXED_PACE_OPTIONS[fixedLevelPos.idx] : null;
    const auto = level && fixedRange && (level.min !== fixedRange.min || level.max !== fixedRange.max);
    el.cadenceLastValue.textContent = level
      ? `${auto ? level.label + " " : ""}${level.min}–${level.max}`
      : fixedRange
        ? `${fixedRange.min}–${fixedRange.max}`
        : "—";
    return;
  }
  el.cadenceLastLabel.textContent = t("lastMeasurementLabel");
  el.cadenceLastValue.textContent = lastMatchCadence > 0 ? String(lastMatchCadence) : "—";
}

// Extraído de playSpecificTrack() pra poder recalcular o texto na língua
// nova (ver refreshDynamicTexts) sem precisar tocar a faixa de novo.
function renderTrackInfo(track) {
  el.trackNameValue.textContent = `${track.name} — ${track.artist}`;
  el.trackSourceValue.textContent = track.source ? `"${track.source}"` : "—";
  el.trackGenreRow.hidden = !track.genre;
  if (track.genre) el.trackGenreValue.textContent = track.genre;
  sessionSetTrack({ track: `${track.name} — ${track.artist}`, playlist: track.source || "", genre: track.genre || "" });
  updateCurationButton(track);
}

// --- Curadoria do catálogo (ver catalogAdmin.js/catalogSource.js) ---
// "Chave" só visível/utilizável por quem loga com a conta Spotify do dono
// do app (confirmado com o servidor, nunca checado só no cliente) — serve
// pra desativar uma faixa da Playlist RunBeat/RunBeat-remixes que não deve
// mais ser sorteada em NENHUMA corrida nova de NENHUM usuário, até o dono
// reativar. Não existe pra playlists do próprio usuário (ver
// isCuratableSource) — não faria sentido "desativar globalmente" uma
// faixa que só está na playlist pessoal de alguém.
let isAdminUser = false;
let curationModeEnabled = false;

function isCuratableSource(source) {
  return source === "RunBeat" || source === "RunBeat-remixes";
}

async function initCurationMode() {
  try {
    isAdminUser = await amIAdmin();
  } catch {
    isAdminUser = false;
  }
  el.curationModeRow.hidden = !isAdminUser;
  el.curationDisabledRow.hidden = !isAdminUser;
  curationModeEnabled = isAdminUser && localStorage.getItem(STORAGE_KEYS.curationModeOn) === "1";
  el.curationModeToggle.checked = curationModeEnabled;
  if (isAdminUser) refreshDisabledCount();
}

// Contador em Mais > Faixas desativadas — chamado depois de qualquer
// desativação/reativação (tanto pelo botão "Tocando" quanto pela lista),
// pra nunca ficar com um número velho na tela.
async function refreshDisabledCount() {
  if (!isAdminUser) return;
  try {
    const ids = await getDisabledIds();
    el.curationDisabledCount.textContent = String(ids.length);
  } catch (err) {
    console.warn("Falha ao contar faixas desativadas do catálogo RunBeat:", err.message);
  }
}

// Erro específico do modal "Faixas desativadas" — não usa showRunError
// porque esse modal abre de "Mais" em qualquer tela, inclusive fora de
// uma corrida (com #card-run escondido, o aviso lá dentro não apareceria).
function showCurationDisabledError(message) {
  el.curationDisabledError.textContent = message;
  el.curationDisabledError.hidden = !message;
}

// Mostra "Nenhuma faixa desativada." quando a lista fica vazia — tanto na
// carga inicial quanto depois de reativar a última faixa (ver o listener
// de "Reativar" abaixo).
function renderDisabledList(tracks) {
  el.curationDisabledList.innerHTML = "";
  if (tracks.length === 0) {
    const empty = document.createElement("p");
    empty.className = "curation-disabled-empty";
    empty.textContent = t("curationDisabledEmpty");
    el.curationDisabledList.appendChild(empty);
    return;
  }
  for (const track of tracks) {
    const row = document.createElement("div");
    row.className = "curation-disabled-row";

    const info = document.createElement("div");
    info.className = "curation-disabled-row-info";
    const name = document.createElement("strong");
    name.textContent = track.name;
    const meta = document.createElement("span");
    meta.textContent = [track.artist, track.genre].filter(Boolean).join(" · ");
    info.append(name, meta);

    const reactivateBtn = document.createElement("button");
    reactivateBtn.type = "button";
    reactivateBtn.className = "curation-reactivate-btn";
    reactivateBtn.textContent = t("curationReactivateBtn");
    reactivateBtn.addEventListener("click", async () => {
      reactivateBtn.disabled = true;
      try {
        await enableTrack(track.id);
        row.remove();
        await refreshDisabledCount();
        if (!el.curationDisabledList.querySelector(".curation-disabled-row")) renderDisabledList([]);
        // A faixa reativada pode ser a que está tocando agora (ex.: outro
        // aparelho a desativou enquanto tocava aqui) — atualiza o botão
        // "Tocando" também, pra não ficar mostrando "Reativar" errado.
        const lastTrack = history[history.length - 1];
        if (lastTrack) updateCurationButton(lastTrack);
      } catch (err) {
        showCurationDisabledError(t("curationActionFailed", { message: err.message }));
        reactivateBtn.disabled = false;
      }
    });

    row.append(info, reactivateBtn);
    el.curationDisabledList.appendChild(row);
  }
}

// Confere no servidor se a faixa tocando agora está desativada (sempre
// busca de novo — é raro demais, e só pro admin, pra valer a pena cachear
// com risco de mostrar "Desativar" numa faixa que o próprio dono já
// desativou numa aba/aparelho diferente).
async function updateCurationButton(track) {
  if (!isAdminUser || !curationModeEnabled || !track || !isCuratableSource(track.source)) {
    el.curationDisableBtn.hidden = true;
    return;
  }
  el.curationDisableBtn.hidden = false;
  el.curationDisableBtn.disabled = true;
  try {
    const disabledIds = await getDisabledIds();
    const isDisabled = disabledIds.includes(track.id);
    el.curationDisableBtn.classList.toggle("is-disabled-track", isDisabled);
    el.curationDisableBtnLabel.textContent = t(isDisabled ? "curationEnableTrack" : "curationDisableTrack");
  } catch (err) {
    console.warn("Falha ao conferir estado de curadoria da faixa:", err.message);
  }
  el.curationDisableBtn.disabled = false;
}

// `requestId` evita que uma troca de faixa lenta (ex. chamada à API do
// Spotify demorando) sobrescreva na tela o resultado de uma troca mais
// recente — se outra chamada já começou depois desta, esta é descartada
// silenciosamente ao terminar. Devolve false quando isso acontece.
async function playSpecificTrack(track, requestId) {
  await api.playTrackUri(track.uri);
  if (requestId !== playRequestSeq) return false;
  currentTrackId = track.id;
  renderTrackInfo(track);
  showRunError("");
  hideNoDeviceLink();
  startBeatPulse(track.effectiveBpm);
  updateBpmRatioBadge(track);
  // playTrackUri sempre começa a faixa do zero — se estava pausado (ex.
  // troca de faixa manual ou automática durante uma pausa), volta a
  // "tocando" de verdade, senão o botão ficaria mostrando "Play" com a
  // música já rolando.
  if (runPaused) {
    runPaused = false;
    setPlayPauseIcon(true);
  }
  return true;
}

// Agenda a troca seguinte pra pouco antes do fim da faixa — sem nunca
// precisar perguntar ao Spotify "quanto falta", já que sabemos a duração da
// faixa que mandamos tocar. Guarda o ponto de partida e a duração restante
// pra dar pra retomar certo depois de um pause (ver pauseRun()).
function scheduleEndOfTrack(track) {
  scheduleTrackChangeIn(track.durationMs || FALLBACK_TRACK_DURATION_MS);
}

// Agenda a troca pra quando faltarem END_OF_TRACK_LEAD_MS de `remainingMs`.
// Se o timer disparar bem depois da hora (o iOS congelou o app com a tela
// bloqueada ou em outra tela e só soltou o timer na volta), não troca às
// cegas: confere antes o que o Spotify está tocando (ver
// resyncWithSpotify) — a faixa atual pode nem ter acabado ainda, ou o
// Spotify já pode estar numa faixa da reserva da fila.
function scheduleTrackChangeIn(remainingMs) {
  clearTimeout(endOfTrackTimer);
  trackSegmentStartedAt = Date.now();
  trackRemainingMs = remainingMs;
  const delay = Math.max(remainingMs - END_OF_TRACK_LEAD_MS, 1000);
  const dueAt = Date.now() + delay;
  endOfTrackTimer = setTimeout(() => {
    if (Date.now() - dueAt > LATE_TIMER_TOLERANCE_MS) resyncWithSpotify();
    else playNextAndSchedule();
  }, delay);
}

// Escolhe e toca a próxima faixa pra cadência atual (usado tanto pela troca
// automática de fim de faixa quanto pelo botão "Próxima").
async function playNextAndSchedule() {
  // Qualquer chamada nova (manual ou automática) resolve a espera de retry
  // pendente — ver o listener de visibilitychange mais abaixo.
  noDeviceRetryPending = false;
  const requestId = ++playRequestSeq;
  const cadenceNow = tracker?.getCurrentSpm() ?? 0;
  const track =
    activeMode === "fixed"
      ? pickFixedTrack(notPlayable(), { allowRestart: true })
      : pickTrackForCadence(bpmPool, cadenceNow, notPlayable(), FIXED_PACE_OPTIONS);
  if (!track) return;
  // Congela a cadência usada nessa escolha pro rótulo "Última medição" (ver
  // updateCadenceDisplay) — só faz sentido no modo automático, onde a
  // cadência real é o critério de escolha.
  if (activeMode !== "fixed") lastMatchCadence = cadenceNow;

  // Marca como "tentada" antes de tocar — se falhar (ex. faixa do catálogo
  // com ID que não existe mais no Spotify), o retry abaixo escolhe outra
  // em vez de bater na mesma faixa quebrada pra sempre.
  playedIds.add(track.id);

  try {
    const applied = await playSpecificTrack(track, requestId);
    if (!applied) return; // uma troca mais recente já assumiu enquanto isso tocava
    notFoundRetryCount = 0;
    history.push(track);
    scheduleEndOfTrack(track);
    refreshQueueReserve();
  } catch (err) {
    if (requestId !== playRequestSeq) return;
    if (err.code === "TRACK_NOT_FOUND" && notFoundRetryCount < MAX_TRANSPARENT_TRACK_RETRIES) {
      // A faixa já foi marcada como "tentada" acima (playedIds.add), então
      // chamar de novo escolhe outra sozinha — transparente pro usuário, sem
      // mostrar esse erro na tela nem esperar o intervalo normal de retry
      // (ver MAX_TRANSPARENT_TRACK_RETRIES em config.js).
      notFoundRetryCount++;
      console.warn("Faixa indisponível no Spotify, tentando outra automaticamente:", err.message);
      playNextAndSchedule();
      return;
    }
    notFoundRetryCount = 0;
    showRunError(err.message);
    if (err.code === "NO_ACTIVE_DEVICE") {
      showNoDeviceLink(track);
      // Assim que o usuário voltar pro RunBeat depois de abrir o Spotify
      // pelo link acima, o listener de visibilitychange já tenta de novo
      // na hora (ver mais abaixo).
      noDeviceRetryPending = true;
      // SEM retry por timer aqui: enquanto o usuário está no Spotify
      // (aberto pelo link), o RunBeat continua rodando um pouco em segundo
      // plano, e um PUT /me/player/play chegando nessa hora interrompe a
      // música que o Spotify acabou de começar — visto no diagnóstico de
      // 25/10/2026, com comandos a cada ~9 s e a música parando dentro do
      // próprio Spotify. A próxima tentativa fica só pra volta ao RunBeat
      // (visibilitychange) ou pros botões Próxima/Anterior.
      return;
    }
    // Não trava o loop — tenta de novo em breve (ex. dispositivo Spotify
    // pode ter ficado inativo temporariamente, ou muitas faixas quebradas
    // seguidas, além do limite transparente acima).
    endOfTrackTimer = setTimeout(playNextAndSchedule, RETRY_AFTER_ERROR_MS);
  }
}

// --- Reserva na fila do Spotify (tela bloqueada) ---

// Faixas que não devem ser escolhidas agora: as já tocadas e as que estão
// na reserva da fila do Spotify (vão tocar se a tela bloquear).
function notPlayable() {
  return queuedReserve.length ? new Set([...playedIds, ...queuedReserve.map((t) => t.id)]) : playedIds;
}

// Escolhe uma faixa pra reserva com o mesmo critério da troca normal (modo
// fixo: faixa de BPM; automático: cadência atual), sem repetir as já
// tocadas nem as que já estão na reserva.
function pickReserveTrack() {
  const exclude = new Set([...playedIds, ...queuedReserve.map((t) => t.id)]);
  if (activeMode === "fixed") return pickFixedTrack(exclude, { allowRestart: false });
  const cadence = tracker?.getCurrentSpm() || lastMatchCadence || 0;
  if (!cadence) return null; // sem cadência medida ainda, não dá pra escolher bem
  return pickTrackForCadence(bpmPool, cadence, exclude, FIXED_PACE_OPTIONS);
}

// Completa a reserva até `target` faixas. Erros não aparecem na tela: a
// reserva é só um plano B, a troca normal de faixa continua igual.
async function topUpQueueReserve(target, { keepalive = false } = {}) {
  if (!runActive || runPaused || reserveBusy || !bpmPool?.length) return;
  reserveBusy = true;
  try {
    while (runActive && !runPaused && queuedReserve.length < target) {
      const track = pickReserveTrack();
      // Pool esgotado (o matcher recomeça e devolveria uma repetida): para.
      if (!track || track.id === currentTrackId || queuedReserve.some((t) => t.id === track.id)) break;
      await api.queueTrackUri(track.uri, { keepalive });
      // Não conta como "tocada" ainda: só quando tocar de fato (ver
      // adoptReserveTrackIfPlaying). Se o Spotify esvaziar a fila, a faixa
      // volta a ficar disponível — importante com poucas faixas na seleção.
      queuedReserve.push(track);
      queuedThisRun.push(track);
    }
  } catch (err) {
    console.warn("Falha ao pôr faixa na fila do Spotify:", err.message);
  } finally {
    reserveBusy = false;
  }
}

// Depois de o RunBeat mandar tocar uma faixa (PUT play), o Spotify pode
// esvaziar a fila — e a reserva que o app achava que estava lá some. Aí o
// "próxima" da tela bloqueada caía na faixa seguinte do álbum. Por isso,
// confere a fila de verdade, tira da reserva o que não está mais lá e
// completa de novo.
async function refreshQueueReserve() {
  // Só confere as faixas que já estavam na reserva antes da leitura: as que
  // entrarem enquanto a leitura está em andamento (ex. a tela bloqueou logo
  // depois da troca) não aparecem nessa resposta e não podem ser descartadas.
  const checked = [...queuedReserve];
  if (checked.length) {
    try {
      const upcoming = (await api.getQueue())?.queue || [];
      const missing = checked.filter((t) => !upcoming.some((item) => isSameTrack(item, t)));
      queuedReserve = queuedReserve.filter((t) => !missing.includes(t));
    } catch (err) {
      console.warn("Não deu pra ler a fila do Spotify:", err.message);
    }
  }
  await topUpQueueReserve(VISIBLE_QUEUE_RESERVE);
}

// Ao voltar pro app: se o Spotify está tocando uma faixa da reserva (a tela
// ficou bloqueada e a fila foi andando), o RunBeat assume essa faixa —
// atualiza a tela, o histórico e agenda a troca pelo que falta dela.
// Devolve true quando assumiu.
async function adoptReserveTrackIfPlaying(knownState) {
  if (!queuedThisRun.length) return false;
  let state = knownState;
  if (state === undefined) {
    try {
      state = await api.getPlaybackState();
    } catch {
      return false;
    }
  }
  const item = state?.item;
  if (!item || !runActive || runPaused) return false;
  // Compara também por nome + artista: o Spotify às vezes toca a faixa da
  // fila com outro ID (versão do país da conta), e aí a reserva não era
  // reconhecida — o app trocava de música na volta e, com o Spotify em
  // segundo plano, o comando podia falhar e mostrar o aviso de sync.
  const idx = queuedReserve.findIndex((t) => isSameTrack(item, t));
  let consumed;
  if (idx >= 0) {
    consumed = queuedReserve.splice(0, idx + 1);
  } else {
    // Faixa nossa que já não constava da reserva (ver queuedThisRun): assume
    // do mesmo jeito em vez de trocar a música que está tocando.
    const known = queuedThisRun.find((t) => isSameTrack(item, t));
    if (!known) return false;
    consumed = [known];
  }
  const track = consumed[consumed.length - 1];
  ++playRequestSeq; // descarta qualquer troca que estivesse em andamento
  clearTimeout(endOfTrackTimer);
  history.push(...consumed);
  for (const t of consumed) playedIds.add(t.id);
  currentTrackId = track.id;
  if (track.levelPos) fixedLevelPos = track.levelPos;
  renderTrackInfo(track);
  startBeatPulse(track.effectiveBpm);
  updateBpmRatioBadge(track);
  const durationMs = track.durationMs || FALLBACK_TRACK_DURATION_MS;
  scheduleTrackChangeIn(Math.max(durationMs - (state.progress_ms || 0), 0));
  topUpQueueReserve(VISIBLE_QUEUE_RESERVE);
  return true;
}

// Mesma faixa, mesmo que o Spotify toque outra forma dela (outro ID no país
// da conta, ou remaster com o mesmo nome).
const baseSongName = (name) => String(name ?? "").toLowerCase().split(" - ")[0].replace(/\s*[([].*$/, "").trim();
function isSameTrack(item, track) {
  if (!item || !track) return false;
  if (item.id === track.id || item.linked_from?.id === track.id) return true;
  const firstArtist = String(track.artist ?? "").split(",")[0].trim().toLowerCase();
  return (
    baseSongName(item.name) === baseSongName(track.name) &&
    String(item.artists?.[0]?.name ?? "").toLowerCase() === firstArtist
  );
}

// Ao voltar pro RunBeat (ou quando o timer da troca dispara atrasado porque
// o app ficou congelado), sincroniza com o que o Spotify está tocando de
// verdade em vez de confiar só no relógio do app:
//   - ainda é a faixa atual → só reagenda a troca pelo que falta dela
//     (progress_ms), sem trocar de música;
//   - é uma faixa da reserva da fila → assume essa faixa;
//   - não deu pra saber → cai na conta pela duração, como antes.
let resyncBusy = false;
async function resyncWithSpotify() {
  if (!runActive || runPaused || resyncBusy) return;
  resyncBusy = true;
  clearTimeout(endOfTrackTimer);
  try {
    let state = null;
    try {
      state = await api.getPlaybackState();
    } catch (err) {
      console.warn("Não deu pra ler o estado do Spotify na volta:", err.message);
    }
    if (!runActive || runPaused) return;
    const current = history[history.length - 1];
    if (state?.item && current && current.id === currentTrackId && isSameTrack(state.item, current)) {
      const durationMs = state.item.duration_ms || current.durationMs || FALLBACK_TRACK_DURATION_MS;
      scheduleTrackChangeIn(Math.max(durationMs - (state.progress_ms || 0), 0));
      return;
    }
    if (state && (await adoptReserveTrackIfPlaying(state))) return;
    if (trackSegmentStartedAt == null || trackRemainingMs == null) return;
    const elapsed = Date.now() - trackSegmentStartedAt;
    const left = trackRemainingMs - elapsed;
    if (left - END_OF_TRACK_LEAD_MS <= 0) {
      playNextAndSchedule().catch((err) => showRunError(err.message));
    } else {
      scheduleTrackChangeIn(left);
    }
  } finally {
    resyncBusy = false;
  }
}

async function skipToNext() {
  clearTimeout(endOfTrackTimer);
  await playNextAndSchedule();
}

async function skipToPrevious() {
  if (history.length < 2) return; // nada antes da faixa atual
  clearTimeout(endOfTrackTimer);
  history.pop(); // remove a atual
  const previousTrack = history[history.length - 1];
  const requestId = ++playRequestSeq;
  try {
    const applied = await playSpecificTrack(previousTrack, requestId);
    if (!applied) return;
    scheduleEndOfTrack(previousTrack);
    refreshQueueReserve();
  } catch (err) {
    if (requestId !== playRequestSeq) return;
    showRunError(err.message);
    if (err.code === "NO_ACTIVE_DEVICE") showNoDeviceLink(previousTrack);
  }
}

// --- "Faixa Bônus" ---

// Aceita um link completo (https://open.spotify.com/track/<id>?...),
// o esquema "spotify:track:<id>", ou só o ID cru — o que o usuário colar.
function extractSpotifyTrackId(input) {
  const trimmed = input.trim();
  const match = trimmed.match(/track[/:]([A-Za-z0-9]{22})/);
  if (match) return match[1];
  return /^[A-Za-z0-9]{22}$/.test(trimmed) ? trimmed : null;
}

function showBoostError(message) {
  el.boostError.textContent = message;
  el.boostError.hidden = !message;
}

function updateBoostUi() {
  el.boostConfigure.hidden = !!boostTrack;
  el.boostConfigured.hidden = !boostTrack;
  el.boostBtn.disabled = !boostTrack || !runActive;
}

function loadBoostTrack() {
  const raw = localStorage.getItem(STORAGE_KEYS.boostTrack);
  boostTrack = raw ? JSON.parse(raw) : null;
  updateBoostUi();
}

// Resolve nome/artista/BPM na hora de salvar (não no toque do botão) —
// assim o botão em si é instantâneo, sem esperar nenhuma chamada de API.
async function saveBoostTrack() {
  const id = extractSpotifyTrackId(el.boostTrackInput.value);
  if (!id) {
    showBoostError(t("boostInvalidLink"));
    return;
  }
  el.boostSaveBtn.disabled = true;
  showBoostError("");
  try {
    const meta = await api.getTrack(id);
    const { tracks } = await buildBpmPool([meta]);
    if (tracks.length === 0 || !tracks[0].tempo) {
      showBoostError(t("boostNoTempo"));
      return;
    }
    boostTrack = tracks[0];
    localStorage.setItem(STORAGE_KEYS.boostTrack, JSON.stringify(boostTrack));
    resetBoostInput();
    updateBoostUi();
  } catch (err) {
    showBoostError(t("genericErrorPrefix", { message: err.message }));
  } finally {
    el.boostSaveBtn.disabled = false;
  }
}

// No iPhone, chacoalhar o aparelho oferece "Desfazer colagem/digitação"
// (Agitar para Desfazer) enquanto houver uma edição de texto no histórico
// da página — e correndo o celular chacoalha o tempo todo (o aviso ainda
// trava a página enquanto está aberto). Por isso o link não é colado nem
// digitado no campo: o botão "Colar link" lê a área de transferência e o
// app preenche o campo por código, o que não entra nesse histórico.
// Só se o navegador não deixar ler a área de transferência o campo é
// liberado para colar à mão (e aí "Salvar").
let boostManual = false;

async function onBoostButton() {
  if (boostManual) {
    await saveBoostTrack();
    return;
  }
  let text = "";
  try {
    text = await navigator.clipboard.readText();
  } catch {
    enableBoostManual();
    return;
  }
  el.boostTrackInput.value = (text || "").trim();
  await saveBoostTrack();
}

function enableBoostManual() {
  boostManual = true;
  el.boostTrackInput.readOnly = false;
  el.boostSaveBtn.dataset.i18n = "boostSaveBtn";
  el.boostSaveBtn.textContent = t("boostSaveBtn");
  el.boostTrackInput.focus();
}

function resetBoostInput() {
  const old = el.boostTrackInput;
  old.blur();
  const fresh = old.cloneNode(false);
  fresh.value = "";
  fresh.readOnly = true;
  old.replaceWith(fresh);
  el.boostTrackInput = fresh;
  fresh.addEventListener("click", onBoostInputTap);
  boostManual = false;
  el.boostSaveBtn.dataset.i18n = "boostPasteBtn";
  el.boostSaveBtn.textContent = t("boostPasteBtn");
}

// Tocar no campo (só leitura) faz o mesmo que "Colar link".
function onBoostInputTap() {
  if (!boostManual) onBoostButton();
}

function forgetBoostTrack() {
  boostTrack = null;
  localStorage.removeItem(STORAGE_KEYS.boostTrack);
  updateBoostUi();
}

// Toca a Faixa Bônus por cima da faixa atual — mesma mecânica de
// playSpecificTrack()/scheduleEndOfTrack() usada pra qualquer troca normal,
// só que a faixa já vem pronta (fixa) em vez de escolhida pelo matcher.
// Depois que ela termina, a troca automática volta ao normal sozinha.
async function triggerBoost() {
  if (!boostTrack || !runActive) return;
  clearTimeout(endOfTrackTimer);
  const requestId = ++playRequestSeq;
  const track = { ...boostTrack, source: t("boostTrackSource"), effectiveBpm: boostTrack.tempo, bpmRatio: 1 };
  try {
    const applied = await playSpecificTrack(track, requestId);
    if (!applied) return;
    history.push(track);
    playedIds.add(track.id);
    scheduleEndOfTrack(track);
    refreshQueueReserve();
  } catch (err) {
    if (requestId !== playRequestSeq) return;
    showRunError(err.message);
    if (err.code === "NO_ACTIVE_DEVICE") showNoDeviceLink(track);
  }
}

// Modo automático: só começa a tocar quando tiver uma primeira leitura
// confiável de cadência (no início da corrida o acelerômetro ainda não tem
// dado suficiente na janela deslizante). Modo fixo: começa na hora, o valor
// já é conhecido de antemão.
function waitForFirstCadence() {
  if (activeMode === "fixed") {
    playNextAndSchedule();
    return;
  }
  // Sem nenhum passo detectado ainda depois de um tempo — provavelmente o
  // usuário só ainda não começou a se mexer. Um aviso evita deixar a tela
  // parada sem explicação nenhuma enquanto isso.
  cadenceWaitHintTimer = setTimeout(() => {
    el.cadenceWaitHint.hidden = false;
  }, CADENCE_WAIT_HINT_DELAY_MS);
  bootstrapTimer = setInterval(() => {
    if (tracker.getCurrentSpm() > 0) {
      clearInterval(bootstrapTimer);
      clearCadenceWaitHint();
      playNextAndSchedule();
    }
  }, CADENCE_DISPLAY_INTERVAL_MS);
}

function clearCadenceWaitHint() {
  clearTimeout(cadenceWaitHintTimer);
  el.cadenceWaitHint.hidden = true;
}

// SVG elements não refletem a propriedade `.hidden` pro atributo HTML
// (ao contrário de elementos HTML normais), então setAttribute/
// removeAttribute é usado direto pra garantir que o seletor CSS
// `[hidden]` realmente funcione nesses ícones.
function setSvgHidden(svg, hidden) {
  if (hidden) svg.setAttribute("hidden", "");
  else svg.removeAttribute("hidden");
}

function setPlayPauseIcon(isPlaying) {
  setSvgHidden(el.iconPlay, isPlaying);
  setSvgHidden(el.iconPause, !isPlaying);
  el.playPauseLabel.textContent = isPlaying ? t("pauseLabel") : t("playLabel");
}

function startRun() {
  activeMode = el.modeSelect.value;
  fixedRange = activeMode === "fixed" ? currentFixedRange() : null;
  fixedLevelPos = activeMode === "fixed" ? levelPosForSelection() : null;

  // Sempre inicia o sensor, mesmo começando em ritmo fixo — assim dá pra
  // alternar pro modo automático a qualquer momento durante a corrida.
  tracker = new CadenceTracker();
  tracker.start();

  currentTrackId = null;
  playedIds.clear();
  history = [];
  // Faixas de uma corrida anterior podem continuar na fila do Spotify (a API
  // não permite tirar), mas não contam mais como reserva desta corrida.
  queuedReserve = [];
  queuedThisRun = [];
  runActive = true;
  runPaused = false;
  trackRemainingMs = null;
  trackSegmentStartedAt = null;
  setPlayPauseIcon(true);
  el.prevBtn.hidden = false;
  el.nextBtn.hidden = false;
  updateBoostUi(); // libera o botão "Faixa Bônus", que fica desabilitado até a corrida começar
  showRunError("");
  hideNoDeviceLink();
  el.warmupRow.hidden = true;
  // A corrida já começou — Play/Pause virou o controle principal da tela,
  // não faz mais sentido ficar esmaecido (mesmo se o usuário nunca tiver
  // usado o "Spotify sync") nem pulsando (já foi apertado, não precisa mais
  // chamar atenção).
  setSyncHighlight(false);
  el.playPauseBtn.classList.remove("is-attention");
  requestWakeLock();
  displayTimer = setInterval(updateCadenceDisplay, CADENCE_DISPLAY_INTERVAL_MS);
  sessionStart({ getSpm: () => tracker?.getCurrentSpm() ?? 0 });
  waitForFirstCadence();
}

// "Terminar corrida": encerra tudo (sensor, GPS, troca de faixa, pulso,
// Spotify), salva o registro no Histórico e mostra a tela "Corrida
// concluída". O player volta pro "Spotify sync" pra uma próxima.
function endRun() {
  if (!runActive) return;
  if (!window.confirm(t("endRunConfirm"))) return;
  const record = sessionFinish();
  runActive = false;
  runPaused = false;
  playRequestSeq++;
  clearInterval(displayTimer);
  clearInterval(bootstrapTimer);
  clearCadenceWaitHint();
  clearTimeout(endOfTrackTimer);
  noDeviceRetryPending = false;
  tracker?.stop();
  tracker = null;
  stopAudiblePulse();
  api.pausePlayback().catch((err) => console.warn("Falha ao pausar no Spotify:", err.message));
  releaseWakeLock();
  setPlayPauseIcon(false);
  el.prevBtn.hidden = true;
  el.nextBtn.hidden = true;
  currentEffectiveBpm = null;
  el.cadenceLiveValue.textContent = "—";
  el.beatBpmValue.textContent = "—";
  el.bpmRatioBadge.hidden = true;
  showRunError("");
  hideNoDeviceLink();
  updateBoostUi();
  // Volta pro "Spotify sync" (não pro Play): até a próxima corrida a
  // sincronização com o Spotify costuma se perder de qualquer jeito.
  el.warmupRow.hidden = false;
  el.playPauseBtn.classList.remove("is-attention");
  setSyncHighlight(true);
  if (record) {
    showRunSummary(record);
    networkRunFinished(record);
  }
}

// "Pause" agora só controla a música — pausa o Spotify de verdade e
// suspende a troca automática de faixa, mas mantém a corrida "ativa"
// (sensor de passos, faixas já tocadas, faixa atual) intacta, pra "Play"
// poder só retomar de onde parou em vez de recomeçar a corrida do zero.
function pauseRun() {
  runPaused = true;
  sessionPause();
  clearInterval(bootstrapTimer);
  clearCadenceWaitHint();
  clearTimeout(endOfTrackTimer);
  if (trackSegmentStartedAt != null && trackRemainingMs != null) {
    const elapsed = Date.now() - trackSegmentStartedAt;
    trackRemainingMs = Math.max(trackRemainingMs - elapsed, 0);
  }
  api.pausePlayback().catch((err) => console.warn("Falha ao pausar no Spotify:", err.message));
  stopAudiblePulse();
  setPlayPauseIcon(false);
}

function resumeRun() {
  runPaused = false;
  sessionResume();
  api.resumePlayback().catch((err) => {
    showRunError(err.message);
    if (err.code === "NO_ACTIVE_DEVICE") showNoDeviceLink({ id: currentTrackId });
  });
  setPlayPauseIcon(true);
  if (currentEffectiveBpm) startAudiblePulse(currentEffectiveBpm);
  // Retoma o agendamento de troca de faixa de onde parou, em vez de
  // recontar a duração inteira da faixa (que já estava parcialmente
  // tocada antes do pause).
  if (trackRemainingMs != null) scheduleTrackChangeIn(trackRemainingMs);
}

// `silentlyConnected`: true quando a conexão já estava valida de uma visita
// anterior (sem o usuário precisar tocar em nada agora) — nesse caso a
// sequência de conclusão do cartão 1 ganha 0,5s a mais antes de avançar pro
// cartão 2, porque não teve nenhuma ação do usuário (login manual, redirect)
// marcando o ritmo — sem isso, a transição acontece rápido demais pra
// perceber o que aconteceu.
async function refreshAuthedUi(silentlyConnected = false) {
  el.connectBtn.hidden = true;
  el.disconnectBtn.hidden = false;
  setStatus(t("connectedStatus"));
  el.connectSummary.textContent = t("connectedSummary");
  // Cartão 1 concluído (já conectado, com ou sem interação do usuário) —
  // avança pro cartão 2 na hora, sem esperar a rede: o usuário precisa ver
  // a espera + o check acontecerem de verdade, mesmo quando o login já
  // estava pronto de antes. O dropdown do cartão 2 termina de se popular
  // assim que loadPlaylistOptions() responder.
  advanceTo("library", { preDelayMs: 500, extraHoldMs: silentlyConnected ? 500 : 0 });
  await loadPlaylistOptions();
  initCurationMode().catch((err) => console.warn("Falha ao checar modo de curadoria:", err.message));
}

function updateLangButtons() {
  el.navLangLabel.textContent = getLang().toUpperCase();
}

// --- Rodapé (menu) ---
// Ritmo e Playlists reabrem o cartão do passo (como tocar no título dele),
// só depois que o passo já foi feito — antes disso o próprio fluxo de
// configuração está mostrando o cartão da vez. Fica marcado em amarelo o
// item do cartão aberto no momento.
const NAV_STEPS = { pace: "navPace", library: "navLibrary" };

function updateBottomNav() {
  for (const [key, btn] of Object.entries(NAV_STEPS)) {
    const state = STEP_CARDS[key].dataset.state;
    const reached = state === "completed" || state === "condensed" || state === "active";
    el[btn].disabled = !reached;
    el[btn].classList.toggle("is-active", runReachedOnce && activeStep === key);
  }
}

function initBottomNav() {
  for (const [key, btn] of Object.entries(NAV_STEPS)) {
    el[btn].addEventListener("click", () => {
      const state = STEP_CARDS[key].dataset.state;
      if (state === "completed" || state === "condensed") advanceTo(key);
    });
  }
  el.navLang.addEventListener("click", () => setLang(getLang() === "pt" ? "en" : "pt"));
  el.navHistory.addEventListener("click", openHistory);
  // Qualquer outro item do rodapé fecha o Histórico/Corrida concluída antes.
  for (const id of ["nav-pace", "nav-library", "nav-tutorial", "help-btn"]) {
    document.getElementById(id).addEventListener("click", closeViews);
  }
  initHistory();
  // "Mais" → Conta do Spotify: reabre o cartão de conexão (conectar/desconectar).
  el.settingsSpotifyAccount.addEventListener("click", () => {
    el.settingsModal.hidden = true;
    advanceTo("connect");
  });
  updateBottomNav();
}

// A maior parte do texto é estática e já é reaplicada sozinha (ver
// applyStaticTranslations em i18n.js, via atributos data-i18n*) — esta
// função só cobre o que é montado em runtime a partir do estado atual do
// app, chamada toda vez que o idioma muda (ver onLanguageChange em init()).
// Alguns estados transitórios raros (uma mensagem de erro pontual já
// ocorrida, o progresso de carregamento de faixas em andamento) não são
// re-traduzidos — ficam na língua em que apareceram até a próxima ação do
// usuário, o que é aceitável por serem passageiros.
function refreshDynamicTexts() {
  if (el.connectBtn.hidden) {
    setStatus(t("connectedStatus"));
    el.connectSummary.textContent = t("connectedSummary");
  } else {
    setStatus(t("notConnected"));
  }

  // As opções "__all__" ("Todos"/"All") são escritas uma vez só, quando a
  // lista é populada (loadPlaylistOptions/populateCatalogGenreOptions) —
  // sem isso ficariam presas na língua de quando a tela foi carregada.
  for (const selectEl of [el.playlistSelect, el.catalogGenreSelect]) {
    const allOpt = Array.from(selectEl.options).find((o) => o.value === "__all__");
    if (allOpt) allOpt.textContent = t("allOption");
  }

  updateMultiselectSummary(el.playlistSelect, el.playlistSummaryBtn, "onePlaylist", "nPlaylists");
  updateMultiselectSummary(el.catalogGenreSelect, el.catalogGenreSummaryBtn, "oneGenre", "nGenres");
  updateLibrarySummary();
  updatePaceSummary();
  if (runActive) updateCadenceDisplay();
  // Lê o atributo, não a propriedade `.hidden` — SVG não reflete os dois
  // de forma confiável em todo navegador (ver setSvgHidden()).
  setPlayPauseIcon(!el.iconPause.hasAttribute("hidden"));

  const lastTrack = history[history.length - 1];
  if (lastTrack) renderTrackInfo(lastTrack);

  // O pop-up de multiseleção (playlists/gêneros) constrói suas linhas a
  // partir do texto das opções na hora que abre (ver renderMultiselectPanel)
  // — se estiver aberto durante a troca de idioma, precisa recriar as
  // linhas (com o texto das opções já atualizado acima) e o título, senão
  // ficam presos na língua de quando foi aberto.
  if (activeMultiselect) {
    const isGenreModal = activeMultiselect.selectEl === el.catalogGenreSelect;
    el.multiselectModalTitle.textContent = isGenreModal ? t("catalogGenresLabel") : "Playlists";
    renderMultiselectPanel(activeMultiselect.selectEl, el.multiselectModalPanel);
  }
}

async function init() {
  initI18n();
  setStatus(t("checkingLogin"));
  updateLangButtons();
  initBottomNav();
  initNetwork();
  if (consumeReopenHistory()) openHistory();
  onLanguageChange(() => {
    updateLangButtons();
    refreshDynamicTexts();
  });

  initOnboarding();
  populatePaceOptions();
  loadBoostTrack();
  // Com a corrida em andamento, a troca de modo/ritmo só vale ao apertar
  // "Continuar" (ver confirmPaceBtn) — antes valia a cada mudança no
  // seletor e trocava a música enquanto o usuário ainda estava escolhendo.
  el.modeSelect.addEventListener("change", () => {
    el.paceGroup.hidden = el.modeSelect.value !== "fixed";
    updatePaceSummary();
  });
  el.paceSelect.addEventListener("change", () => {
    updatePaceSummary();
  });
  el.playlistSelect.addEventListener("change", () => {
    playlistExclusivity.enforce();
    updateCatalogGenreVisibility();
    refreshMultiselectModalIfOpen(el.playlistSelect);
    updateMultiselectSummary(el.playlistSelect, el.playlistSummaryBtn, "onePlaylist", "nPlaylists");
    updateBuildPoolAvailability();
  });
  el.catalogGenreSelect.addEventListener("change", () => {
    genreExclusivity.enforce();
    refreshMultiselectModalIfOpen(el.catalogGenreSelect);
    updateMultiselectSummary(el.catalogGenreSelect, el.catalogGenreSummaryBtn, "oneGenre", "nGenres");
    updateBuildPoolAvailability();
  });

  el.playlistSummaryBtn.addEventListener("click", () => {
    openMultiselectModal(el.playlistSelect, el.playlistSummaryBtn, "Playlists");
  });
  el.catalogGenreSummaryBtn.addEventListener("click", () => {
    openMultiselectModal(el.catalogGenreSelect, el.catalogGenreSummaryBtn, t("catalogGenresLabel"));
  });
  el.multiselectModalPanel.addEventListener("click", (event) => {
    const row = event.target.closest(".multiselect-option");
    if (!row || !activeMultiselect) return;
    const { selectEl } = activeMultiselect;
    const opt = Array.from(selectEl.options).find((o) => o.value === row.dataset.value);
    if (!opt) return;
    opt.selected = !opt.selected;
    selectEl.dispatchEvent(new Event("change"));
  });
  el.warmupBtn.addEventListener("click", warmUpSpotify);
  el.multiselectModalClose.addEventListener("click", closeMultiselectModal);
  el.multiselectModal.addEventListener("click", (event) => {
    if (event.target === el.multiselectModal) closeMultiselectModal();
  });

  // Splash de abertura: ícone em fade-in por ~1,2s, depois some sozinho e
  // revela a tela certa — sem depender de toque nenhum do usuário. O timer
  // já começa a contar aqui, em paralelo com a checagem de login abaixo,
  // pra não somar os dois tempos. A checagem só decide QUAL card mostrar —
  // a decisão de avançar (com a espera + o check) só acontece depois do
  // splash sumir, pra o usuário sempre ver a sequência completa do cartão
  // 1, mesmo quando já estava conectado de antes.
  const minSplashDelay = new Promise((resolve) => setTimeout(resolve, 1200));

  let alreadyConnected = false;
  let justLoggedIn = false;
  let loginErrorMessage = null;
  try {
    justLoggedIn = await auth.handleRedirectCallback();
    alreadyConnected = justLoggedIn || auth.isLoggedIn();
  } catch (err) {
    loginErrorMessage = err.message;
  }

  await minSplashDelay;
  el.splashScreen.classList.add("splash-hide");
  setTimeout(() => {
    el.splashScreen.hidden = true;
  }, 400);

  if (loginErrorMessage) {
    setStatus(t("loginError", { message: loginErrorMessage }));
  } else if (alreadyConnected) {
    // "Silenciosa" = já estava conectado de antes, sem passar pelo redirect
    // de login agora — ver o comentário em refreshAuthedUi.
    refreshAuthedUi(!justLoggedIn).catch((err) => setStatus(t("genericErrorPrefix", { message: err.message })));
  } else {
    setStatus(t("notConnected"));
  }

  el.connectBtn.addEventListener("click", () => {
    auth.startLogin().catch((err) => setStatus(err.message));
  });

  el.disconnectBtn.addEventListener("click", () => {
    auth.logout();
    window.location.reload();
  });

  el.curationModeToggle.addEventListener("change", () => {
    curationModeEnabled = el.curationModeToggle.checked;
    localStorage.setItem(STORAGE_KEYS.curationModeOn, curationModeEnabled ? "1" : "0");
    if (currentTrackId) {
      const lastTrack = history[history.length - 1];
      if (lastTrack) updateCurationButton(lastTrack);
    }
  });

  el.curationDisableBtn.addEventListener("click", async () => {
    const track = history[history.length - 1];
    if (!track) return;
    const willDisable = !el.curationDisableBtn.classList.contains("is-disabled-track");
    el.curationDisableBtn.disabled = true;
    el.curationDisableBtnLabel.textContent = t(willDisable ? "curationDisabling" : "curationEnabling");
    try {
      if (willDisable) {
        await disableTrack(track.id);
        showRunError(t("curationDisabledConfirm"));
        // A faixa que o dono não quer mais ouvir não deve continuar tocando
        // até o fim — troca pra próxima candidata na hora.
        if (track.id === currentTrackId) {
          playNextAndSchedule().catch((err) => showRunError(err.message));
        }
      } else {
        await enableTrack(track.id);
        showRunError(t("curationEnabledConfirm"));
      }
    } catch (err) {
      showRunError(t("curationActionFailed", { message: err.message }));
    } finally {
      updateCurationButton(track);
      refreshDisabledCount();
    }
  });

  el.curationDisabledRow.addEventListener("click", async () => {
    el.curationDisabledModal.hidden = false;
    showCurationDisabledError("");
    el.curationDisabledList.innerHTML = "";
    const loading = document.createElement("p");
    loading.className = "curation-disabled-loading";
    loading.textContent = t("curationDisabledLoading");
    el.curationDisabledList.appendChild(loading);
    try {
      const ids = await getDisabledIds();
      const tracks = await lookupTracksByIds(ids);
      renderDisabledList(tracks);
    } catch (err) {
      el.curationDisabledList.innerHTML = "";
      showCurationDisabledError(t("curationActionFailed", { message: err.message }));
    }
  });

  el.curationDisabledModalClose.addEventListener("click", () => {
    el.curationDisabledModal.hidden = true;
  });

  el.buildPoolBtn.addEventListener("click", () => {
    closeMultiselectModal();
    const isAllMode = Array.from(el.playlistSelect.selectedOptions).some(
      (o) => o.value === "__all__"
    );
    const action = isAllMode ? buildPoolFromEverything() : buildPool();
    action.catch((err) => {
      el.poolProgress.textContent = t("genericErrorPrefix", { message: err.message });
    });
  });

  el.confirmPaceBtn.addEventListener("click", () => {
    // Se a corrida já estiver rolando (usuário reabriu esse cartão só pra
    // trocar de ritmo no meio do caminho), aplica a troca agora — e só se o
    // modo/ritmo mudou de fato; sem mudança, a música atual continua.
    updatePaceSummary();
    applyLiveModeChange();
    advanceTo("run");
  });

  el.playPauseBtn.addEventListener("click", async () => {
    if (runActive && runPaused) {
      resumeRun();
      return;
    }
    if (runActive) {
      pauseRun();
      return;
    }
    try {
      // Pede a permissão sempre, mesmo começando em ritmo fixo — o sensor
      // roda em paralelo pra poder alternar pro modo automático a qualquer
      // momento, sem precisar reiniciar a corrida.
      await requestMotionPermission();
      showRunError("");
      startRun();
    } catch (err) {
      if (!blockedByMotionDenial()) showRunError(err.message);
    }
  });

  el.nextBtn.addEventListener("click", () => {
    skipToNext().catch((err) => showRunError(err.message));
  });
  el.prevBtn.addEventListener("click", () => {
    skipToPrevious().catch((err) => showRunError(err.message));
  });

  el.endRunBtn.addEventListener("click", endRun);

  el.boostSaveBtn.addEventListener("click", () => {
    onBoostButton();
  });
  el.boostTrackInput.addEventListener("click", onBoostInputTap);
  el.boostChangeBtn.addEventListener("click", forgetBoostTrack);
  el.boostBtn.addEventListener("click", () => {
    triggerBoost();
  });

  el.audiblePulseToggle.addEventListener("change", () => {
    audiblePulseEnabled = el.audiblePulseToggle.checked;
    if (audiblePulseEnabled) {
      ensureAudioContext() // precisa iniciar dentro do gesto do toque (iOS)
        .then((ctx) => {
          updateAudioStatus(ctx);
          if (currentEffectiveBpm) startAudiblePulse(currentEffectiveBpm);
        })
        .catch((err) => console.warn("Falha ao iniciar áudio do pulso:", err.message));
    } else {
      stopAudiblePulse();
      el.audioStatus.hidden = true;
    }
  });

  // O Wake Lock é liberado automaticamente pelo navegador quando a aba/app
  // fica em segundo plano (parte do spec) — reconquista sozinho ao voltar,
  // sem precisar que o usuário faça nada.
  document.addEventListener("visibilitychange", () => {
    // Tela bloqueando (ou o app indo pro segundo plano): o iOS vai congelar
    // o RunBeat e a troca de faixa para — completa a reserva na fila do
    // Spotify agora, com a cadência deste momento (ver topUpQueueReserve).
    if (document.visibilityState === "hidden") {
      if (runActive && !runPaused) topUpQueueReserve(LOCKED_QUEUE_RESERVE, { keepalive: true });
      return;
    }
    if (document.visibilityState !== "visible") return;
    // Some a dica/status do "Spotify sync" assim que o usuário volta pro
    // RunBeat — independe da corrida já ter começado (o sync acontece antes
    // do primeiro Play), por isso fica fora do `if (!runActive)` abaixo.
    if (warmupPending) {
      warmupPending = false;
      el.warmupHint.hidden = true;
      el.warmupStatus.hidden = true;
    }
    if (!runActive) return;
    if (!wakeLock) requestWakeLock();
    // O marca-passo pode ter ficado mudo enquanto a tela estava bloqueada (o
    // iOS interrompe o áudio do navegador quando o Spotify troca de faixa):
    // retoma já na volta, e de novo no primeiro toque na tela, que é quando
    // o iOS sempre libera o áudio.
    if (audiblePulseEnabled && currentEffectiveBpm && !runPaused) {
      startAudiblePulse(currentEffectiveBpm).catch(() => {});
      document.addEventListener("pointerdown", resumePulseOnTouch, { once: true });
    }
    // O usuário voltou pro RunBeat depois de abrir o Spotify (ex. pelo link
    // "Spotify sync (clique aqui)") — tenta tocar de novo agora, sem
    // esperar o resto do intervalo de retry automático.
    if (noDeviceRetryPending) {
      clearTimeout(endOfTrackTimer);
      playNextAndSchedule().catch((err) => showRunError(err.message));
      return;
    }
    // Com a tela bloqueada (ou o app em segundo plano por tempo suficiente),
    // o sistema suspende a aba e o setTimeout da troca de faixa (ver
    // scheduleEndOfTrack) para de contar — ele só continua de onde parou
    // quando a aba volta a rodar, o que pode demorar bem mais que o
    // agendado original, ou nem disparar sozinho a tempo. Ao voltar, confere
    // se a faixa atual já deveria ter trocado (pela duração conhecida dela,
    // não por esse timer que pode ter ficado pra trás) e troca na hora, em
    // vez de esperar o navegador decidir quando o timer atrasado dispara.
    // Antes disso, se o Spotify estiver tocando uma faixa da reserva na
    // fila (a tela ficou bloqueada), o RunBeat só assume essa faixa em vez
    // de trocar por outra.
    // Antes, a volta trocava de música só pela conta do relógio do app —
    // e às vezes o timer atrasado disparava junto e trocava a faixa no meio.
    // Agora pergunta ao Spotify o que está tocando (ver resyncWithSpotify).
    resyncWithSpotify();
  });
}

init();
