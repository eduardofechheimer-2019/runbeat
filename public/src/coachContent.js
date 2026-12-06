import { IS_ANDROID } from "./platform.js";

// Roteiro do coach do tutorial (ver onboarding.js): 7 temas, cada um uma
// sequência de mensagens. Tipos de mensagem:
//   text  — balão do coach (html simples: <b>)
//   user  — pergunta pronta do usuário (balão amarelo, à direita)
//   clock — cartão "SPM = BPM" como no relógio do app
//   ratio — cartão 1:1 / 1:2
//   steps — lista numerada (items: html)
//   pacer — interruptor do Marca-Passo + legenda
//   bonus — campo de link + botões da Faixa Bônus
//   lock  — lista com ícones da tela bloqueada (items: { icon, html })
// No Android alguns temas trocam texto do iPhone (ver ANDROID_* e
// coachTopics). O texto é conteúdo fixo do app (não vem de usuário), por isso pode ir
// como html.

const PT = [
  {
    title: "O que é o RunBeat",
    msgs: [
      { t: "text", html: "Oi! Eu sou o coach do RunBeat." },
      { t: "text", html: "O RunBeat escolhe músicas que batem no ritmo dos seus passos, enquanto você corre ou caminha." },
      { t: "text", html: "Você escolhe de onde vêm as músicas (suas playlists ou a Playlist RunBeat) e eu cuido do resto." },
      { t: "user", html: "Preciso de algum equipamento?" },
      { t: "text", html: "Só o celular com você e uma conta Spotify Premium. Eu meço seus passos <b>e escolho a música no ritmo certo</b> pelo próprio celular." },
    ],
  },
  {
    title: "SPM = BPM",
    msgs: [
      { t: "text", html: "<b>SPM</b> são os seus passos por minuto." },
      { t: "text", html: "<b>BPM</b> são as batidas por minuto de uma música." },
      { t: "text", html: "Eu meço seus passos pelo celular e toco uma música com o mesmo BPM. Cada passo cai numa batida." },
      { t: "clock", caption: "No <b>relógio</b> do app você vê os dois lado a lado:", spm: "seus SPM", bpm: "BPM da música" },
      { t: "user", html: "E se eu quiser um ritmo fixo?" },
      { t: "text", html: "Dá sim: você escolhe um nível, de Easy Pace a Pro, e eu mantenho as músicas nele." },
    ],
  },
  {
    title: "Escala 1:1 e 1:2",
    msgs: [
      { t: "text", html: "Uma música mais lenta também pode servir. Eu uso duas escalas:" },
      { t: "ratio", one: "1 batida a cada passo", two: "1 batida a cada 2 passos" },
      { t: "text", html: "No 1:2 eu dobro a batida da música no relógio: uma música de 80 BPM aparece como 160. Eu prefiro o 1:1, mas o 1:2 ajuda a variar, e o relógio mostra qual está tocando." },
      { t: "user", html: "E se eu mudar o ritmo no meio?" },
      { t: "text", html: "No automático eu acompanho: a próxima música já vem no seu novo ritmo." },
    ],
  },
  {
    title: "RunBeat e Spotify",
    msgs: [
      { t: "text", html: "Quem escolhe as músicas e a sequência sou eu. Quem toca elas é o Spotify." },
      { t: "text", html: "Por isso, antes de correr, tem uma ida e volta rápida entre telas:" },
      {
        t: "steps",
        items: [
          "Toque em <b>Spotify Sync</b>: você será direcionado ao app do Spotify",
          "Volte pelo link <b>◀ RunBeat</b>, no topo da tela à esquerda",
          "Aperte o <b>Play</b> (se o iPhone pedir acesso ao movimento e à localização, toque em <b>Permitir</b>) e comece a correr",
        ],
      },
      { t: "user", html: "E se o link não aparecer?" },
      { t: "text", html: "É o iPhone que decide quando mostrar. Sem ele, volte deslizando entre os apps." },
    ],
  },
  {
    title: "Marca-passo",
    msgs: [
      { t: "text", html: "Quer ajuda para acertar o passo? Ligue o <b>Marca-Passo Sonoro</b>." },
      { t: "pacer", label: "Marca-Passo Sonoro", caption: "um pulso sonoro a cada batida" },
      { t: "text", html: "Ele acompanha o ritmo da música que está tocando. No 1:2, a batida e o pulso dobram." },
      { t: "user", html: "Não estou ouvindo o pulso." },
      { t: "text", html: "Confira se o iPhone está fora do modo silencioso: ele deixa a música tocar, mas silencia o pulso." },
    ],
  },
  {
    title: "Faixa bônus",
    msgs: [
      { t: "text", html: "Você tem uma música que lhe faz correr mesmo quando seu gás acaba? Guarde ela na <b>Faixa Bônus</b>." },
      { t: "bonus", placeholder: "open.spotify.com/track/…", save: "Colar link", play: "Faixa Bônus" },
      { t: "text", html: "<button type=\"button\" class=\"coach-inline-link\" data-action=\"bonus-howto\">Cole o link</button> da música do Spotify e salve. Na corrida, toque em <b>Faixa Bônus</b> e ela entra na hora." },
      { t: "user", html: "E depois que ela acaba?" },
      { t: "text", html: "Eu volto a escolher pelo seu ritmo, como antes. A bônus fica guardada para a próxima vez." },
    ],
  },
  {
    title: "Tela bloqueada",
    msgs: [
      { t: "user", html: "E se minha tela bloquear?" },
      { t: "text", html: "Pode bloquear a tela! Antes, eu deixo algumas músicas guardadas na fila do Spotify (cerca de 15 min de música)." },
      {
        t: "lock",
        items: [
          { icon: "lock", html: "Bloqueada: as músicas da fila vão começar a ser usadas" },
          { icon: "phone", html: "Desbloqueou: eu sigo da música que estiver tocando" },
          { icon: "next", html: "“Próxima” na tela bloqueada avança uma música da fila" },
        ],
      },
      { t: "user", html: "E se eu mudar o ritmo bloqueado?" },
      { t: "text", html: "Com a tela bloqueada eu não meço seus passos: a fila segue o ritmo de quando você bloqueou." },
      { t: "text", html: "Pronto, essa era a parte difícil. Agora a fácil: vamos configurar juntos, direto no app.", accent: true },
    ],
  },
];

