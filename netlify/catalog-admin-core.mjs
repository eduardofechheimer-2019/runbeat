// Curadoria do catálogo RunBeat (Playlist RunBeat e RunBeat-remixes): uma
// "chave" que só o dono do app pode ligar, pra desativar uma faixa que não
// deveria mais ser sorteada em nenhuma corrida nova de nenhum usuário —
// sem apagar ela do catálogo, só marcando (reversível a qualquer momento).
//
// Lógica pura, sem dependência do Netlify — recebe o "store" (Netlify Blobs
// em produção, um Map nos testes). Ver netlify/functions/catalog-admin.mjs.
//
// Identidade: a mesma ideia da Rede RunBeat (network-core.mjs) — a pessoa
// já está logada no Spotify dentro do app, o servidor pergunta ao Spotify
// quem é (GET /v1/me) e só libera a ação de ligar/desligar se o id bater
// com RUNBEAT_ADMIN_SPOTIFY_ID (variável de ambiente, nunca aparece no
// código do app nem em nenhuma tela). Qualquer pessoa pode LER a lista de
// faixas desativadas (é isso que faz a desativação valer pra todo mundo).
//
// Dado guardado: disabled-tracks → [ "spotifyId1", "spotifyId2", ... ]

export class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const KEY = "disabled-tracks";

export function isAdmin(userId, adminId) {
  return !!adminId && !!userId && String(userId) === String(adminId);
}

export async function listDisabled(store) {
  return (await store.get(KEY, { type: "json" })) || [];
}

export async function setDisabled(store, trackId, disabled) {
  if (typeof trackId !== "string" || !/^[A-Za-z0-9]{10,30}$/.test(trackId)) {
    throw new HttpError(400, "invalid_track_id");
  }
  const current = new Set(await listDisabled(store));
  if (disabled) current.add(trackId);
  else current.delete(trackId);
  const list = [...current];
  await store.setJSON(KEY, list);
  return list;
}
