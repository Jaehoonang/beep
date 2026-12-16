import { HttpError, json, kstDate, readJson } from "./http";
import { issueSession, readSession, verifyGoogleIdToken } from "./auth";
import { sendPush } from "./push";
import { pickForUser, savePick } from "./picks";
import type { ChatMessage, Env, PublicUser } from "./types";

const NUMBER_PATTERN = /^[a-z0-9]{3,12}$/;
const MAX_TEXT_CHARS = 12; // 짧은 메시지 제한 (글자 수, 이모지 포함 코드포인트 기준)
const MAX_SONG_FIELD = 80;

interface UserRow {
  id: string;
  beep_number: string;
  name: string | null;
  push_token: string | null;
  is_admin: number;
  number_changes: number;
}

const FREE_NUMBER_CHANGES = 1; // 번호는 1회 무료로 바꿀 수 있다

// ---------- 공통 ----------

export async function currentUser(env: Env, request: Request): Promise<UserRow> {
  const auth = request.headers.get("Authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  return loadUserFromToken(env, token);
}

async function loadUserFromToken(env: Env, token: string | null): Promise<UserRow> {
  const userId = token ? await readSession(env, token) : null;
  if (!userId) throw new HttpError(401, "로그인이 필요합니다");
  const user = await env.DB.prepare("SELECT id, beep_number, name, push_token, is_admin, number_changes FROM users WHERE id = ?")
    .bind(userId)
    .first<UserRow>();
  if (!user) throw new HttpError(401, "사용자를 찾을 수 없습니다");
  return user;
}

function publicUser(u: UserRow): PublicUser {
  return {
    number: u.beep_number,
    name: u.name,
    isAdmin: u.is_admin === 1,
    canChangeNumber: (u.number_changes ?? 0) < FREE_NUMBER_CHANGES,
  };
}

function randomNumber(): string {
  // 7자리 숫자 (삐삐 느낌). 처음 가입 시 자동 발급하고, 나중에 커스텀 번호로 바꿀 수 있습니다.
  return String(1_000_000 + Math.floor(Math.random() * 9_000_000));
}

async function createUniqueNumber(env: Env): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const n = randomNumber();
    const exists = await env.DB.prepare("SELECT 1 FROM users WHERE beep_number = ?").bind(n).first();
    if (!exists) return n;
  }
  throw new HttpError(503, "번호를 발급하지 못했습니다. 다시 시도해 주세요");
}

function normalizeNumber(raw: unknown): string {
  const n = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!NUMBER_PATTERN.test(n)) {
    throw new HttpError(400, "번호는 영문 소문자/숫자 3~12자여야 합니다");
  }
  return n;
}

async function userByNumber(env: Env, number: string): Promise<UserRow | null> {
  return env.DB.prepare("SELECT id, beep_number, name, push_token, is_admin FROM users WHERE beep_number = ?")
    .bind(number)
    .first<UserRow>();
}

async function areFriends(env: Env, a: string, b: string): Promise<boolean> {
  const row = await env.DB.prepare("SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?")
    .bind(a, b)
    .first();
  return !!row;
}

// ---------- 로그인 / 내 정보 ----------