const EN = [
  {
    title: "What RunBeat is",
    msgs: [
      { t: "text", html: "Hi! I'm the RunBeat coach." },
      { t: "text", html: "RunBeat picks songs that match the rhythm of your steps while you run or walk." },
      { t: "text", html: "You choose where the songs come from (your playlists or the RunBeat Playlist) and I take care of the rest." },
      { t: "user", html: "Do I need any gear?" },
      { t: "text", html: "Just your phone with you and a Spotify Premium account. I measure your steps <b>and pick the song at the right pace</b> using the phone itself." },
    ],
  },
  {
    title: "SPM = BPM",
    msgs: [
      { t: "text", html: "<b>SPM</b> is your steps per minute." },
      { t: "text", html: "<b>BPM</b> is a song's beats per minute." },
      { t: "text", html: "I measure your steps with the phone and play a song with the same BPM. Each step lands on a beat." },
      { t: "clock", caption: "The app's <b>clock</b> shows both side by side:", spm: "your SPM", bpm: "song BPM" },
      { t: "user", html: "What if I want a fixed pace?" },
      { t: "text", html: "Sure: pick a level, from Easy Pace to Pro, and I keep the songs in it." },
    ],
  },
  {
    title: "1:1 and 1:2 scale",
    msgs: [
      { t: "text", html: "A slower song can work too. I use two scales:" },
      { t: "ratio", one: "1 beat per step", two: "1 beat every 2 steps" },
      { t: "text", html: "In 1:2 I double the song's beat on the clock: an 80 BPM song shows as 160. I prefer 1:1, but 1:2 adds variety, and the clock shows which one is playing." },
      { t: "user", html: "What if I change pace mid-run?" },
      { t: "text", html: "In automatic mode I follow you: the next song already matches your new pace." },
    ],
  },
  {
    title: "RunBeat and Spotify",
    msgs: [
      { t: "text", html: "I choose the songs and their order. Spotify plays them." },
      { t: "text", html: "So before you run, there's a quick round trip between screens:" },
      {
        t: "steps",
        items: [
          "Tap <b>Spotify Sync</b>: you'll be taken to the Spotify app",
          "Come back with the <b>◀ RunBeat</b> link, at the top left of the screen",
          "Press <b>Play</b> (if the iPhone asks for motion and location access, tap <b>Allow</b>) and start running",
        ],
      },
      { t: "user", html: "What if the link doesn't show up?" },
      { t: "text", html: "The iPhone decides when to show it. Without it, swipe back between apps." },
    ],
  },
  {
    title: "Audible pacer",
    msgs: [
      { t: "text", html: "Want help keeping your step? Turn on the <b>Audible Pacer</b>." },
      { t: "pacer", label: "Audible Pacer", caption: "a sound pulse on every beat" },
      { t: "text", html: "It follows the rhythm of the song that's playing. In 1:2, the beat and the pulse double." },
      { t: "user", html: "I can't hear the pulse." },
      { t: "text", html: "Make sure the iPhone isn't in silent mode: it lets the music play but silences the pulse." },
    ],
  },
  {
    title: "Bonus track",
    msgs: [
      { t: "text", html: "Got a song that keeps you running even when you're out of gas? Save it as your <b>Bonus Track</b>." },
      { t: "bonus", placeholder: "open.spotify.com/track/…", save: "Paste link", play: "Bonus Track" },
      { t: "text", html: "<button type=\"button\" class=\"coach-inline-link\" data-action=\"bonus-howto\">Paste the Spotify song link</button> and save. During the run, tap <b>Bonus Track</b> and it plays right away." },
      { t: "user", html: "And after it ends?" },
      { t: "text", html: "I go back to picking by your pace, as before. The bonus stays saved for next time." },
    ],
  },
  {
    title: "Locked screen",
    msgs: [
      { t: "user", html: "What if my screen locks?" },
      { t: "text", html: "Go ahead and lock it! Before that, I leave a few songs in Spotify's queue (about 15 min of music)." },
      {
        t: "lock",
        items: [
          { icon: "lock", html: "Locked: the queued songs start being used" },
          { icon: "phone", html: "Unlocked: I continue from the song that's playing" },
          { icon: "next", html: "“Next” on the lock screen skips to the next queued song" },
        ],
      },
      { t: "user", html: "What if I change pace while locked?" },
      { t: "text", html: "With the screen locked I can't measure your steps: the queue follows the pace from when you locked." },
      { t: "text", html: "Done, that was the hard part. Now the easy one: let's set things up together, right in the app.", accent: true },
    ],
  },
];

