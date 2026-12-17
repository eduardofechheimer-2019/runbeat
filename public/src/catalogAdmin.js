// Curadoria do catálogo RunBeat, lado do app: a "chave" que só o dono
// consegue ligar pra desativar uma faixa da Playlist RunBeat/RunBeat-remixes
// (ver netlify/functions/catalog-admin.mjs e catalogSource.js, que é quem
// de fato filtra as faixas desativadas na hora de montar o pool de
// qualquer usuário).
import { getValidAccessToken } from "./spotifyAuth.js";

async function api(path, { method = "GET", body, auth = true } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = await getValidAccessToken();
    if (!token) throw new Error("no_token");
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`/api/catalog-admin/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `http_${res.status}`);
  return data;
}

// Lista pública (sem login) de ids desativados — usada por catalogSource.js
// pra filtrar o catálogo de qualquer usuário, admin ou não.
export async function getDisabledIds() {
  const { ids } = await api("disabled", { auth: false });
  return ids;
}

// Confere com o servidor se a conta logada agora é a do dono do app.
export async function amIAdmin() {
  try {
    const { isAdmin } = await api("am-i-admin");
    return !!isAdmin;
  } catch {
    return false;
  }
}

export async function disableTrack(trackId) {
  const { ids } = await api("disabled", { method: "POST", body: { id: trackId } });
  return ids;
}

export async function enableTrack(trackId) {
  const { ids } = await api(`disabled/${encodeURIComponent(trackId)}`, { method: "DELETE" });
  return ids;
}
