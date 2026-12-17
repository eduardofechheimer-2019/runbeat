// Catálogo RunBeat: seleção própria de ~1000 músicas com BPM e gênero já
// conhecidos, cada uma já classificada na faixa de cadência certa (BPM ->
// nível de FIXED_PACE_OPTIONS) — cada entrada já traz o ID da faixa no
// Spotify, então não precisa buscar por nome (zero risco de casar com a
// versão errada).
//
// ATENÇÃO: a curadoria tem uma data própria — alguns IDs podem não existir
// mais no catálogo do Spotify (faixa removida/substituída). O app trata
// isso como uma falha normal de reprodução e pula pra próxima candidata,
// não é motivo de erro fatal.
import { t } from "./i18n.js";
import { getDisabledIds } from "./catalogAdmin.js";

const CATALOG_URL = "data/runbeat-catalog.json";
// Playlist RunBeat-remixes: segundo catálogo próprio, independente do
// catálogo principal (sem dropdown de gêneros — é uma lista só, pensada
// como uma segunda "Playlist RunBeat" de regravações/remixes). Mesmo
// schema de 6 colunas do catálogo principal.
const REMIXES_CATALOG_URL = "data/runbeat-catalog-remixes.json";

let cachedCatalog = null;
let cachedRemixesCatalog = null;
let cachedDisabledIds = null;

// Faixas desativadas pela curadoria (ver catalogAdmin.js) — vale pra
// qualquer usuário, admin ou não. Uma falha de rede aqui não pode derrubar
// o catálogo inteiro: segue sem filtrar nada (fail-open) até a próxima
// tentativa.
async function loadDisabledIdSet() {
  if (cachedDisabledIds) return cachedDisabledIds;
  try {
    cachedDisabledIds = new Set(await getDisabledIds());
  } catch (err) {
    console.warn("Falha ao carregar faixas desativadas do catálogo RunBeat:", err.message);
    return new Set();
  }
  return cachedDisabledIds;
}

async function loadRows(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(t("catalogLoadFailed", { status: res.status }));
  }
  const rows = await res.json();
  const disabled = await loadDisabledIdSet();
  return rows
    .filter(([id]) => !disabled.has(id))
    .map(([id, name, artist, tempo, durationMs, genre]) => ({
      id,
      name,
      artist,
      uri: `spotify:track:${id}`,
      tempo,
      durationMs,
      genre,
    }));
}

async function loadFullCatalog() {
  if (cachedCatalog) return cachedCatalog;
  cachedCatalog = await loadRows(CATALOG_URL);
  return cachedCatalog;
}

async function loadFullRemixesCatalog() {
  if (cachedRemixesCatalog) return cachedRemixesCatalog;
  cachedRemixesCatalog = await loadRows(REMIXES_CATALOG_URL);
  return cachedRemixesCatalog;
}

// `genreFilter`: lista de gêneros pra restringir o resultado (ex. seleção
// do usuário no dropdown de gêneros). Vazio/omitido devolve o catálogo
// inteiro.
export async function loadCatalogRefs(genreFilter) {
  const all = await loadFullCatalog();
  if (!genreFilter || genreFilter.length === 0) return all;
  const wanted = new Set(genreFilter);
  return all.filter((t) => wanted.has(t.genre));
}

// Lista de gêneros distintos do catálogo, em ordem alfabética — usada pra
// popular o dropdown de gêneros na tela.
export async function loadCatalogGenres() {
  const all = await loadFullCatalog();
  return Array.from(new Set(all.map((t) => t.genre))).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

// Playlist RunBeat-remixes inteira — sem filtro de gênero (ver comentário
// acima de REMIXES_CATALOG_URL).
export async function loadRemixesCatalogRefs() {
  return loadFullRemixesCatalog();
}