// POST /api/auth/google  { idToken }
export async function login(env: Env, request: Request): Promise<Response> {
  const { idToken } = await readJson<{ idToken?: string }>(request);
  if (!idToken) throw new HttpError(400, "idToken이 필요합니다");

  let identity;
  try {
    identity = await verifyGoogleIdToken(env, idToken);
  } catch {
    throw new HttpError(401, "Google 로그인 검증에 실패했습니다");
  }

  let user = await env.DB.prepare("SELECT id, beep_number, name, push_token, is_admin, number_changes FROM users WHERE id = ?")
    .bind(identity.sub)
    .first<UserRow>();

  // 관리자 이메일 목록에 있는 계정이면 관리자로 지정 (지정만 하고, 자동으로 해제하지는 않음)
  const adminEmails = (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const isAdminAccount = !!identity.email && adminEmails.includes(identity.email);

  if (!user) {
    const number = await createUniqueNumber(env);
    await env.DB.prepare("INSERT INTO users (id, beep_number, name, is_admin) VALUES (?, ?, ?, ?)")
      .bind(identity.sub, number, identity.name ?? null, isAdminAccount ? 1 : 0)
      .run();
    user = {
      id: identity.sub,
      beep_number: number,
      name: identity.name ?? null,
      push_token: null,
      is_admin: isAdminAccount ? 1 : 0,
      number_changes: 0,
    };
  } else if (isAdminAccount && user.is_admin !== 1) {
    await env.DB.prepare("UPDATE users SET is_admin = 1 WHERE id = ?").bind(user.id).run();
    user = { ...user, is_admin: 1 };
  }

  return json({ token: await issueSession(env, user.id), user: publicUser(user) });
}

// GET /api/me
export async function me(env: Env, request: Request): Promise<Response> {
  return json({ user: publicUser(await currentUser(env, request)) });
}

// PUT /api/me/number  { number }   — 커스텀 삐삐 번호 변경
export async function changeNumber(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const { number: raw } = await readJson<{ number?: string }>(request);
  const number = normalizeNumber(raw);

  if (number === user.beep_number) return json({ user: publicUser(user) });
  if (number === "admin") throw new HttpError(400, "사용할 수 없는 번호입니다");
  if ((user.number_changes ?? 0) >= FREE_NUMBER_CHANGES) {
    throw new HttpError(402, "번호 무료 변경을 이미 사용했습니다. 추가 변경은 준비 중입니다");
  }

  const taken = await userByNumber(env, number);
  if (taken) throw new HttpError(409, "이미 사용 중인 번호입니다");

  await env.DB.prepare("UPDATE users SET beep_number = ?, number_changes = number_changes + 1 WHERE id = ?").bind(number, user.id).run();
  return json({ user: publicUser({ ...user, beep_number: number, number_changes: (user.number_changes ?? 0) + 1 }) });
}

// GET /api/me/artists  — 내가 등록한 좋아하는 가수
export async function getArtists(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const rows = await env.DB.prepare("SELECT artist FROM user_artists WHERE user_id = ? ORDER BY rowid")
    .bind(user.id)
    .all<{ artist: string }>();
  return json({ artists: rows.results.map((r) => r.artist) });
}

// PUT /api/me/artists  { artists: string[] }  — 좋아하는 가수 (최대 5명, 추천 시드)
export async function setArtists(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const { artists } = await readJson<{ artists?: unknown }>(request);
  if (!Array.isArray(artists)) throw new HttpError(400, "artists 배열이 필요합니다");

  const cleaned = [...new Set(artists.map((a) => String(a).trim()).filter(Boolean))].slice(0, 5);
  if (cleaned.some((a) => a.length > 60)) throw new HttpError(400, "가수 이름이 너무 깁니다");

  const statements = [
    env.DB.prepare("DELETE FROM user_artists WHERE user_id = ?").bind(user.id),
    ...cleaned.map((artist) =>
      env.DB.prepare("INSERT INTO user_artists (user_id, artist) VALUES (?, ?)").bind(user.id, artist),
    ),
  ];
  await env.DB.batch(statements);
  return json({ artists: cleaned });
}

// PUT /api/me/push-token  { token }  — 앱의 Expo 푸시 토큰 등록
export async function setPushToken(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const { token } = await readJson<{ token?: string }>(request);
  if (!token || typeof token !== "string") throw new HttpError(400, "token이 필요합니다");
  await env.DB.prepare("UPDATE users SET push_token = ? WHERE id = ?").bind(token, user.id).run();
  return json({ ok: true });
}

// ---------- 친구 ----------

// GET /api/friends
export async function listFriends(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const rows = await env.DB.prepare(
    `SELECT u.beep_number AS number, u.name AS name
     FROM friendships f JOIN users u ON u.id = f.friend_id
     WHERE f.user_id = ? ORDER BY u.beep_number`,
  )
    .bind(user.id)
    .all<{ number: string; name: string | null }>();
  return json({ friends: rows.results });
}

// POST /api/friends  { number }  — 친구 요청. 상대가 먼저 나에게 요청했었다면 바로 친구가 된다
export async function addFriend(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const { number: raw } = await readJson<{ number?: string }>(request);
  const number = normalizeNumber(raw);

  const friend = await userByNumber(env, number);
  if (!friend) throw new HttpError(404, "해당 번호의 사용자가 없습니다");
  if (friend.id === user.id) throw new HttpError(400, "자기 자신은 추가할 수 없습니다");

  if (await areFriends(env, user.id, friend.id)) {
    return json({ status: "friends", friend: publicUser(friend) });
  }

  const theyAsked = await env.DB.prepare("SELECT 1 FROM friend_requests WHERE from_id = ? AND to_id = ?")
    .bind(friend.id, user.id)
    .first();
  if (theyAsked) {
    await makeFriends(env, user.id, friend.id);
    return json({ status: "friends", friend: publicUser(friend) });
  }

  await env.DB.prepare("INSERT OR IGNORE INTO friend_requests (from_id, to_id) VALUES (?, ?)")
    .bind(user.id, friend.id)
    .run();
  return json({ status: "requested", friend: publicUser(friend) });
}

// 양방향 친구 저장 + 요청 기록 정리
async function makeFriends(env: Env, a: string, b: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO friendships (user_id, friend_id) VALUES (?, ?)").bind(a, b),
    env.DB.prepare("INSERT OR IGNORE INTO friendships (user_id, friend_id) VALUES (?, ?)").bind(b, a),
    env.DB.prepare("DELETE FROM friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)").bind(a, b, b, a),
  ]);
}

