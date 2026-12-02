# RunBeat

App PWA independente que casa, em tempo real, a cadência de passos da sua
corrida/caminhada com o andamento (BPM) das músicas — e troca a faixa
sozinho no Spotify quando o ritmo muda, sem precisar escolher música na mão.

**Status: fase 1 validada em teste real** — login, resolução de BPM, leitura
de cadência e troca automática de faixa testados numa corrida de verdade.

## Identidade visual

Paleta oficial (definida a partir do moodboard de marca, com os 6 papéis de
cor nomeados) em variáveis CSS (`:root` em `style.css`):

| Papel     | Uso                                 | Cor       |
|-----------|--------------------------------------|-----------|
| Principal | Destaque/ação — `--accent`           | `#fddc06` |
| Fundo     | Fundo do app — `--bg`                | `#15181c` |
| Texto     | Texto secundário — `--muted`         | `#8a8d92` |
| Suporte   | Texto principal — `--fg`             | `#eae9e9` |
| Sucesso   | Conectado/ativo — `--success`        | `#29c34f` |
| Alerta    | Bônus/avisos — `--danger`            | `#fa4343` |

O tom "Texto" do moodboard original (`#4a4c4f`) foi clareado pra `#8a8d92`:
usado ao pé da letra como cor de texto sobre o fundo escuro, o contraste
ficava em ~2:1 (abaixo do mínimo de 4.5:1 do WCAG AA pra texto normal); a
versão clareada mantém o mesmo tom acinzentado "frio" e passa a ~5.3:1.

Tipografia "Inter" (texto corrido, via Google Fonts) e "Poppins" (itálico
bold — `--font-display`, nos títulos e no nome "RunBeat"), no lugar da
"Archivo" anterior. Fundo com textura marmorizada preta (imagem em
`public/img/bg-marble.webp`). Os cartões (seções) têm fundo semitransparente
com desfoque (`backdrop-filter`), deixando a textura do fundo aparecer
sutilmente atrás do conteúdo. O logo (`img/logo-mark.png`) — o boneco
correndo com linhas de movimento e a nota musical, recortado do ícone
oficial do app com fundo transparente — aparece ao lado do nome "RunBeat"
no cabeçalho, que fica com um respiro extra no topo
(`env(safe-area-inset-top)`) pra não ficar atrás do relógio/notch do
celular. O botão de ajuda (antes um "?") agora usa um ícone de engrenagem.

O ícone do app (tela de início, splash, favicon) foi trocado pelo ícone
oficial da marca: quadrado preto com borda amarela arredondada, o mesmo
boneco correndo + nota musical, e o nome "RunBeat" por extenso embaixo.
Os arquivos quadrados (`apple-touch-icon*.png`, `icon-120/152/167/180/
192.png`) são versões achatadas/opacas dele (sem canal alpha — exigência do
iOS, ver comentário em `index.html`); só o `icon-512.png` (splash e
manifest) mantém a transparência original nos cantos arredondados.

O painel da tela de corrida ("Painel em tempo real") foi reformulado num
layout de duas colunas — SPM (cadência real) à esquerda, BPM (batida da
faixa) à direita, separadas por um traço vertical — com os números bem
maiores que o resto do texto do cartão. A cadência real muda de cor
(verde/amarelo/vermelho) comparando com a batida da faixa tocando (ver
`updateLiveCadenceColor` em `app.js`). O Marca-Passo Sonoro usa um
interruptor estilo iOS no lugar do checkbox nativo.

## Idioma

Um seletor **PT/EN** no cabeçalho (ao lado do "?") troca todo o texto do
app — telas, onboarding e mensagens de erro — entre português e inglês na
hora, sem recarregar a página. A escolha fica salva (`localStorage`) e
persiste entre visitas. O dicionário e a lógica de troca ficam em
`src/i18n.js`; texto estático usa atributos `data-i18n`/`data-i18n-html`/
`data-i18n-aria-label` no HTML, e texto montado em runtime (status,
resumos de passo, progresso) chama `t(chave, variáveis)` direto no JS.

## Abrindo o app

