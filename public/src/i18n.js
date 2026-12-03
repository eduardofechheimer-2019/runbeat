// Tradução PT/EN — dicionário simples por chave, sem biblioteca externa (só
// duas línguas, sem plural complexo nem pluralização por região). `t(key,
// vars)` busca a string na língua atual (com fallback pro PT se faltar
// alguma chave) e substitui "{nome}" pelos valores de `vars`.
//
// Cobre todo texto estático (via atributos `data-i18n*` aplicados em
// `applyStaticTranslations`) e serve de fonte pros textos dinâmicos que o
// app.js/onboarding.js montam em tempo de execução (status, progresso,
// resumo de passo, etc.) — esses últimos precisam ser recalculados na hora
// que o idioma muda, por isso `onLanguageChange` existe: cada módulo com
// texto dinâmico próprio registra uma função de "re-render" que é chamada
// toda vez que `setLang` roda.
import { STORAGE_KEYS } from "./config.js";

const translations = {
  pt: {
    tagline: "Música certa no passo certo.",
    helpAriaLabel: "Configurações",
    langSwitchAriaLabel: "Idioma",

    step1Title: "Conecte ao Spotify",
    checkingLogin: "Verificando login...",
    connectedStatus: "Conectado ao Spotify.",
    notConnected: "Não conectado.",
    loginError: "Erro no login: {message}",
    connectBtn: "Conectar ao Spotify",
    disconnectBtn: "Desconectar do Spotify",
    connectedSummary: "(Conectado)",

    step2Title: "Escolha suas playlists",
    catalogGenresLabel: "Gêneros RunBeat",
    selectPlaceholder: "Selecione",
    loadBpmBtn: "Carregar faixas",
    allOption: "Todos",
    oneItem: "{n} Item",
    nItems: "{n} Items",
    onePlaylist: "{n} playlist",
    nPlaylists: "{n} playlists",
    oneGenre: "{n} gênero",
    nGenres: "{n} gêneros",
    chooseAtLeastOnePlaylist: "Escolha ao menos uma playlist.",
    chooseAtLeastOneGenre: "Escolha ao menos um gênero.",
    fetchingTracks: "Buscando faixas...",
    resolvingBpm: "Resolvendo BPM: {done}/{total}...",
    poolReady: "Pronto: {found} de {total} faixas com BPM encontrado.",
    poolFailuresSuffix: " ({count} fonte(s) não puderam ser lidas: {names})",
    poolFirstFailureReason: " [motivo da 1ª: {message}]",
    poolNoTracksResolved: " Nenhuma faixa teve BPM resolvido.",
    poolDiagnostic: " [Diagnóstico: {diagnostic}]",
    fetchingLibraryPlaylists: "Buscando playlists da biblioteca...",
    fetchingTracksSource: "Buscando faixas: fonte {i}/{total} ({name})...",
    likedSongs: "Músicas Curtidas",
    playlistByOwner: "{name} (de {owner})",
    unknownOwner: "desconhecido",
    genericErrorPrefix: "Erro: {message}",

    step3Title: "Escolha seu ritmo",
    paceLabel: "Ritmo",
    modeAuto: "Automático (minha cadência)",
    modeFixed: "Ritmo fixo",
    paceLevelLabel: "Nível",
    continueBtn: "Continuar",
    autoSummary: "(Automático)",

    audiblePulseTitle: "Marca-Passo Sonoro",
    audiblePulseSubtitle: "Pode interferir no áudio do Spotify — faça o teste.",
    audioBlocked: "🔇 iOS não liberou o som — desmarque e marque de novo, ou confira o interruptor de silêncio",
    audioActive: "🔊 Marca-Passo Sonoro ativo",
    liveDashboardTitle: "Painel em tempo real:",
    spmSubLabel: "Passos por Minuto",
    bpmSubLabel: "Batidas por Minuto",
    lastMeasurementLabel: "Última medição (SPM):",
    targetLabel: "Alvo (SPM):",
    measuring: "medindo...",
    cadenceWaitHint: "🏃 Pode começar a correr! Estamos esperando os primeiros passos.",
    nowPlayingTitle: "Tocando:",
    trackNameLabel: "Música:",
    trackSourceLabel: "Playlist:",
    trackGenreLabel: "Gênero:",
    warmupBtn: "Spotify sync",
    warmupHint: "↖️ Voltar é só tocar em \"‹ RunBeat\"",
    openingSpotify: "Abrindo o Spotify...",
    syncTapAgain: "Pronto! Toque de novo em Spotify Sync para abrir o Spotify.",
    prevAriaLabel: "Faixa anterior",
    nextAriaLabel: "Próxima faixa",
    playLabel: "Play",
    pauseLabel: "Pause",

    boostInputPlaceholder: "Link da faixa bônus",
    boostSaveBtn: "Salvar",
    boostPasteBtn: "Colar link",
    boostChangeBtn: "Trocar",
    boostBtn: "Faixa Bônus",
    boostTrackSource: "Faixa bônus",
    boostInvalidLink: "Link inválido — cole o link de uma faixa do Spotify (ex. https://open.spotify.com/track/...).",
    boostNoTempo: "Não foi possível determinar o BPM dessa música — tente outra.",

    multiselectCloseAriaLabel: "Fechar",

    onboardingNext: "Próximo",
    onboardingSkip: "Pular",
    onboardingTutorialLabel: "Tutorial",
    onboardingWelcome: "Antes de começarmos, entenda o que é e como funciona o RunBeat",
    onboardingIntroLead: "Com RunBeat a música vai seguir o seu ritmo.",
    onboardingIntroSecret: "O segredo? …",
    onboardingBpmTerm: "Batidas<br>por minuto",
    onboardingSpmTerm: "Passos<br>por minuto",
    onboardingBpmBody: "O RunBeat vai tocar músicas com a batida no ritmo da sua corrida.",
    onboardingSeeHow: "Veja como configurar o RunBeat para sua corrida, em 3 passos…",
    onboardingStep1Title: "1. Conectar ao Spotify",
    onboardingStep1Note: "*Caso o app Spotify esteja ativo, esta etapa será concluída automaticamente.",
    onboardingStep2Title: "2. Selecione as Playlists",
    onboardingDemoPlaylists: "1 playlist",
    onboardingDemoGenres: "3 gêneros",
    onboardingDemoLoadTracks: "Carregar faixas",
    onboardingStep3Title: "3. Escolha o ritmo",
    onboardingDone: "Pronto. Tutorial concluído. <span class=\"onboarding-highlight\">Bora começar.</span>",
    onboardingFinish: "Início",
    coachWelcomeTitle: "<span class=\"coach-hl\">A música</span> certa<br>na hora certa",
    coachWelcomeBody: "Sou o coach do RunBeat. Posso te mostrar como tudo funciona antes da primeira corrida.",
    coachStart: "Conhecer o RunBeat",
    coachStartHint: "cerca de 2 min (recomendado)",
    coachSetupOnly: "Só configurar",
    coachReviewNote: "Você pode rever qualquer tema depois",
    coachSkipAll: "Pular tudo",
    coachTopicLabel: "Tema {n} de {total} · {title}",
    coachNext: "Entendi, próximo",
    coachSetupNow: "Configurar agora",
    coachBackToTopics: "Voltar aos temas",
    coachTopicsSubtitle: "Escolha um tema para rever",
    coachClose: "Fechar",
    coachSeeAll: "Ver tudo do início",
    guideExit: "Sair do guia",
    howtoSubtitle: "Como pegar o link da música",
    howtoStep1: "No Spotify, busque a música e toque em <b>···</b> ao lado dela.",
    howtoStep2: "No menu que abrir, toque em <b>Compartilhar</b> (Share).",
    howtoStep3: "Toque em <b>Copiar link</b> (Copy link). Volte ao RunBeat e toque em <b>Colar link</b>, na Faixa Bônus.",
    howtoBack: "Voltar à conversa",
    guideStepLabel: "CONFIGURAÇÃO · {n} DE 3",
    guideLastLabel: "ÚLTIMO PASSO",
    guide_connect: "Toque em Conectar ao Spotify e autorize o RunBeat. Se o Spotify já estiver conectado, esta etapa passa sozinha.",
    guide_library: "Escolha suas playlists. A minha, a \"RunBeat\", com vários gêneros musicais, também está disponível. Pode marcar \"Todos\". Depois toque em Carregar faixas.",
    guide_pace: "Escolha Automático (segue seus passos) ou Ritmo fixo (um nível) e toque em Continuar.",
    guide_sync: "Lembra da ida e volta? Toque em Spotify Sync, volte pelo ◀ RunBeat e aperte Play.",
    guide_play: "Agora é só apertar Play e começar a correr.",
    spotifyNoticeTitle: "Aviso importante",
    spotifyNoticeBody: "Você agora será direcionado ao Spotify, para sincronização. Para voltar, aperte em <strong>“RunBeat”</strong> como ilustrado abaixo.",
    spotifyNoticeOk: "Ok. Entendi.",
    spotifyNoticeImageAlt: "Spotify aberto no iPhone, com a pílula “◀ RunBeat” no canto superior esquerdo para voltar ao RunBeat.",
    playerResync: "Sincronizar novamente",
    settingsTitle: "Configurações",
    settingsReplayTutorial: "Ver tutorial novamente",
    settingsSpotifyDiag: "Diagnóstico do Spotify",

    configureClientId: "Configure SPOTIFY_CLIENT_ID em src/config.js antes de conectar (ver README).",
    spotifyRefusedLogin: "Spotify recusou o login: {error}",
    loginSessionExpired: "Sessão de login expirada, tente conectar novamente.",
    tokenExchangeFailed: "Falha ao trocar código por token (HTTP {status}).",
    tokenRefreshFailed: "Falha ao renovar token (HTTP {status}).",
    notConnectedToSpotify: "Não conectado ao Spotify.",
    spotifyApiFailed: "Spotify API {method} {path} falhou (HTTP {status}): {detail}",
    noActiveDevice: "Nenhum dispositivo Spotify ativo. Toque no botão abaixo pra abrir o Spotify e começar.",
    playbackNotStarted: "O Spotify aceitou o comando, mas não começou a tocar (o app pode estar em segundo plano). Toque no botão abaixo pra abrir o Spotify.",
    trackNotFound: "Faixa não encontrada no Spotify (pode ter sido removida do catálogo): {uri}",
    motionPermissionDenied: "Permissão de sensor de movimento negada.",
    motionDeniedFixed: "Sem acesso ao movimento: as músicas seguem o ritmo fixo, mas o relógio não mede seus passos. Para liberar, feche o app (ou a aba do Safari) por completo, abra de novo e toque em Permitir.",
    motionDeniedHelp: "Sem acesso ao movimento eu não consigo medir seus passos no modo automático. Para liberar, feche o app (ou a aba do Safari) por completo, abra de novo e toque em Permitir. Ou escolha um ritmo fixo.",
    catalogLoadFailed: "Falha ao carregar o Catálogo RunBeat (HTTP {status})",
  },
  en: {
    tagline: "The right song for every step.",
    helpAriaLabel: "Settings",
    langSwitchAriaLabel: "Language",

    step1Title: "Connect to Spotify",
    checkingLogin: "Checking login...",
    connectedStatus: "Connected to Spotify.",
    notConnected: "Not connected.",
    loginError: "Login error: {message}",
    connectBtn: "Connect to Spotify",
    disconnectBtn: "Disconnect from Spotify",
    connectedSummary: "(Connected)",

    step2Title: "Choose your playlists",
    catalogGenresLabel: "RunBeat Genres",
    selectPlaceholder: "Select",
    loadBpmBtn: "Load tracks",
    allOption: "All",
    oneItem: "{n} Item",
    nItems: "{n} Items",
    onePlaylist: "{n} playlist",
    nPlaylists: "{n} playlists",
    oneGenre: "{n} genre",
    nGenres: "{n} genres",
    chooseAtLeastOnePlaylist: "Choose at least one playlist.",
    chooseAtLeastOneGenre: "Choose at least one genre.",
    fetchingTracks: "Fetching tracks...",
    resolvingBpm: "Resolving BPM: {done}/{total}...",
    poolReady: "Ready: {found} of {total} tracks with BPM found.",
    poolFailuresSuffix: " ({count} source(s) could not be read: {names})",
    poolFirstFailureReason: " [1st reason: {message}]",
    poolNoTracksResolved: " No track had its BPM resolved.",
    poolDiagnostic: " [Diagnostic: {diagnostic}]",
    fetchingLibraryPlaylists: "Fetching library playlists...",
    fetchingTracksSource: "Fetching tracks: source {i}/{total} ({name})...",
    likedSongs: "Liked Songs",
    playlistByOwner: "{name} (by {owner})",
    unknownOwner: "unknown",
    genericErrorPrefix: "Error: {message}",

    step3Title: "Choose your pace",
    paceLabel: "Pace",
    modeAuto: "Automatic (my cadence)",
    modeFixed: "Fixed pace",
    paceLevelLabel: "Level",
    continueBtn: "Continue",
    autoSummary: "(Automatic)",

    audiblePulseTitle: "Audible Pacer",
    audiblePulseSubtitle: "May interfere with Spotify's audio — give it a try.",
    audioBlocked: "🔇 iOS didn't let sound through — uncheck and check again, or check the silent switch",
    audioActive: "🔊 Audible Pacer active",
    liveDashboardTitle: "Live Dashboard:",
    spmSubLabel: "Steps Per Minute",
    bpmSubLabel: "Beats Per Minute",
    lastMeasurementLabel: "Last measurement (SPM):",
    targetLabel: "Target (SPM):",
    measuring: "measuring...",
    cadenceWaitHint: "🏃 You can start running! We're waiting for the first steps.",
    nowPlayingTitle: "Now:",
    trackNameLabel: "Track:",
    trackSourceLabel: "Playlist:",
    trackGenreLabel: "Genre:",
    warmupBtn: "Spotify sync",
    warmupHint: "↖️ To come back, just tap \"‹ RunBeat\"",
    openingSpotify: "Opening Spotify...",
    syncTapAgain: "All set! Tap Spotify Sync again to open Spotify.",
    prevAriaLabel: "Previous track",
    nextAriaLabel: "Next track",
    playLabel: "Play",
    pauseLabel: "Pause",

    boostInputPlaceholder: "Bonus track link",
    boostSaveBtn: "Save",
    boostPasteBtn: "Paste link",
    boostChangeBtn: "Change",
    boostBtn: "Bonus Track",
    boostTrackSource: "Bonus track",
    boostInvalidLink: "Invalid link — paste a Spotify track link (e.g. https://open.spotify.com/track/...).",
    boostNoTempo: "Couldn't determine this track's BPM — try another one.",

    multiselectCloseAriaLabel: "Close",

    onboardingNext: "Next",
    onboardingSkip: "Skip",
    onboardingTutorialLabel: "Tutorial",
    onboardingWelcome: "Before we start, here's what RunBeat is and how it works",
    onboardingIntroLead: "With RunBeat, the music follows your rhythm.",
    onboardingIntroSecret: "The secret? …",
    onboardingBpmTerm: "Beats<br>per minute",
    onboardingSpmTerm: "Steps<br>per minute",
    onboardingBpmBody: "RunBeat plays songs with a beat that matches your running pace.",
    onboardingSeeHow: "Here's how to set up RunBeat for your run, in 3 steps…",
    onboardingStep1Title: "1. Connect to Spotify",
    onboardingStep1Note: "*If the Spotify app is active, this step completes automatically.",
    onboardingStep2Title: "2. Select your Playlists",
    onboardingDemoPlaylists: "1 playlist",
    onboardingDemoGenres: "3 genres",
    onboardingDemoLoadTracks: "Load tracks",
    onboardingStep3Title: "3. Choose your pace",
    onboardingDone: "Done. Tutorial complete. <span class=\"onboarding-highlight\">Let's get started.</span>",
    onboardingFinish: "Home",
    coachWelcomeTitle: "<span class=\"coach-hl\">The right song</span><br>at the right time",
    coachWelcomeBody: "I'm the RunBeat coach. I can show you how everything works before your first run.",
    coachStart: "Get to know RunBeat",
    coachStartHint: "about 2 min (recommended)",
    coachSetupOnly: "Just set it up",
    coachReviewNote: "You can review any topic later",
    coachSkipAll: "Skip all",
    coachTopicLabel: "Topic {n} of {total} · {title}",
    coachNext: "Got it, next",
    coachSetupNow: "Set it up now",
    coachBackToTopics: "Back to topics",
    coachTopicsSubtitle: "Pick a topic to review",
    coachClose: "Close",
    coachSeeAll: "See everything from the start",
    guideExit: "Leave the guide",
    howtoSubtitle: "How to get the song link",
    howtoStep1: "In Spotify, search for the song and tap <b>···</b> next to it.",
    howtoStep2: "In the menu that opens, tap <b>Share</b>.",
    howtoStep3: "Tap <b>Copy link</b>. Go back to RunBeat and tap <b>Paste link</b>, in the Bonus Track section.",
    howtoBack: "Back to the chat",
    guideStepLabel: "SETUP · {n} OF 3",
    guideLastLabel: "LAST STEP",
    guide_connect: "Tap Connect to Spotify and authorize RunBeat. If Spotify is already connected, this step completes on its own.",
    guide_library: "Pick your playlists. Mine, \"RunBeat\", with lots of music genres, is available too. You can check \"All\". Then tap Load tracks.",
    guide_pace: "Pick Automatic (follows your steps) or Fixed pace (one level) and tap Continue.",
    guide_sync: "Remember the round trip? Tap Spotify Sync, come back with ◀ RunBeat and press Play.",
    guide_play: "Now just press Play and start running.",
    spotifyNoticeTitle: "Important notice",
    spotifyNoticeBody: "You will now be redirected to Spotify for synchronization. To return, tap <strong>“RunBeat”</strong> as shown below.",
    spotifyNoticeOk: "OK. Got it.",
    spotifyNoticeImageAlt: "Spotify open on iPhone, with the “◀ RunBeat” pill at the top left to return to RunBeat.",
    playerResync: "Sync again",
    settingsTitle: "Settings",
    settingsReplayTutorial: "View tutorial again",
    settingsSpotifyDiag: "Spotify diagnostics",

    configureClientId: "Set SPOTIFY_CLIENT_ID in src/config.js before connecting (see README).",
    spotifyRefusedLogin: "Spotify refused the login: {error}",
    loginSessionExpired: "Login session expired, please try connecting again.",
    tokenExchangeFailed: "Failed to exchange code for token (HTTP {status}).",
    tokenRefreshFailed: "Failed to refresh token (HTTP {status}).",
    notConnectedToSpotify: "Not connected to Spotify.",
    spotifyApiFailed: "Spotify API {method} {path} failed (HTTP {status}): {detail}",
    noActiveDevice: "No active Spotify device. Tap the button below to open Spotify and start.",
    playbackNotStarted: "Spotify accepted the command but didn't start playing (the app may be in the background). Tap the button below to open Spotify.",
    trackNotFound: "Track not found on Spotify (it may have been removed from the catalog): {uri}",
    motionPermissionDenied: "Motion sensor permission denied.",
    motionDeniedFixed: "No motion access: songs follow the fixed pace, but the clock can't measure your steps. To allow it, fully close the app (or the Safari tab), open it again and tap Allow.",
    motionDeniedHelp: "Without motion access I can't measure your steps in automatic mode. To allow it, fully close the app (or the Safari tab), open it again and tap Allow. Or pick a fixed pace.",
    catalogLoadFailed: "Failed to load the RunBeat Catalog (HTTP {status})",
  },
};