// GET /api/friend-requests  — 나에게 온 친구 요청(requests)과 내가 보낸 요청(sent), 각각 최신순
export async function listFriendRequests(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const rows = await env.DB.prepare(
    `SELECT u.beep_number AS number, u.name AS name, r.created_at AS created_at
     FROM friend_requests r JOIN users u ON u.id = r.from_id
     WHERE r.to_id = ? ORDER BY r.created_at DESC, u.beep_number`,
  )
    .bind(user.id)
    .all<{ number: string; name: string | null; created_at: string }>();
  const sent = await env.DB.prepare(
    `SELECT u.beep_number AS number, u.name AS name, r.created_at AS created_at
     FROM friend_requests r JOIN users u ON u.id = r.to_id
     WHERE r.from_id = ? ORDER BY r.created_at DESC, u.beep_number`,
  )
    .bind(user.id)
    .all<{ number: string; name: string | null; created_at: string }>();
  return json({ requests: rows.results, sent: sent.results });
}

// POST /api/friend-requests/cancel  { number }  — 내가 보낸 친구 요청 취소
export async function cancelFriendRequest(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const { number: raw } = await readJson<{ number?: string }>(request);
  const to = await userByNumber(env, normalizeNumber(raw));
  if (!to) throw new HttpError(404, "해당 요청을 찾을 수 없습니다");
  await env.DB.prepare("DELETE FROM friend_requests WHERE from_id = ? AND to_id = ?").bind(user.id, to.id).run();
  return json({ ok: true });
}

// POST /api/friend-requests/respond  { number, accept }  — 친구 요청 수락 또는 거절
export async function respondFriendRequest(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const { number: raw, accept } = await readJson<{ number?: string; accept?: boolean }>(request);
  const from = await userByNumber(env, normalizeNumber(raw));
  if (!from) throw new HttpError(404, "해당 요청을 찾을 수 없습니다");

  const pending = await env.DB.prepare("SELECT 1 FROM friend_requests WHERE from_id = ? AND to_id = ?")
    .bind(from.id, user.id)
    .first();
  if (!pending) throw new HttpError(404, "해당 요청을 찾을 수 없습니다");

  if (accept === true) {
    await makeFriends(env, user.id, from.id);
  } else {
    await env.DB.prepare("DELETE FROM friend_requests WHERE from_id = ? AND to_id = ?").bind(from.id, user.id).run();
  }
  return json({ ok: true, accepted: accept === true });
}

// ---------- 메시지 ----------

function toChatMessage(row: {
  id: number;
  kind: "text" | "song";
  body: string;
  created_at: string;
  sender_number: string;
  recipient_number: string;
}): ChatMessage {
  return {
    id: row.id,
    kind: row.kind,
    body: row.body,
    from: row.sender_number,
    to: row.recipient_number,
    created_at: row.created_at,
  };
}