Toda vez que o app abre, aparece por ~1,2s uma tela de splash com o ícone do
RunBeat em fade-in no meio da tela — depois some sozinha, sem precisar de
toque nenhum, revelando o cabeçalho e o cartão 1, já nas posições finais
deles na página (sem nenhuma dança de centralização/recuo do cabeçalho).

Depois disso, os 4 cartões (Conectar, Músicas, Ritmo, Corrida) ficam
empilhados na mesma página, um de cada vez em destaque, sempre com a mesma
sequência de transição: assim que a ação final do passo acontece, o app
mostra um flash de confirmação (✓ verde) — ainda com a aparência normal, em
destaque — por **1,5s**, e **só depois** desse 1,5s o cartão recua "sem
destaque" (cinza, controles desabilitados) e o próximo aparece. Os dois
nunca acontecem ao mesmo tempo — o próximo cartão só é revelado depois que
o anterior termina de recuar, pra sequência ficar clara e perceptível, não
uma trocação instantânea:

1. **Cartão 1 — Conectar ao Spotify.** Só esse botão. Se a conta já estava
   conectada de uma visita anterior, o cartão passa pela mesma sequência
   (check, 1,5s, recuo) mostrando "Conectado ao Spotify" — o usuário sempre
   vê a confirmação, mesmo sem precisar tocar em nada.
2. **Cartão 2 — Escolha as Playlists.** Um multiseletor próprio (não o
   "N Items"/"..." nativo do iOS pra `<select multiple>`, que não dá pra
   estilizar nem traduzir) decide a fonte: campo fechado por padrão
   ("Selecione"), tocar nele abre um **pop-up modal** com a lista de
   marcar/desmarcar (cada linha tem um checkbox próprio ao lado do texto, além
   de destacar a linha inteira com a cor de destaque quando marcada) — fecha
   pelo "✕", tocando fora dele, ou automaticamente ao analisar o BPM. Sempre
   começa em branco (nenhuma opção pré-marcada, nem de uma visita anterior) —
   e o botão "Carregar BPM" só libera depois de uma
   escolha explícita (não existe "nada marcado = tudo incluído" em lugar
   nenhum). As opções: "Todos" (primeira, exclusiva — marcar ela desmarca
   qualquer playlist específica, e vice-versa; junta toda a biblioteca do
   Spotify E a Playlist RunBeat inteira de uma vez), "Playlist RunBeat" (o
   Catálogo, sozinho), e as playlists de propriedade do próprio usuário
   (playlists de outras contas que ele só segue/colabora não aparecem na
   lista, embora continuem incluídas em "Todos") — todas atrás de um botão
   único ("Carregar BPM"). O painel de gêneros do
   Catálogo (dentro desse mesmo cartão, só quando "Playlist RunBeat" está
   marcada sozinha) segue o mesmo formato de pop-up, com sua própria opção
   "Todos" exclusiva — e também exige uma escolha explícita antes de liberar
   o botão. Assim que o pool sai com alguma faixa, esse cartão também recua e
   o cartão 3 assume.
3. **Cartão 3 — Escolha o ritmo.** Último cartão — um botão **"Continuar"**
   recua ele também e revela o cartão de corrida. Nesse momento os cartões
   1, 2 e 3 **condensam** juntos numa linha cada (só o título, sem o
   conteúdo interno) no topo da tela, bem mais estreitos/juntos que o
   cartão normal (padding e espaçamento reduzidos) — libera o máximo de
   espaço pro cartão de corrida, que é o que importa nesse momento — cada
   título condensado ganha um resumo curto em verde do que foi escolhido
   nele (ex. "Conectado", "2 Items", "Automático"/nome do nível), pra
   lembrar a configuração sem precisar reabrir o cartão.
