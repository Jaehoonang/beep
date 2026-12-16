// 직접 만든 추천 엔진: "하루 한 곡" 선정.
//
// 흐름
// 1) 시드: 유저가 고른 좋아하는 가수 (최대 3명)
// 2) 후보 가수: 시드의 유사 가수 (Last.fm). 최근 7일 안에 친구가 이 가수의 곡을 보내왔다면 가산점
// 3) 후보 곡: 상위 후보 가수의 인기곡
// 4) 점수 = 가수 유사도 × 친구 가산 × 순위 감쇠 / 최근 30일 내 추천한 곡은 제외
// 5) 최고 점수 곡을 오늘의 곡으로 저장
//
// 취향 정보가 없으면 Last.fm 전체 차트에서 고릅니다.
import { getChartTracks, getSimilarArtists, getTopTracks, type Track } from "./lastfm";
import { kstDate } from "./http";
import type { Env } from "./types";

const MAX_SEEDS = 3;
const MAX_CANDIDATE_ARTISTS = 4;
const TRACKS_PER_ARTIST = 3;
const FRIEND_BOOST = 1.5;
const RECENT_DAYS_EXCLUDED = 30;
const MAX_USERS_PER_CRON_RUN = 100; // 무료/유료 플랜의 서브리퀘스트 한도를 넘지 않게 제한

export interface Pick extends Track {}

const key = (t: Track) => `${t.artist.toLowerCase()}|${t.title.toLowerCase()}`;

// 최근 7일 안에 친구가 보낸 곡들의 가수 이름 (가산점 대상)
async function friendSharedArtists(env: Env, userId: string): Promise<Set<string>> {
  const rows = await env.DB.prepare(
    `SELECT body FROM messages
     WHERE recipient_id = ? AND kind = 'song' AND created_at >= datetime('now', '-7 day')
     ORDER BY id DESC LIMIT 50`,
  )
    .bind(userId)
    .all<{ body: string }>();

  const set = new Set<string>();
  for (const row of rows.results) {
    try {
      const { artist } = JSON.parse(row.body) as { artist?: string };
      if (artist) set.add(artist.toLowerCase());
    } catch {
      // 형식이 맞지 않는 메시지는 건너뜀
    }
  }
  return set;
}

// 최근 30일 안에 이미 추천했던 곡들
async function recentPickKeys(env: Env, userId: string): Promise<Set<string>> {
  const rows = await env.DB.prepare(
    `SELECT title, artist FROM daily_picks WHERE user_id = ? AND pick_date >= ?`,
  )
    .bind(userId, kstDate(new Date(Date.now() - RECENT_DAYS_EXCLUDED * 86_400_000)))
    .all<{ title: string; artist: string }>();
  return new Set(rows.results.map((r) => key({ title: r.title, artist: r.artist, url: null })));
}

// 한 유저의 오늘의 곡 선정
export async function pickForUser(env: Env, userId: string): Promise<Pick | null> {
  // 음악 데이터(Last.fm) 키가 없으면 추천 기능은 꺼 둔다 (나중에 키를 넣으면 자동으로 켜짐)
  if (!env.LASTFM_API_KEY) return null;

  const seedRows = await env.DB.prepare("SELECT artist FROM user_artists WHERE user_id = ? LIMIT ?")
    .bind(userId, MAX_SEEDS)
    .all<{ artist: string }>();
  const seeds = seedRows.results.map((r) => r.artist);

  const excluded = await recentPickKeys(env, userId);
  let candidates: { track: Track; score: number }[] = [];

  if (seeds.length === 0) {
    // 취향 정보가 없으면 전체 차트에서 고름
    const chart = await getChartTracks(env, 30);
    candidates = chart.map((track, i) => ({ track, score: 1 - i * 0.01 }));
  } else {
    const seedSet = new Set(seeds.map((s) => s.toLowerCase()));
    const friendArtists = await friendSharedArtists(env, userId);

    // 시드별 유사 가수를 모아 가장 높은 점수만 남김
    const artistScore = new Map<string, { name: string; score: number }>();
    for (const seed of seeds) {
      const similar = await getSimilarArtists(env, seed);
      for (const s of similar) {
        const lower = s.name.toLowerCase();
        if (seedSet.has(lower)) continue;
        const boost = friendArtists.has(lower) ? FRIEND_BOOST : 1;
        const score = s.match * boost;
        const prev = artistScore.get(lower);
        if (!prev || score > prev.score) artistScore.set(lower, { name: s.name, score });
      }
    }

    const topArtists = [...artistScore.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_CANDIDATE_ARTISTS);

    for (const artist of topArtists) {
      const tracks = await getTopTracks(env, artist.name, TRACKS_PER_ARTIST);
      tracks.forEach((track, rank) => {
        candidates.push({ track, score: artist.score * (1 - rank * 0.2) });
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates.find((c) => !excluded.has(key(c.track)));
  return best ? best.track : null;
}

export type PickSource = "engine" | "self";

export async function savePick(env: Env, userId: string, pick: Pick, source: PickSource = "engine"): Promise<void> {
  await env.DB.prepare(
    "INSERT OR REPLACE INTO daily_picks (user_id, pick_date, title, artist, url, source) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(userId, kstDate(), pick.title, pick.artist, pick.url, source)
    .run();
}

// 매일 자정(KST) cron 실행: 오늘 아직 곡이 없는 유저들에게 선정
export async function generateDailyPicks(env: Env): Promise<{ processed: number; saved: number }> {
  const today = kstDate();
  const users = await env.DB.prepare(
    `SELECT u.id FROM users u
     WHERE NOT EXISTS (SELECT 1 FROM daily_picks d WHERE d.user_id = u.id AND d.pick_date = ?)
     LIMIT ?`,
  )
    .bind(today, MAX_USERS_PER_CRON_RUN)
    .all<{ id: string }>();

  let saved = 0;
  for (const user of users.results) {
    try {
      const pick = await pickForUser(env, user.id);
      if (pick) {
        await savePick(env, user.id, pick);
        saved++;
      }
    } catch (err) {
      console.error("pick failed for user", user.id, err);
    }
  }
  return { processed: users.results.length, saved };
}