// GET /api/messages?with=<number>  — 친구와의 최근 대화 50개
export async function listMessages(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const withNumber = normalizeNumber(new URL(request.url).searchParams.get("with"));
  const friend = await userByNumber(env, withNumber);
  if (!friend || !(await areFriends(env, user.id, friend.id))) {
    throw new HttpError(403, "친구와만 대화할 수 있습니다");
  }

  const rows = await env.DB.prepare(
    `SELECT m.id, m.kind, m.body, m.created_at,
            s.beep_number AS sender_number, r.beep_number AS recipient_number
     FROM messages m
     JOIN users s ON s.id = m.sender_id
     JOIN users r ON r.id = m.recipient_id
     WHERE (m.sender_id = ? AND m.recipient_id = ?) OR (m.sender_id = ? AND m.recipient_id = ?)
     ORDER BY m.id DESC LIMIT 50`,
  )
    .bind(user.id, friend.id, friend.id, user.id)
    .all<any>();

  return json({ messages: rows.results.map(toChatMessage).reverse() });
}

// GET /api/friends/online  — 친구 수와 지금 접속 중인 친구 수
export async function friendsOnline(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const friends = await env.DB.prepare("SELECT friend_id FROM friendships WHERE user_id = ?")
    .bind(user.id)
    .all<{ friend_id: string }>();
  const statuses = await Promise.all(
    friends.results.map(async (f) => {
      const stub = env.INBOX.get(env.INBOX.idFromName(f.friend_id));
      const res = await stub.fetch("https://inbox/status");
      const body = (await res.json()) as { online?: boolean };
      return body.online === true;
    }),
  );
  return json({ total: friends.results.length, online: statuses.filter(Boolean).length });
}

// GET /api/me/today  — 오늘(KST) 받은 연락 수, 보낸 연락 수
export async function todayStats(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const row = await env.DB.prepare(
    `SELECT
       COALESCE(SUM(CASE WHEN recipient_id = ? THEN 1 ELSE 0 END), 0) AS received,
       COALESCE(SUM(CASE WHEN sender_id = ? THEN 1 ELSE 0 END), 0) AS sent
     FROM messages
     WHERE date(created_at, '+9 hours') = ? AND (sender_id = ? OR recipient_id = ?)`,
  )
    .bind(user.id, user.id, kstDate(), user.id, user.id)
    .first<{ received: number; sent: number }>();
  return json({ received: row?.received ?? 0, sent: row?.sent ?? 0 });
}

// 오늘의 날씨(마음 날씨) 선택지 (짧은 한 단어)
export const MOODS = ["맑음", "흐림", "비", "눈", "바람"] as const; // 마음 날씨

// GET /api/me/mood  — 오늘 고른 기분 (없으면 null)
export async function getMood(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const row = await env.DB.prepare("SELECT mood FROM daily_moods WHERE user_id = ? AND mood_date = ?")
    .bind(user.id, kstDate())
    .first<{ mood: string }>();
  return json({ mood: row?.mood ?? null });
}

// GET /api/friends/weather  — 친구들의 오늘 날씨 (안 고른 친구는 null)
export async function friendsWeather(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const rows = await env.DB.prepare(
    `SELECT u.beep_number AS number, u.name AS name, m.mood AS weather
     FROM friendships f
     JOIN users u ON u.id = f.friend_id
     LEFT JOIN daily_moods m ON m.user_id = u.id AND m.mood_date = ?
     WHERE f.user_id = ?
     ORDER BY u.beep_number`,
  )
    .bind(kstDate(), user.id)
    .all<{ number: string; name: string | null; weather: string | null }>();
  return json({ friends: rows.results });
}

// GET /api/friends/forecast  — 친구별 최근 7일 연락 횟수(일기예보용) + 오늘 고른 날씨
export async function friendsForecast(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const rows = await env.DB.prepare(
    `SELECT u.beep_number AS number, u.name AS name,
       (SELECT COUNT(*) FROM messages m
         WHERE ((m.sender_id = ? AND m.recipient_id = u.id) OR (m.sender_id = u.id AND m.recipient_id = ?))
           AND m.created_at >= datetime('now', '-7 day')) AS count7,
       dm.mood AS weather
     FROM friendships f
     JOIN users u ON u.id = f.friend_id
     LEFT JOIN daily_moods dm ON dm.user_id = u.id AND dm.mood_date = ?
     WHERE f.user_id = ?
     ORDER BY count7 DESC, u.beep_number`,
  )
    .bind(user.id, user.id, kstDate(), user.id)
    .all<{ number: string; name: string | null; count7: number; weather: string | null }>();
  return json({ friends: rows.results });
}