4. **Cartão de corrida.** Um título **"Painel em tempo real:"** ("Live
   Dashboard:" em EN) antecede o card do "Marca-Passo Sonoro" — os dois só
   aparecem juntos depois que a primeira faixa começa a tocar. O card é um
   painel de duas colunas lado a lado, separadas por um traço vertical:
   **SPM** (cadência real, com a legenda "Passos por Minuto" abaixo) à
   esquerda, **BPM** (batida da faixa tocando, "Batidas por Minuto") à
   direita — cada número num tamanho bem maior que o rótulo acima dele
   (`overflow:hidden`+`ellipsis` como rede de segurança pro caso raro de não
   caber). A cor do número de SPM muda comparando com o BPM da faixa:
   **verde** se já alcançou/passou a batida, **amarelo** se está até 10 SPM
   abaixo, **vermelho** se mais que isso (`updateLiveCadenceColor` em
   app.js) — fica na cor padrão (amarelo) enquanto não há cadência real nem
   faixa tocando ainda. Abaixo das colunas, separado por um traço fino, fica
   a última medição/alvo (SPM — usada pra escolher a faixa atual no modo
   automático, ou o alvo fixo no modo ritmo fixo), e mais abaixo o
   "Marca-Passo Sonoro" com um interruptor estilo iOS (em vez de um
   checkbox nativo). Fora desse card mas ainda na mesma seção, fica
   "Tocando" — música, playlist/fonte de onde ela veio, e o gênero (linha
   própria, só aparece quando é uma faixa do Catálogo RunBeat), com um
   ícone do Spotify ao lado — cada linha fica sempre numa só, cortando com
   "..." no fim se o nome for longo demais pra caber (em vez de quebrar pra
   uma segunda linha). Os controles: um botão central **▶ Play / ⏸ Pause** com
   **⏮ Anterior** / **⏭ Próxima** ao lado, que só aparecem depois que a
   corrida começa. Antes do primeiro toque, assim que o usuário volta do
   "Spotify sync" (ver item 6), o Play pulsa de forma bem chamativa (cresce
   ~8% e volta, com um brilho grande ao redor, ver `.play-pause-btn.is-
   attention`/`@keyframes play-pulse` no CSS) — o Spotify já pode estar
   tocando uma faixa de aquecimento sozinho nesse momento, então o pulso
   precisa deixar claro que precisa apertar logo. O primeiro toque em "Play"
   começa a corrida de verdade (sensor de passos, primeira faixa) e o pulso
   para de vez; depois disso, Play/Pause só controla a música — pausa/retoma
   o Spotify de onde parou, sem reiniciar a medição de cadência nem
   recomeçar a faixa atual do zero (ver "Como funciona", item 5). No modo
   automático, se passar 6s sem nenhum passo detectado (usuário ainda não
   começou a se mexer), aparece um aviso "Pode começar a correr!" — some
   sozinho assim que a primeira cadência é lida (ou ao pausar).

Tocar no título de qualquer cartão já concluído ou condensado (sem
destaque) reabre ele pra editar (volta ao tamanho normal, com os controles
de volta) — os cartões seguintes recuam/escondem de novo até você concluir
esse de novo. Trocar o ritmo desse jeito com uma corrida já em andamento
aplica a mudança ao apertar "Continuar" (só então a música troca, e só se o
modo/ritmo mudou de fato; a corrida não reinicia do zero); trocar as músicas refaz a análise de BPM e passa
de novo pelo cartão de ritmo antes de voltar pra corrida.

Na primeira visita, uma tela de boas-vindas oferece **"Conhecer o RunBeat"**
(um coach em formato de chat, 7 temas: o que é o RunBeat, SPM = BPM, escala
1:1 e 1:2, RunBeat ⇄ Spotify, marca-passo, faixa bônus e tela bloqueada —
roteiro em `coachContent.js`) ou **"Só configurar"**. Os dois terminam no
guia da configuração (`guide.js`): o passo da vez é destacado no próprio
app, com um balão do coach, até o Play. Depois, a engrenagem → "Ver
tutorial novamente" abre a lista de temas pra rever só o que quiser. Cartões que dependem de uma escolha anterior (Nível dentro de
Ritmo fixo, Gêneros dentro do Catálogo RunBeat) aparecem visualmente
recuados/indentados, com uma barra de destaque, dentro do controle do qual
dependem.

## Como funciona

