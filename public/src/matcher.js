// Escolhe, dentro do pool de faixas com BPM conhecido, a candidata pra
// cadência/ritmo atual.
import { CADENCE_MATCH_SIGMA_BPM, HALF_TIME_WEIGHT } from "./config.js";

// Cada faixa pode tocar em duas relações com a passada:
//   1:1 — 1 batida por passo (BPM efetivo = tempo da faixa);
//   1:2 — 1 batida a cada 2 passos (BPM efetivo = 2 × tempo).
// O "BPM efetivo" é o que se compara com a cadência/nível e o que o
// metrônomo usa. A 1:2 entra com peso menor (HALF_TIME_WEIGHT) pra a 1:1
// ser a preferida quando as duas servem.
function variantsOf(track) {
  return [
    { track, ratio: 1, bpm: track.tempo, weight: 1 },
    { track, ratio: 2, bpm: track.tempo * 2, weight: HALF_TIME_WEIGHT },
  ];
}

function withRatio(variant) {
  return { ...variant.track, effectiveBpm: variant.bpm, bpmRatio: variant.ratio };
}

// Sorteia entre as faixas do pool que caem dentro de `range`, sem repetir
// nenhuma antes de esgotar todas as outras do MESMO intervalo — o controle
// de "já tocada" é calculado aqui, só sobre esse subconjunto, não sobre o
// pool inteiro. Isso evita um bug sutil: se o controle fosse global, faixas
// de fora do intervalo (nunca escolhidas) ficariam "pendentes" pra sempre,
// fazendo o app achar erroneamente que ainda não esgotou as opções e cair
// no fallback de "mais próxima do limite" mesmo havendo faixas do
// intervalo certo prontas pra repetir. Devolve null quando NENHUMA faixa
// do pool inteiro cai no intervalo (nem repetida) — quem chama decide o
// que fazer nesse caso (ver pickTrackForRange abaixo). Usado só pelo modo
// "Ritmo fixo" — o Automático usa sorteio ponderado (ver mais abaixo), sem
// intervalo rígido nenhum.
function pickFromRange(pool, range, playedIds) {
  const inRange = pool.flatMap(variantsOf).filter((v) => v.bpm >= range.min && v.bpm <= range.max);
  if (inRange.length === 0) return null;

  const unplayed = inRange.filter((v) => !playedIds.has(v.track.id));
  const candidates = unplayed.length > 0 ? unplayed : inRange; // esgotou esse intervalo: recomeça só nele

  // Dentro do intervalo qualquer BPM serve igual; só a relação pesa (1:1 preferida).
  return withRatio(weightedRandomPick(candidates, (v) => v.weight));
}

// Fallback quando NENHUMA faixa do pool inteiro cai no intervalo pedido —
// cai pra faixa mais próxima do limite mais perto (ex. 118 bpm é o mais
// próximo de um intervalo 120–149), com o controle de "já tocada" agora
// sim sobre o pool inteiro (não tem intervalo pra restringir a nada).
function pickNearestToRange(pool, range, playedIds) {
  const unplayed = pool.filter((t) => !playedIds.has(t.id));
  const candidates = unplayed.length > 0 ? unplayed : pool; // esgotou o pool inteiro: recomeça

  let best = null;
  let bestDiff = Infinity;
  for (const v of candidates.flatMap(variantsOf)) {
    const diff = v.bpm < range.min ? range.min - v.bpm : v.bpm - range.max;
    if (diff < bestDiff || (diff === bestDiff && best && v.ratio < best.ratio)) {
      bestDiff = diff;
      best = v;
    }
  }
  return best ? withRatio(best) : null;
}

// Sorteio ponderado: cada candidata recebe um peso e a escolhida é sorteada
// proporcionalmente a ele (peso maior = mais chance, nunca 100% garantido
// pra nenhuma) — o mesmo princípio usado em sistemas de recomendação pra
// equilibrar relevância (favorecer as melhores candidatas) com variedade
// (as outras continuam podendo aparecer, só com menos frequência).
function weightedRandomPick(candidates, weightOf) {
  const weights = candidates.map(weightOf);
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return candidates[Math.floor(Math.random() * candidates.length)];

  let roll = Math.random() * total;
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1]; // rede de segurança contra arredondamento de ponto flutuante
}