// GET /api/friends/week?with=<번호>  — 그 친구와의 최근 7일 날씨(오늘 포함, 오래된 날부터)
export async function friendWeek(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const number = normalizeNumber(new URL(request.url).searchParams.get("with"));
  // 내 번호면 나 자신의 주간 날씨, 아니면 친구인지 확인한 뒤 그 친구의 날씨
  const friend =
    number === user.beep_number
      ? { id: user.id, number }
      : await env.DB.prepare(
          `SELECT u.id AS id, u.beep_number AS number FROM friendships f
           JOIN users u ON u.id = f.friend_id
           WHERE f.user_id = ? AND u.beep_number = ?`,
        )
          .bind(user.id, number)
          .first<{ id: string; number: string }>();
  if (!friend) throw new HttpError(404, "친구를 찾을 수 없습니다");

  const today = kstDate();
  const dates: string[] = [];
  for (let i = 6; i >= 0; i--) {
    dates.push(kstDate(new Date(Date.parse(today + "T00:00:00Z") - i * 86400000)));
  }
  const rows = await env.DB.prepare(
    `SELECT mood_date, mood FROM daily_moods WHERE user_id = ? AND mood_date >= ? AND mood_date <= ?`,
  )
    .bind(friend.id, dates[0], today)
    .all<{ mood_date: string; mood: string }>();
  const byDate = new Map(rows.results.map((r) => [r.mood_date, r.mood]));
  return json({ number: friend.number, days: dates.map((d) => ({ date: d, mood: byDate.get(d) ?? null })) });
}

// PUT /api/me/mood  { mood }  — 오늘의 기분 고르기 (하루 한 번, 다시 고르면 바뀜)
export async function setMood(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const { mood } = await readJson<{ mood?: string }>(request);
  if (!MOODS.includes(mood as (typeof MOODS)[number])) throw new HttpError(400, "없는 기분입니다");
  await env.DB.prepare("INSERT OR REPLACE INTO daily_moods (user_id, mood_date, mood) VALUES (?, ?, ?)")
    .bind(user.id, kstDate(), mood)
    .run();
  return json({ mood });
}

// GET /api/inbox  — 나에게 온 최근 연락 30개 (최신순)
export async function listInbox(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const rows = await env.DB.prepare(
    `SELECT m.id, m.kind, m.body, m.created_at,
            s.beep_number AS sender_number, r.beep_number AS recipient_number
     FROM messages m
     JOIN users s ON s.id = m.sender_id
     JOIN users r ON r.id = m.recipient_id
     WHERE m.recipient_id = ?
     ORDER BY m.id DESC LIMIT 30`,
  )
    .bind(user.id)
    .all<any>();
  return json({ messages: rows.results.map(toChatMessage) });
}

// 메시지를 DB에 저장하고 상대에게 전달 (연결 중이면 실시간, 아니면 푸시 알림)
export async function storeAndDeliver(
  env: Env,
  sender: UserRow,
  recipient: UserRow,
  kind: "text" | "song",
  body: string,
): Promise<ChatMessage> {
  const result = await env.DB.prepare(
    "INSERT INTO messages (sender_id, recipient_id, kind, body) VALUES (?, ?, ?, ?)",
  )
    .bind(sender.id, recipient.id, kind, body)
    .run();

  const message: ChatMessage = {
    id: Number(result.meta.last_row_id),
    kind,
    body,
    from: sender.beep_number,
    to: recipient.beep_number,
    created_at: new Date().toISOString(),
  };

  const stub = env.INBOX.get(env.INBOX.idFromName(recipient.id));
  const res = await stub.fetch("https://inbox/deliver", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "message", message }),
  });
  const { delivered } = (await res.json()) as { delivered: number };

  // 상대 앱이 연결되어 있지 않으면 푸시 알림
  if (delivered === 0 && recipient.push_token) {
    const preview = kind === "song" ? "🎵 곡을 보냈습니다" : body;
    await sendPush(recipient.push_token, `삐- ${sender.beep_number}`, preview);
  }
  return message;
}