// Android: a volta do Spotify é pelo "voltar" (não há a pílula "◀ RunBeat"),
// não há pedido de permissão de movimento nem modo silencioso.
const ANDROID = {
  pt: {
    3: {
      msgs: [
        { t: "text", html: "Quem escolhe as músicas e a sequência sou eu. Quem toca elas é o Spotify." },
        { t: "text", html: "Por isso, antes de correr, tem uma ida e volta rápida entre telas:" },
        {
          t: "steps",
          items: [
            "Toque em <b>Spotify Sync</b>: você será direcionado ao app do Spotify",
            "Volte pro RunBeat pelo <b>voltar</b> do Android ou pela troca de apps",
            "Aperte o <b>Play</b> (se o celular pedir acesso à localização, toque em <b>Permitir</b>) e comece a correr",
          ],
        },
        { t: "user", html: "E se o voltar não me levar pro RunBeat?" },
        { t: "text", html: "Abra a troca de apps (o botão de apps recentes, ou deslize de baixo pra cima e segure) e toque no RunBeat." },
      ],
    },
    4: { replace: { 4: { t: "text", html: "Confira o volume de mídia do celular: o pulso sai pelo mesmo volume da música." } } },
  },
  en: {
    3: {
      msgs: [
        { t: "text", html: "I choose the songs and their order. Spotify plays them." },
        { t: "text", html: "So before you run, there's a quick round trip between screens:" },
        {
          t: "steps",
          items: [
            "Tap <b>Spotify Sync</b>: you'll be taken to the Spotify app",
            "Come back to RunBeat with Android's <b>back</b> or the app switcher",
            "Press <b>Play</b> (if the phone asks for location access, tap <b>Allow</b>) and start running",
          ],
        },
        { t: "user", html: "What if back doesn't take me to RunBeat?" },
        { t: "text", html: "Open the app switcher (recent apps button, or swipe up from the bottom and hold) and tap RunBeat." },
      ],
    },
    4: { replace: { 4: { t: "text", html: "Check the phone's media volume: the pulse plays at the same volume as the music." } } },
  },
};

function forAndroid(topics, lang) {
  const patch = ANDROID[lang === "en" ? "en" : "pt"];
  return topics.map((topic, i) => {
    const p = patch[i];
    if (!p) return topic;
    if (p.msgs) return { ...topic, msgs: p.msgs };
    const msgs = topic.msgs.map((m, j) => p.replace?.[j] ?? m);
    return { ...topic, msgs };
  });
}

const ANDROID_PT = forAndroid(PT, "pt");
const ANDROID_EN = forAndroid(EN, "en");

export function coachTopics(lang) {
  if (IS_ANDROID) return lang === "en" ? ANDROID_EN : ANDROID_PT;
  return lang === "en" ? EN : PT;
}