1. Você loga com sua conta Spotify (Premium — necessário pra controlar
   playback pela API) e escolhe a fonte de faixas num único multiseletor:
   **"Todos"** (primeira opção — junta automaticamente todas as suas
   playlists, as Curtidas, e a Playlist RunBeat inteira de uma vez; é
   exclusiva, marcar ela desmarca qualquer outra escolha), **"Playlist
   RunBeat"** — uma seleção própria de ~1000 músicas com BPM e gênero já
   classificados (marcando essa opção sozinha aparece um segundo painel pra
   filtrar por gênero musical, ex. Rock, Pagode, Samba, Funk, com sua
   própria opção "Todos" — é obrigatório marcar ao menos um gênero, ou
   "Todos", pra liberar a análise), e/ou uma ou mais playlists de
   propriedade do usuário (playlists de outras contas que ele só
   segue/colabora não aparecem na lista, embora continuem entrando em
   "Todos"). A Playlist RunBeat é útil pra quem não tem muitas playlists, ou
   pra preencher faixas de BPM que suas próprias músicas não cobrem — cada
   entrada já vem com o ID real da faixa no Spotify
   (`public/data/runbeat-catalog.json`), sem precisar buscar por nome. Como
   a curadoria tem uma data própria, algumas faixas podem não existir mais
   no catálogo do Spotify — o app trata isso como falha normal e pula pra
   próxima candidata. Em qualquer caso (fora do modo "Todos"), o pool junta
   as fontes sem repetir faixa que apareça em mais de uma — e o BPM já
   resolvido fica em cache local, então analisar de novo (com mais fontes)
   não perde o que já foi calculado antes. Essa seleção de playlists/gêneros
   nunca fica salva entre visitas — o passo 2 sempre abre em branco, e a
   escolha de fonte é feita de novo a cada corrida.