// POST /api/messages  { to, body }  — 짧은 글 (1~12자)
export async function sendMessage(env: Env, request: Request): Promise<Response> {
  const sender = await currentUser(env, request);
  const { to, body } = await readJson<{ to?: string; body?: string }>(request);

  const text = typeof body === "string" ? body.trim() : "";
  const length = Array.from(text).length;
  if (length < 1 || length > MAX_TEXT_CHARS) {
    throw new HttpError(400, `메시지는 1~${MAX_TEXT_CHARS}자여야 합니다`);
  }

  const recipient = await userByNumber(env, normalizeNumber(to));
  // 내 번호로 보내면 나에게 남기는 말(내 날씨 참견하기). 그 밖에는 친구에게만 보낼 수 있다
  const toSelf = !!recipient && recipient.id === sender.id;
  if (!recipient || (!toSelf && !(await areFriends(env, sender.id, recipient.id)))) {
    throw new HttpError(403, "친구에게만 보낼 수 있습니다");
  }

  const message = await storeAndDeliver(env, sender, recipient, "text", text);
  return json({ message });
}

// POST /api/songs  { to, title, artist }  — 친구에게 곡 추천
export async function sendSong(env: Env, request: Request): Promise<Response> {
  const sender = await currentUser(env, request);
  const { to, title, artist } = await readJson<{ to?: string; title?: string; artist?: string }>(request);

  const t = typeof title === "string" ? title.trim() : "";
  const a = typeof artist === "string" ? artist.trim() : "";
  if (!t || !a || t.length > MAX_SONG_FIELD || a.length > MAX_SONG_FIELD) {
    throw new HttpError(400, "곡 제목과 가수 이름을 입력해 주세요");
  }

  const recipient = await userByNumber(env, normalizeNumber(to));
  if (!recipient || !(await areFriends(env, sender.id, recipient.id))) {
    throw new HttpError(403, "친구에게만 보낼 수 있습니다");
  }

  const message = await storeAndDeliver(env, sender, recipient, "song", JSON.stringify({ title: t, artist: a }));
  return json({ message });
}

// ---------- 오늘의 곡 ----------

// GET /api/today  — 오늘의 곡 (없으면 지금 계산해서 저장)
export async function todaysPick(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const today = kstDate();

  let row = await env.DB.prepare("SELECT title, artist, url, source FROM daily_picks WHERE user_id = ? AND pick_date = ?")
    .bind(user.id, today)
    .first<{ title: string; artist: string; url: string | null; source: "engine" | "self" }>();

  if (!row) {
    const pick = await pickForUser(env, user.id);
    if (pick) {
      await savePick(env, user.id, pick);
      row = { title: pick.title, artist: pick.artist, url: pick.url, source: "engine" };
    }
  }
  return json({ date: today, pick: row ?? null });
}

// PUT /api/today  { title, artist }  — 내가 고른 오늘의 곡. 친구 모두에게 곡 추천으로 보낸다
export async function setTodaysPick(env: Env, request: Request): Promise<Response> {
  const user = await currentUser(env, request);
  const { title, artist } = await readJson<{ title?: string; artist?: string }>(request);

  const t = typeof title === "string" ? title.trim() : "";
  const a = typeof artist === "string" ? artist.trim() : "";
  if (!t || !a || t.length > MAX_SONG_FIELD || a.length > MAX_SONG_FIELD) {
    throw new HttpError(400, "곡 제목과 가수 이름을 입력해 주세요");
  }

  await savePick(env, user.id, { title: t, artist: a, url: null }, "self");

  const friends = await env.DB.prepare(
    "SELECT u.* FROM friendships f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ?",
  )
    .bind(user.id)
    .all<UserRow>();
  const body = JSON.stringify({ title: t, artist: a });
  for (const friend of friends.results) {
    await storeAndDeliver(env, user, friend, "song", body);
  }

  return json({ date: kstDate(), pick: { title: t, artist: a, url: null, source: "self" }, shared: friends.results.length });
}

// ---------- 실시간 연결 ----------

// GET /api/ws?token=<세션>  — WebSocket 업그레이드 (앱이 연결 유지)
export async function connectSocket(env: Env, request: Request): Promise<Response> {
  if (request.headers.get("Upgrade") !== "websocket") {
    throw new HttpError(426, "WebSocket 연결이 필요합니다");
  }
  const token = new URL(request.url).searchParams.get("token");
  const user = await loadUserFromToken(env, token);
  const stub = env.INBOX.get(env.INBOX.idFromName(user.id));
  return stub.fetch(new Request("https://inbox/ws", request));
}
