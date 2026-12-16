// Last.fm API 래퍼. 추천 후보(유사 가수, 인기곡)를 가져옵니다.
// 추천 로직 자체는 picks.ts 에 있고, 여기서는 데이터 수집만 합니다.
import type { Env } from "./types";

const BASE = "https://ws.audioscrobbler.com/2.0/";
const SIMILAR_CACHE_DAYS = 30;

export interface SimilarArtist {
  name: string;
  match: number; // 0~1, 높을수록 비슷함
}

export interface Track {
  title: string;
  artist: string;
  url: string | null;
}

async function call(env: Env, params: Record<string, string>): Promise<Record<string, any>> {
  const url = new URL(BASE);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("api_key", env.LASTFM_API_KEY);
  url.searchParams.set("format", "json");
  const res = await fetch(url);
  // Last.fm은 오류도 JSON으로 돌려줍니다 (예: 가수를 못 찾음 = error 6). 그런 경우는 빈 결과로 처리.
  return (await res.json()) as Record<string, any>;
}

// 유사 가수 목록 (DB 캐시 사용)
export async function getSimilarArtists(env: Env, artist: string): Promise<SimilarArtist[]> {
  const key = artist.toLowerCase();
  const cached = await env.DB.prepare("SELECT payload, cached_at FROM artist_similar WHERE artist = ?")
    .bind(key)
    .first<{ payload: string; cached_at: string }>();

  if (cached) {
    const ageDays = (Date.now() - Date.parse(cached.cached_at + "Z")) / 86_400_000;
    if (ageDays < SIMILAR_CACHE_DAYS) return JSON.parse(cached.payload) as SimilarArtist[];
  }

  const data = await call(env, { method: "artist.getsimilar", artist, limit: "8", autocorrect: "1" });
  const list: SimilarArtist[] = (data.similarartists?.artist ?? []).map((a: any) => ({
    name: String(a.name),
    match: Number(a.match) || 0,
  }));

  await env.DB.prepare(
    "INSERT OR REPLACE INTO artist_similar (artist, payload, cached_at) VALUES (?, ?, datetime('now'))",
  )
    .bind(key, JSON.stringify(list))
    .run();
  return list;
}

// 가수의 인기곡 상위 N개
export async function getTopTracks(env: Env, artist: string, limit = 3): Promise<Track[]> {
  const data = await call(env, { method: "artist.gettoptracks", artist, limit: String(limit), autocorrect: "1" });
  return toTracks(data.toptracks?.track);
}

// 전체 차트 인기곡 (취향 정보가 없는 신규 유저용 대체 후보)
export async function getChartTracks(env: Env, limit = 20): Promise<Track[]> {
  const data = await call(env, { method: "chart.gettoptracks", limit: String(limit) });
  return toTracks(data.tracks?.track);
}

function toTracks(raw: any): Track[] {
  const arr = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return arr.map((t: any) => ({
    title: String(t.name),
    artist: String(t.artist?.name ?? t.artist ?? ""),
    url: t.url ? String(t.url) : null,
  }));
}