2. O app resolve o BPM de cada faixa dessa fonte via [ReccoBeats](https://reccobeats.com/)
   (API gratuita, sem chave, que aceita o ID da faixa do Spotify diretamente
   — sem risco de casar com a versão errada de uma música).
3. Você escolhe o modo de ritmo, e pode **trocar a qualquer momento durante
   a corrida** (a troca vale na hora, sem precisar parar e reiniciar):
   - **Automático**: o acelerômetro do celular (`DeviceMotion`) mede sua
     cadência (passos/min) em tempo real. A escolha da faixa é um **sorteio
     ponderado** sobre todo o pool (todas as playlists e gêneros
     selecionados juntos, como um único conjunto): cada faixa tem uma
     chance de ser escolhida que cai suavemente conforme se afasta da
     cadência medida (curva gaussiana centrada nela, sem corte rígido) —
     faixas coladas na cadência são bem mais prováveis, faixas mais
     distantes ainda podem tocar, só que raramente. `CADENCE_MATCH_SIGMA_
     BPM` em `config.js` controla o quão "rigoroso" isso é (o desvio-padrão
     da curva, em bpm; menor = mais fiel ao BPM exato, maior = mais
     variedade). Sem repetir nenhuma faixa antes de esgotar **todo o pool**
     — aí sim reinicia e pode repetir.
   - **Ritmo fixo**: você escolhe direto uma faixa de BPM (nível), definida
     em `FIXED_PACE_OPTIONS` em `config.js`:
     | Nível | BPM |
     |---|---|
     | Easy Pace | 60–119 |
     | Warming Up | 120–149 |
     | Taking Off | 150–189 |
     | Pro | 190–220 |

     Aqui não tem prioridade por proximidade — sorteio simples entre as
     faixas do pool dentro do intervalo inteiro do nível, todas igualmente
     válidas, sem repetir nenhuma antes de esgotar todas as outras daquele
     intervalo. Só quando o intervalo não tem *nenhuma* faixa no pool
     inteiro (situação rara, ex. um gênero cujo BPM mais alto nem chega no
     nível escolhido) é que cai pro fallback: a faixa mais próxima do
     limite do intervalo, dentre as ainda não tocadas de todo o pool
     (reinicia quando esgotar o pool inteiro). O sensor de passos continua
     rodando em segundo plano mesmo em ritmo fixo, então voltar pro
     automático depois também funciona sem reiniciar.
4. Cada faixa toca **até quase o fim** — pouco antes de acabar (por padrão,
   2 segundos antes, ajustável em `END_OF_TRACK_LEAD_MS`), o motor de
   matching sorteia a próxima faixa do pool (ver item 3 acima) e já manda o
   Spotify tocá-la — sem nunca interromper uma música no meio. O BPM da
   faixa sempre bate com o passo numa **relação fixa 1:1** (1 passo = 1
   batida), sem aceitar metade/dobro do BPM. Esse momento de troca é
   calculado localmente a partir da duração da faixa (que já conhecemos),
   sem precisar perguntar ao Spotify "quanto falta".
5. Os botões **⏮ Anterior** / **⏭ Próxima** (visíveis só com a corrida em
   andamento) deixam pular manualmente pra faixa seguinte do pool (recalcula
   pela cadência atual) ou voltar pra última que já tocou nessa corrida. O
   botão central **Play/Pause**, depois do primeiro toque (que começa a
   corrida de verdade), passa a ser só um controle de música: "Pause" pausa
   o dispositivo ativo do Spotify de verdade (`PUT /me/player/pause`) e
   suspende a troca automática de faixa; "Play" retoma o Spotify de onde
   parou (`PUT /me/player/play` sem corpo, que resume em vez de recomeçar) e
   reagenda a próxima troca pelo tempo que **faltava** na faixa (não a
   duração inteira de novo) — sem reiniciar a medição de cadência nem
   escolher uma faixa nova. O sensor de passos nunca para durante uma pausa,
   só a troca de faixa e o pulso sonoro (se estiver ligado).
6. Antes de apertar "Play" pela primeira vez, o cartão de corrida mostra um
   botão **"Spotify sync (clique aqui)"** — resolve de antemão o caso mais
   comum de não ter nenhum dispositivo Spotify ativo, abrindo o app do
   Spotify de verdade numa faixa escolhida, via **Universal Link**
   (`https://open.spotify.com/track/<id>`, não o esquema customizado
   `spotify:track:<id>`) — abrir por esse formato faz o iOS mostrar
   sozinho a pilula "‹ Voltar pro RunBeat" no topo da tela depois, então
   voltar é 1 toque só em vez de precisar lembrar de trocar de app
   manualmente. Uma versão anterior tentava fazer isso remoto (via API,
   sem sair do RunBeat) mas se mostrou instável em testes reais — o
   Spotify às vezes lista um dispositivo como disponível e mesmo assim
   recusa o comando de tocar nele; abrir o app de verdade é a única
   técnica que se provou 100% confiável. A faixa aberta é sempre a mesma,
   fixa (`WARMUP_TRACK_ID` em app.js) — escolhida por ser tranquila/
   discreta, em vez de uma música qualquer do pool (que tocaria em volume
   normal e sem relação nenhuma com a corrida ainda). Uma versão anterior
   buscava dinamicamente uma faixa "silenciosa" no catálogo do Spotify
   (`GET /search`); trocado por uma faixa fixa, mais previsível que
   depender do resultado de uma busca. Ao voltar pro RunBeat, o Play pulsa
   (brilho ao redor) até o primeiro toque, já que o Spotify pode já estar
   tocando essa faixa sozinho nesse momento.
7. Se o Spotify não tiver nenhum dispositivo ativo quando uma troca de
   faixa precisar tocar (app já encerrado pelo sistema, ex. segundo plano
   suspenso, ou o usuário nunca usou o "Spotify sync" do item 6), aparece
   o mesmo botão **"Spotify sync (clique aqui)"** como link — mesma
   técnica (Universal Link), mesmo texto, só que reagindo a uma falha em
   vez de ser clicado por antecipação. Quando o usuário volta pro RunBeat
   manualmente, o app detecta e tenta tocar de novo na hora (em vez de
   esperar o intervalo normal de retry), então basta voltar que a troca de
   faixa já retoma sozinha, sem precisar tocar em mais nada. O botão some
   assim que a próxima troca de faixa funcionar normalmente.
8. Enquanto a corrida está ativa, o app pede à tela pra não apagar sozinha
   (Screen Wake Lock). Isso evita que o navegador pare de rodar em segundo
   plano por *timeout* automático de tela. **Limite importante**: isso não
   evita que a tela apague se você apertar o botão físico de bloquear o
   celular — não existe API que intercepte isso; nesse caso a faixa atual
   continua tocando normalmente (é o app Spotify nativo, não a página do
   RunBeat, que toca o áudio), mas o sistema suspende a aba do RunBeat
   (comportamento do navegador em segundo plano, fora do controle do app) e
   o cronômetro de troca de faixa para de contar até você desbloquear.
   Assim que a tela do RunBeat fica visível de novo, o app pergunta ao
   Spotify o que está tocando: se ainda é a faixa atual, só reagenda a troca
   pelo que falta dela (sem trocar de música); se é uma faixa da reserva da
   fila, assume essa faixa; só sem essa informação cai na conta pela
   duração. O timer de troca que dispara atrasado (app congelado) também
   passa por essa conferência antes de trocar. Isso
   não faz a troca acontecer enquanto a tela segue bloqueada (não existe
   forma confiável de manter JavaScript rodando em segundo plano por tempo
   indeterminado numa PWA no iOS sem tocar áudio pela própria aba, o que
   arriscaria interromper o áudio do Spotify) — mas garante que, ao
   desbloquear, a música já esteja na faixa certa pro momento, sem precisar
   esperar nem tocar em nada.
   **Reserva na fila do Spotify**: pra a troca continuar com a tela
   bloqueada, o RunBeat mantém faixas escolhidas por ele em "Próximas na
   fila" do Spotify, que tocam antes do resto do álbum. Com o app na tela
   fica 1 faixa na reserva; ao bloquear (ou sair do app), completa até 4,
   escolhidas pela cadência daquele momento (no modo automático elas não se
   ajustam enquanto a tela está bloqueada). Ao desbloquear, se o Spotify
   estiver numa faixa da reserva, o RunBeat assume essa faixa e segue dali.
   A API do Spotify não permite tirar faixas da fila, então as que sobrarem
   ficam lá (no máximo 4) — inclusive depois de encerrar a corrida.
9. Um **"Marca-Passo Sonoro"** (interruptor estilo iOS, opt-in) toca um clique curto no navegador
   a cada batida do BPM-alvo, pra ajudar a sincronizar o passo com a
   batida. Não é sincronizado com o áudio real da faixa (a API do Spotify
   não expõe posição/fase de batida) — é um guia de ritmo constante a
   partir do momento em que a faixa começa a tocar, não a batida exata da
   música. Também não tem garantia de tocar junto com o Spotify sem
   interferir — por isso é opt-in. (A versão anterior tinha um metrônomo
   visual — removido após teste real, não ajudou o suficiente a perceber a
   batida.) Quando o iOS bloqueia o som (interruptor de silêncio, ou a
   sessão de áudio ocupada pelo Spotify), o app mostra o aviso "🔇 iOS não
   liberou o som" em vez de falhar em silêncio — esse aviso é reavaliado a
   cada troca de faixa (`startBeatPulse` em app.js), não só quando o
   checkbox é marcado.
10. **Faixa Bônus**: cada usuário pode colar o link de uma faixa do Spotify
    (`https://open.spotify.com/track/<id>`) num campo discreto (sem caixa de
    destaque, só um input + "Salvar" pequenos) e guardar como sua faixa
    bônus — fica gravada no aparelho (`localStorage`) até ser trocada. Uma
    vez salva, some o campo e aparece uma linha única e discreta: um botão
    pequeno, redondo, vermelho, com relevo/brilho (gradiente + sombras em
    CSS, sem imagem nenhuma) pra remeter a um botão de emergência físico de
    verdade, o texto **"Faixa Bônus"** ao lado dele (não em cima, e não em
    caixa alta), e o link **"Trocar"** ao lado desse texto — sem mostrar o
    nome da faixa salva na tela (o usuário já sabe qual escolheu). Com a
    corrida em andamento, apertar o botão interrompe a faixa atual e toca a
    bônus na hora, sobrepondo o que estava tocando (o BPM dela já foi
    resolvido no momento em que foi salva, então o botão não espera nenhuma
    chamada de API pra reagir). Ela aparece nos mesmos mostradores de
    "Tocando"/cadência e usa os mesmos controles de Play/Pause/Anterior/
    Próxima de qualquer faixa — sem nenhuma tela ou navegação própria.
    Depois dela, o motor de matching volta ao fluxo normal — ela entra no
    histórico como qualquer faixa tocada (conta como "já tocada" no pool,
    se também fizer parte dele) e a próxima troca automática/fim de faixa
    segue a lógica normal do modo ativo. "Trocar" limpa a faixa salva e
    volta pro campo de colar um novo link.
11. **Faixa indisponível no Spotify.** Quando o app tenta tocar uma faixa
    (troca automática, "Próxima" ou fim de faixa) e o Spotify responde que
    ela não existe mais (HTTP 404 — comum em faixas antigas do Catálogo
    RunBeat, curado numa data própria, que podem ter saído do catálogo do
    Spotify desde então), o app escolhe outra faixa do pool na hora sozinho,
    sem mostrar nenhum erro na tela nem esperar o intervalo normal de retry
    — pro usuário, é como se a troca tivesse ido direto pra uma faixa boa. A
    faixa quebrada fica marcada como "já tocada" nessa corrida, então não
    tenta ela de novo. Isso se repete em cascata até achar uma faixa que
    funcione, com um limite de segurança
    (`MAX_TRANSPARENT_TRACK_RETRIES` em `config.js`, hoje 5) contra o
    cenário raro do pool inteiro estar quebrado — depois desse limite, volta
    ao comportamento normal (mostra o erro, espera `RETRY_AFTER_ERROR_MS`).
    Esse tratamento é só pra troca automática de faixa; o botão "Anterior" e
    a Faixa Bônus continuam mostrando erro normalmente se a faixa específica
    que eles tentam tocar não existir mais, já que ali não existe uma
    "próxima candidata" natural pra tentar no lugar.
- **Relação 1:1 e 1:2 (meio tempo).** Além de casar o BPM da faixa direto
  com a cadência (1:1 — uma batida por passo), o app também considera cada
  faixa em 1:2 (uma batida a cada dois passos), tratando o BPM dela como o
  dobro: uma faixa de 90 BPM serve pra uma cadência de 180 passos/min. Vale
  no modo automático e nos ritmos fixos. A 1:1 tem preferência: quando as
  duas servem igualmente, a 1:1 tem o dobro de chance (peso
  `HALF_TIME_WEIGHT` em `config.js`, hoje 0,5; 0 desliga a 1:2). O relógio
  mostra "1:1" ou "1:2" entre as colunas de passos/min e BPM, e o BPM
  mostrado (e o pulso) é o efetivo — já dobrado na 1:2. A Faixa Bônus é
  sempre 1:1.

## Instalando como app no celular

O RunBeat é um PWA — dá pra instalar um ícone na tela de início, sem passar
pela App Store/Play Store:

- **iPhone (Safari)**: abra o link do app, toque no ícone de compartilhar
  (quadrado com seta pra cima) e escolha **"Adicionar à Tela de Início"**.
- **Android (Chrome)**: menu (⋮) → **"Adicionar à tela inicial"** / "Instalar
  app".

Depois disso abre em tela cheia, com o ícone do RunBeat, como qualquer app
instalado.

## Estrutura

```
runbeat/
└── public/                  # tudo publicado no host estático (Netlify, etc.)
    ├── index.html
    ├── manifest.json         # manifesto PWA
    ├── sw.js                 # service worker (cache do app shell)
    ├── icon-*.png            # ícones do app (tela de início/splash/favicon)
    ├── css/style.css
    ├── img/
    │   └── bg-marble.webp    # textura de fundo
    ├── data/
    │   └── runbeat-catalog.json # Catálogo RunBeat (~1000 músicas, BPM + gênero)
    └── src/
        ├── config.js         # client ID do Spotify e parâmetros ajustáveis
        ├── spotifyAuth.js     # login OAuth (Authorization Code + PKCE)
        ├── spotifyApi.js      # playlists, faixas, controle de playback
        ├── bpmSource.js       # resolve BPM via ReccoBeats
        ├── catalogSource.js   # carrega o Catálogo RunBeat (BPM pré-resolvido, filtro por gênero)
        ├── cadence.js         # detecção de passos via acelerômetro
        ├── matcher.js         # escolhe a faixa certa pra cadência atual
        ├── onboarding.js      # tutorial: boas-vindas, coach em chat e lista de temas
        ├── coachContent.js    # roteiro dos 7 temas do coach (pt/en)
        ├── guide.js           # guia da configuração com destaques sobre o app
        ├── i18n.js            # dicionário PT/EN e troca de idioma
        └── app.js             # orquestra a UI e o loop de matching
```

Sem build step — é só HTML/CSS/JS puro (ES modules), pronto pra subir a
pasta `public/` direto num host estático.

## Configuração necessária antes de usar

### 1. App no Spotify Developer Dashboard

1. Crie um app em https://developer.spotify.com/dashboard.
2. Em "Redirect URIs", cadastre a URL onde o app vai rodar — por exemplo
   `http://localhost:5173/` pra testar local, e a URL de produção depois do
   deploy (ex. `https://runbeat.netlify.app/`). Pode cadastrar várias.
3. Copie o **Client ID** e cole em `public/src/config.js`, na constante
   `SPOTIFY_CLIENT_ID`.
4. Sua conta Spotify precisa ser **Premium** — a API de controle de
   playback (`/me/player/play`) não funciona em conta gratuita.

### 2. Rodando local

Qualquer servidor estático simples serve, por exemplo:

```
cd public && python3 -m http.server 5173 --bind 127.0.0.1
```

Abra `http://127.0.0.1:5173/index.html` (precisa ser esse endereço exato —
Spotify não aceita mais `localhost` puro como Redirect URI, só `127.0.0.1`
ou HTTPS — batendo com o que foi cadastrado no app).

### 3. Durante o uso

- Antes de "▶ Play" (ou se tocar em "▶ Play" sem nenhum dispositivo
  Spotify ativo), o botão/link **"Spotify sync (clique aqui)"** abre o
  Spotify de verdade numa faixa fixa e tranquila (`WARMUP_TRACK_ID` em
  app.js) — um toque só, sem precisar procurar nada lá dentro (o app não
  usa o Web Playback SDK, só comanda o dispositivo ativo).
- O RunBeat pede pra tela não apagar sozinha enquanto a corrida está ativa
  (Screen Wake Lock), mas isso não segura o botão físico de bloquear o
  celular — bloqueando manualmente, o sensor de passos e a troca automática
  de faixa pausam até você desbloquear e voltar ao app (a faixa que já
  estava tocando continua até o fim normalmente).

## Limitações conhecidas desta primeira versão (fase 1)

- **BPM via ReccoBeats: validado em teste real** — em torno de 78% das
  faixas de uma playlist de teste (Músicas Curtidas) tiveram BPM resolvido.
  Faixas sem BPM na ReccoBeats simplesmente ficam fora do pool.
- **Sem fallback de fonte de BPM** ainda (GetSongBPM, por título/artista) —
  faixas sem BPM na ReccoBeats simplesmente ficam fora do pool. Fica como
  próximo passo se a cobertura da ReccoBeats se mostrar insuficiente.
- **Detecção de passo** é um algoritmo simples de pico no acelerômetro —
  pode precisar de calibração (limiar `PEAK_THRESHOLD_G` em `cadence.js`)
  conforme onde o celular fica (mão, braço, bolso).
- **Web Bluetooth / monitor de frequência cardíaca**: não incluído nesta
  fase — o foco é cadência de passos.