let currentLang = localStorage.getItem(STORAGE_KEYS.lang) === "en" ? "en" : "pt";
const listeners = [];

export function t(key, vars) {
  const dict = translations[currentLang] || translations.pt;
  let str = dict[key] ?? translations.pt[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      str = str.split(`{${name}}`).join(value);
    }
  }
  return str;
}

export function getLang() {
  return currentLang;
}

// Chamado por qualquer módulo que tenha texto dinâmico próprio (montado em
// runtime, fora do alcance dos atributos `data-i18n*`) — a função passada é
// chamada toda vez que o idioma muda, pra recalcular esse texto na língua
// nova.
export function onLanguageChange(fn) {
  listeners.push(fn);
}

function applyStaticTranslations() {
  document.documentElement.lang = currentLang === "pt" ? "pt-BR" : "en";
  for (const node of document.querySelectorAll("[data-i18n]")) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll("[data-i18n-html]")) {
    node.innerHTML = t(node.dataset.i18nHtml);
  }
  for (const node of document.querySelectorAll("[data-i18n-aria-label]")) {
    node.setAttribute("aria-label", t(node.dataset.i18nAriaLabel));
  }
  for (const node of document.querySelectorAll("[data-i18n-placeholder]")) {
    node.setAttribute("placeholder", t(node.dataset.i18nPlaceholder));
  }
}

export function setLang(lang) {
  if (lang !== "pt" && lang !== "en") return;
  currentLang = lang;
  localStorage.setItem(STORAGE_KEYS.lang, lang);
  applyStaticTranslations();
  for (const fn of listeners) fn();
}

// Chamado uma vez no carregamento — aplica a língua salva (ou o padrão PT)
// antes de qualquer outra coisa aparecer na tela.
export function initI18n() {
  applyStaticTranslations();
}
