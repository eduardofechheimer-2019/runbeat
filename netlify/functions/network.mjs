// API da rede RunBeat (Netlify Function + Netlify Blobs). Ver
// netlify/network-core.mjs para as regras.
//
//   GET    /api/network/me                    → { profile } (null se não cadastrado)
//   POST   /api/network/register  { name }    → { profile }
//   POST   /api/network/runs      { runs }    → { accepted, total }
//   DELETE /api/network/me                    → sai da rede (apaga cadastro e corridas)
//   GET    /api/network/ranking?from=&to=     → { rows }
//
// Toda chamada leva "Authorization: Bearer <token do Spotify>" — o servidor
// confere no Spotify quem é a pessoa.

import { getStore } from "@netlify/blobs";
import { HttpError, getProfile, register, addRuns, deleteUser, ranking } from "../network-core.mjs";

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
    const path = new URL(req.url).pathname.replace(/^\/api\/network\/?/, "");
    const userId = await spotifyUserId(req);
    const store = getStore({ name: "runbeat-network", consistency: "strong" });

    if (path === "me" && req.method === "GET") return json(200, { profile: await getProfile(store, userId) });
    if (path === "me" && req.method === "DELETE") {
      await deleteUser(store, userId);
      return json(200, { ok: true });
    }
    if (path === "register" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      return json(200, { profile: await register(store, userId, body.name) });
    }
    if (path === "runs" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      return json(200, await addRuns(store, userId, body.runs));
    }
    if (path === "ranking" && req.method === "GET") {
      const params = new URL(req.url).searchParams;
      const from = Number(params.get("from"));
      const to = Number(params.get("to"));
      if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) throw new HttpError(400, "invalid_period");
      return json(200, { rows: await ranking(store, from, to) });
    }
    return json(404, { error: "not_found" });
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.code });
    console.error(err);
    return json(500, { error: "server_error" });
  }
};

export const config = { path: "/api/network/*" };