// Modo automático: em vez de um corte rígido (só entra quem está dentro de
// uma janela de BPM, ninguém fora dela) ou de sempre travar na faixa
// matematicamente mais próxima (sem variedade nenhuma), sorteia entre TODO
// o pool com peso decrescente conforme a distância da cadência medida —
// uma curva gaussiana centrada na cadência atual. Faixas coladas na
// cadência têm bem mais chance de tocar; faixas mais distantes ainda podem
// aparecer, só que raramente. CADENCE_MATCH_SIGMA_BPM controla o quão
// "rigoroso" isso é: a ~1 desvio-padrão de distância (ex. 10 bpm de
// diferença, com o valor padrão) a chance já caiu bastante; a ~2 desvios
// fica bem rara. Sem intervalo fixo, então nunca existe o caso de "nenhuma
// faixa dentro do alvo" — sempre há pelo menos uma candidata (a mais
// próxima disponível), só que com prioridade mais baixa quanto mais longe.
export function pickTrackForCadence(pool, cadence, playedIds, levels = null) {
  if (pool.length === 0) return null;

  const unplayed = pool.filter((t) => !playedIds.has(t.id));
  const candidates = unplayed.length > 0 ? unplayed : pool; // esgotou o pool inteiro: recomeça
  let variants = candidates.flatMap(variantsOf);

  // Com `levels` (os níveis do ritmo fixo): sorteia (pela curva acima) entre
  // as faixas inéditas do nível da cadência medida; se ele já não tem faixa
  // inédita, no próximo nível com faixa inédita,
  // na mesma ordem de vai-e-volta do ritmo fixo (Easy Pace → Warming Up →
  // Taking Off → Pro → Taking Off → …), em vez de deixar a curva escolher
  // qualquer vizinho.
  if (levels?.length && unplayed.length > 0) {
    const levelIdx = levels.findIndex((lv) => cadence >= lv.min && cadence <= lv.max);
    if (levelIdx >= 0) {
      const inLevel = (lv) => variants.filter((v) => v.bpm >= lv.min && v.bpm <= lv.max);
      let at = { idx: levelIdx, dir: levelIdx === levels.length - 1 ? -1 : 1 };
      for (let step = 0; step < 2 * levels.length; step++) {
        const found = inLevel(levels[at.idx]);
        if (found.length > 0) {
          variants = found;
          break;
        }
        at = stepLevel(at, levels.length);
      }
    }
  }

  const pick = weightedRandomPick(variants, (v) => {
    const diff = v.bpm - cadence;
    return v.weight * Math.exp(-(diff * diff) / (2 * CADENCE_MATCH_SIGMA_BPM * CADENCE_MATCH_SIGMA_BPM));
  });
  return withRatio(pick);
}

// Modo "ritmo fixo": o alvo é uma faixa de BPM (ex. "Warming Up" =
// 120-149) escolhida à mão pelo usuário, em vez de derivada da cadência
// real — qualquer faixa dentro desse intervalo serve igualmente (sem
// prioridade por proximidade), já que a escolha do nível já é a forma do
// usuário dizer "esse intervalo inteiro está bom pra mim".
export function pickTrackForRange(pool, range, playedIds) {
  if (pool.length === 0 || !range) return null;
  return pickFromRange(pool, range, playedIds) ?? pickNearestToRange(pool, range, playedIds);
}

// Ritmo fixo com vários níveis: em vez de repetir faixas quando o nível
// escolhido esgota, passa pro próximo nível seguindo um vai-e-volta
// (Easy Pace → Warming Up → Taking Off → Pro → Taking Off → Warming Up →
// Easy Pace → …), que nunca pula dois níveis de uma vez. Níveis já
// esgotados no caminho são atravessados. Só quando nenhum nível tem faixa
// inédita devolve { exhausted: true } — aí quem chama libera as repetições.
// `pos` = { idx, dir }: índice do nível atual em `levels` e o sentido
// (+1 subindo, -1 descendo). Devolve { track, pos } com a posição usada.
export function stepLevel(pos, count) {
  if (count <= 1) return pos;
  let { idx, dir } = pos;
  let next = idx + dir;
  if (next < 0 || next >= count) {
    dir = -dir;
    next = idx + dir;
  }
  return { idx: next, dir };
}

export function pickTrackForLevels(pool, levels, pos, playedIds) {
  if (pool.length === 0 || !levels.length || !pos) return null;
  const variants = pool.flatMap(variantsOf);
  const inLevel = (lv) => variants.filter((v) => v.bpm >= lv.min && v.bpm <= lv.max);
  let at = pos;
  for (let step = 0; step < 2 * levels.length; step++) {
    const fresh = inLevel(levels[at.idx]).filter((v) => !playedIds.has(v.track.id));
    if (fresh.length > 0) return { track: withRatio(weightedRandomPick(fresh, (v) => v.weight)), pos: at };
    at = stepLevel(at, levels.length);
  }
  if (levels.some((lv) => inLevel(lv).length > 0)) return { exhausted: true, pos };
  // Nenhuma faixa do pool cai em nível nenhum: a mais próxima do nível atual.
  const nearest = pickNearestToRange(pool, levels[pos.idx], playedIds);
  return nearest ? { track: nearest, pos } : null;
}
