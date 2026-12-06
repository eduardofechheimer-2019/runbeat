// Rede RunBeat (Fase 2): cadastro e ranking de pace entre corredores.
//
// Lógica pura, sem dependência do Netlify — recebe o "store" (Netlify Blobs
// em produção, um Map nos testes) e a função que confere o token do
// Spotify. Ver netlify/functions/network.mjs.
//
// Identidade: a pessoa já está logada no Spotify dentro do app; o app
// manda o token de acesso dela e o servidor pergunta ao Spotify quem é
// (GET /v1/me). Assim ninguém cadastra nem envia corrida em nome de outro,
// e não existe senha.
//
// Dados guardados por pessoa (chave = id do Spotify):
//   users/<id>  → { id, name, createdAt }
//   runs/<id>   → [ { start, durationMs, distanceM, avgSpm } ] (até 400)

export const MAX_RUNS_PER_USER = 400;
export const MIN_RANK_DISTANCE_M = 1000;
const MIN_PACE_S_PER_KM = 150; // 2:30 /km — mais rápido que isso é erro
const MAX_PACE_S_PER_KM = 1200; // 20:00 /km
const NAME_MIN = 2;
const NAME_MAX = 24;

export class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function cleanName(raw) {
  const name = String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX) throw new HttpError(400, "invalid_name");
  return name;
}

export function paceOf(run) {
  if (!run.distanceM || run.distanceM <= 0) return null;
  return run.durationMs / 1000 / (run.distanceM / 1000);
}

// Só entram corridas plausíveis: tempo e distância numéricos, pace humano.
export function cleanRun(raw) {
  const start = Number(raw?.start);
  const durationMs = Number(raw?.durationMs);
  const distanceM = Number(raw?.distanceM);
  const avgSpm = raw?.avgSpm == null ? null : Number(raw.avgSpm);
  const now = Date.now();
  if (!Number.isFinite(start) || start < now - 400 * 86400000 || start > now + 86400000) throw new HttpError(400, "invalid_start");
  if (!Number.isFinite(durationMs) || durationMs < 60000 || durationMs > 12 * 3600000) throw new HttpError(400, "invalid_duration");
  if (!Number.isFinite(distanceM) || distanceM < 0 || distanceM > 200000) throw new HttpError(400, "invalid_distance");
  const run = { start: Math.round(start), durationMs: Math.round(durationMs), distanceM: Math.round(distanceM) };
  const pace = paceOf(run);
  if (pace != null && (pace < MIN_PACE_S_PER_KM || pace > MAX_PACE_S_PER_KM)) throw new HttpError(400, "invalid_pace");
  run.avgSpm = Number.isFinite(avgSpm) && avgSpm > 0 && avgSpm < 260 ? Math.round(avgSpm) : null;
  return run;
}

export async function getProfile(store, userId) {
  return (await store.get(`users/${userId}`, { type: "json" })) || null;
}

export async function register(store, userId, rawName) {
  const name = cleanName(rawName);
  const existing = await getProfile(store, userId);
  const profile = { id: userId, name, createdAt: existing?.createdAt ?? Date.now() };
  await store.setJSON(`users/${userId}`, profile);
  return profile;
}

export async function addRuns(store, userId, rawRuns) {
  if (!(await getProfile(store, userId))) throw new HttpError(403, "not_registered");
  const incoming = (Array.isArray(rawRuns) ? rawRuns : [rawRuns]).slice(0, 100);
  const clean = [];
  for (const raw of incoming) {
    try {
      clean.push(cleanRun(raw));
    } catch {
      // corrida implausível: ignora só ela
    }
  }
  const runs = (await store.get(`runs/${userId}`, { type: "json" })) || [];
  const byStart = new Map(runs.map((r) => [r.start, r]));
  for (const r of clean) byStart.set(r.start, r);
  const merged = [...byStart.values()].sort((a, b) => b.start - a.start).slice(0, MAX_RUNS_PER_USER);
  await store.setJSON(`runs/${userId}`, merged);
  return { accepted: clean.length, total: merged.length };
}

export async function deleteUser(store, userId) {
  await store.delete(`users/${userId}`);
  await store.delete(`runs/${userId}`);
}

// Ranking do período [from, to): para cada pessoa, a corrida de melhor pace
// (com pelo menos 1 km). O período vem do aparelho (início do dia, da
// semana ou do mês no fuso de quem está olhando).
export async function ranking(store, from, to, limit = 50) {
  const { blobs } = await store.list({ prefix: "users/" });
  const rows = [];
  for (const { key } of blobs) {
    const userId = key.slice("users/".length);
    const [profile, runs] = await Promise.all([
      store.get(key, { type: "json" }),
      store.get(`runs/${userId}`, { type: "json" }),
    ]);
    if (!profile || !Array.isArray(runs)) continue;
    let best = null;
    for (const r of runs) {
      if (r.start < from || r.start >= to || r.distanceM < MIN_RANK_DISTANCE_M) continue;
      const pace = paceOf(r);
      if (pace != null && (!best || pace < best.pace)) best = { ...r, pace };
    }
    if (best) {
      rows.push({
        id: userId,
        name: profile.name,
        start: best.start,
        distanceM: best.distanceM,
        avgSpm: best.avgSpm,
        pace: Math.round(best.pace),
      });
    }
  }
  rows.sort((a, b) => a.pace - b.pace);
  return rows.slice(0, limit).map((row, i) => ({ rank: i + 1, ...row }));
}
