// API de curadoria do catálogo RunBeat (Netlify Function + Netlify Blobs).
// Ver netlify/catalog-admin-core.mjs para as regras.
//
//   GET    /api/catalog-admin/disabled        → { ids }           (público, sem login — todo cliente usa isso pra filtrar o catálogo)
//   GET    /api/catalog-admin/am-i-admin      → { isAdmin }        (precisa de token Spotify)
//   POST   /api/catalog-admin/disabled {id}   → { ids }            (só o admin)
//   DELETE /api/catalog-admin/disabled/:id    → { ids }            (só o admin, reativa)
//
// As rotas que mudam o estado (POST/DELETE) levam
// "Authorization: Bearer <token do Spotify>" — o servidor confere no
// Spotify quem é a pessoa e só aceita se for RUNBEAT_ADMIN_SPOTIFY_ID.

import { getStore } from "@netlify/blobs";
import { HttpError, isAdmin, listDisabled, setDisabled } from "../catalog-admin-core.mjs";

const ADMIN_SPOTIFY_ID = process.env.RUNBEAT_ADMIN_SPOTIFY_ID;

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

async function spotifyUserId(req) {
  const auth = req.headers.get("authorization") || "";
  if (!/^Bearer \S+$/.test(auth)) throw new HttpError(401, "missing_token");
  const res = await fetch("https://api.spotify.com/v1/me", { headers: { Authorization: auth } });
  if (res.status === 401) throw new HttpError(401, "invalid_token");
  if (!res.ok) throw new HttpError(502, "spotify_unavailable");
  const me = await res.json();
  if (!me?.id) throw new HttpError(502, "spotify_unavailable");
  return String(me.id);
}

export default async (req) => {
  try {
    const path = new URL(req.url).pathname.replace(/^\/api\/catalog-admin\/?/, "");
    const store = getStore({ name: "runbeat-catalog-admin", consistency: "strong" });

    if (path === "disabled" && req.method === "GET") {
      return json(200, { ids: await listDisabled(store) });
    }

    // Daqui pra baixo, toda rota exige login no Spotify.
    const userId = await spotifyUserId(req);

    if (path === "am-i-admin" && req.method === "GET") {
      return json(200, { isAdmin: isAdmin(userId, ADMIN_SPOTIFY_ID) });
    }

    if (!isAdmin(userId, ADMIN_SPOTIFY_ID)) throw new HttpError(403, "not_admin");

    if (path === "disabled" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      return json(200, { ids: await setDisabled(store, body.id, true) });
    }
    if (path.startsWith("disabled/") && req.method === "DELETE") {
      const trackId = decodeURIComponent(path.slice("disabled/".length));
      return json(200, { ids: await setDisabled(store, trackId, false) });
    }

    return json(404, { error: "not_found" });
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.code });
    console.error(err);
    return json(500, { error: "server_error" });
  }
};

export const config = { path: "/api/catalog-admin/*" };
