// 관리자 API. 모든 요청은 is_admin = 1 인 계정만 사용할 수 있습니다.
// 테스트 계정은 id가 "test:" 로 시작하며, 실제 Google 로그인 없이 만들어집니다.
import { issueSession } from "./auth";
import { HttpError, json, kstDate, readJson } from "./http";
import { generateDailyPicks } from "./picks";
import { currentUser, storeAndDeliver } from "./routes";
import type { Env } from "./types";

const TEST_PREFIX = "test:";
const TEST_LIKE = "test:%";
const MAX_TEST_ACCOUNTS_PER_CALL = 20;

// 관리자 전용 로그인 계정 (Google 계정과 별개). 번호 "admin" 은 예약어라 다른 사용자가 쓸 수 없습니다.
export const ADMIN_ACCOUNT_ID = "admin:account";
export const ADMIN_RESERVED_NUMBER = "admin";

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

// 길이와 무관하게 같은 시간이 걸리도록 해시를 비교
async function safeEqual(a: string, b: string): Promise<boolean> {
  const x = await sha256(a);
  const y = await sha256(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// POST /api/admin/login  { id, password }  — 관리자 아이디/비밀번호 로그인
export async function adminLogin(env: Env, request: Request): Promise<Response> {
  if (!env.ADMIN_ID || !env.ADMIN_PASSWORD) {
    throw new HttpError(503, "관리자 로그인이 설정되지 않았습니다");
  }
  const { id, password } = await readJson<{ id?: string; password?: string }>(request);

  const idOk = await safeEqual(String(id ?? ""), env.ADMIN_ID);
  const pwOk = await safeEqual(String(password ?? ""), env.ADMIN_PASSWORD);
  if (!idOk || !pwOk) {
    // 무작위 대입 공격을 조금 늦추기 위해 실패 시 1초 대기
    await new Promise((resolve) => setTimeout(resolve, 1000));
    throw new HttpError(401, "아이디 또는 비밀번호가 올바르지 않습니다");
  }

  // 관리자 계정 행이 없으면 만든다 (관리자 API가 users 행을 기준으로 권한을 확인하기 때문)
  await env.DB.prepare(
    "INSERT OR IGNORE INTO users (id, beep_number, name, is_admin) VALUES (?, ?, ?, 1)",
  )
    .bind(ADMIN_ACCOUNT_ID, ADMIN_RESERVED_NUMBER, "관리자")
    .run();
  await env.DB.prepare("UPDATE users SET is_admin = 1 WHERE id = ?").bind(ADMIN_ACCOUNT_ID).run();

  const token = await issueSession(env, ADMIN_ACCOUNT_ID);
  return json({
    token,
    user: { number: ADMIN_RESERVED_NUMBER, name: "관리자", isAdmin: true },
  });
}

async function requireAdmin(env: Env, request: Request) {
  const user = await currentUser(env, request);
  const row = await env.DB.prepare("SELECT is_admin FROM users WHERE id = ?").bind(user.id).first<{ is_admin: number }>();
  if (!row || row.is_admin !== 1) throw new HttpError(403, "관리자만 사용할 수 있습니다");
  return user;
}

function randomDigits(n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 10);
  return s;
}

// GET /api/admin/stats — 서비스 현황
export async function stats(env: Env, request: Request): Promise<Response> {
  await requireAdmin(env, request);
  const row = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM users WHERE id LIKE ?) AS test_users,
       (SELECT COUNT(*) FROM friendships) / 2 AS friend_pairs,
       (SELECT COUNT(*) FROM messages) AS messages,
       (SELECT COUNT(*) FROM messages WHERE created_at >= datetime('now', '-1 day')) AS messages_24h,
       (SELECT COUNT(*) FROM daily_picks WHERE pick_date = ?) AS picks_today`,
  )
    .bind(TEST_LIKE, kstDate())
    .first<Record<string, number>>();
  return json({ stats: row, lastfmEnabled: !!env.LASTFM_API_KEY });
}

// GET /api/admin/users?q=  — 사용자 검색 (번호/이름)
export async function listUsers(env: Env, request: Request): Promise<Response> {
  await requireAdmin(env, request);
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const like = `%${q}%`;
  const rows = await env.DB.prepare(
    `SELECT u.beep_number AS number, u.name, u.is_admin, u.id LIKE ? AS is_test, u.created_at,
            (SELECT COUNT(*) FROM friendships f WHERE f.user_id = u.id) AS friends
     FROM users u
     WHERE ? = '' OR u.beep_number LIKE ? OR u.name LIKE ?
     ORDER BY u.created_at DESC LIMIT 100`,
  )
    .bind(TEST_LIKE, q, like, like)
    .all<{ number: string; name: string | null; is_admin: number; is_test: number; created_at: string; friends: number }>();

  return json({
    users: rows.results.map((r) => ({ ...r, is_admin: r.is_admin === 1, is_test: r.is_test === 1 })),
  });
}

// POST /api/admin/test-accounts  { count }  — 테스트 계정 생성 (관리자와 자동으로 친구가 됨)
export async function createTestAccounts(env: Env, request: Request): Promise<Response> {
  const admin = await requireAdmin(env, request);
  const { count } = await readJson<{ count?: number }>(request);
  const n = Math.min(MAX_TEST_ACCOUNTS_PER_CALL, Math.max(1, Math.floor(Number(count) || 1)));

  const created: { number: string; name: string }[] = [];
  for (let i = 0; i < n; i++) {
    const suffix = randomDigits(6);
    const id = `${TEST_PREFIX}${suffix}`;
    const number = `test${suffix}`;
    const name = `테스트 ${suffix.slice(-3)}`;
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users (id, beep_number, name) VALUES (?, ?, ?)").bind(id, number, name),
      env.DB.prepare("INSERT INTO friendships (user_id, friend_id) VALUES (?, ?)").bind(admin.id, id),
      env.DB.prepare("INSERT INTO friendships (user_id, friend_id) VALUES (?, ?)").bind(id, admin.id),
    ]);
    created.push({ number, name });
  }
  return json({ created });
}

// DELETE /api/admin/test-accounts  — 테스트 계정과 그 데이터 전부 삭제
export async function deleteTestAccounts(env: Env, request: Request): Promise<Response> {
  await requireAdmin(env, request);
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE id LIKE ?")
    .bind(TEST_LIKE)
    .first<{ n: number }>();

  await env.DB.batch([
    env.DB.prepare("DELETE FROM messages WHERE sender_id LIKE ? OR recipient_id LIKE ?").bind(TEST_LIKE, TEST_LIKE),
    env.DB.prepare("DELETE FROM friendships WHERE user_id LIKE ? OR friend_id LIKE ?").bind(TEST_LIKE, TEST_LIKE),
    env.DB.prepare("DELETE FROM user_artists WHERE user_id LIKE ?").bind(TEST_LIKE),
    env.DB.prepare("DELETE FROM daily_picks WHERE user_id LIKE ?").bind(TEST_LIKE),
    env.DB.prepare("DELETE FROM users WHERE id LIKE ?").bind(TEST_LIKE),
  ]);
  return json({ deleted: count?.n ?? 0 });
}

// POST /api/admin/simulate  { from, to, kind, body }
// 테스트 계정이 보낸 것처럼 메시지를 넣습니다. 실시간 전달/푸시 동작을 확인할 때 씁니다.
export async function simulateMessage(env: Env, request: Request): Promise<Response> {
  await requireAdmin(env, request);
  const { from, to, kind, body } = await readJson<{ from?: string; to?: string; kind?: string; body?: string }>(request);

  const sender = await env.DB.prepare("SELECT id, beep_number, name, push_token, is_admin FROM users WHERE beep_number = ? AND id LIKE ?")
    .bind(String(from ?? ""), TEST_LIKE)
    .first<any>();
  if (!sender) throw new HttpError(400, "보낸 사람은 테스트 계정이어야 합니다");

  const recipient = await env.DB.prepare("SELECT id, beep_number, name, push_token, is_admin FROM users WHERE beep_number = ?")
    .bind(String(to ?? ""))
    .first<any>();
  if (!recipient) throw new HttpError(404, "받는 사람을 찾을 수 없습니다");

  if (kind === "song") {
    const title = typeof (body as any)?.title === "string" ? (body as any).title : "";
    const artist = typeof (body as any)?.artist === "string" ? (body as any).artist : "";
    if (!title || !artist) throw new HttpError(400, "곡 제목과 가수가 필요합니다");
    const message = await storeAndDeliver(env, sender, recipient, "song", JSON.stringify({ title, artist }));
    return json({ message });
  }

  const text = typeof body === "string" ? body.trim() : "";
  const length = Array.from(text).length;
  if (length < 1 || length > 15) throw new HttpError(400, "메시지는 1~15자여야 합니다");
  const message = await storeAndDeliver(env, sender, recipient, "text", text);
  return json({ message });
}

// POST /api/admin/run-picks  — 오늘의 추천 배치를 지금 실행
export async function runPicks(env: Env, request: Request): Promise<Response> {
  await requireAdmin(env, request);
  const result = await generateDailyPicks(env);
  return json({ ...result, lastfmEnabled: !!env.LASTFM_API_KEY });
}

// GET /api/admin/messages?limit=  — 최근 메시지 (전체)
export async function recentMessages(env: Env, request: Request): Promise<Response> {
  await requireAdmin(env, request);
  const limit = Math.min(200, Math.max(1, Number(new URL(request.url).searchParams.get("limit")) || 50));
  const rows = await env.DB.prepare(
    `SELECT m.id, m.kind, m.body, m.created_at,
            s.beep_number AS from_number, r.beep_number AS to_number,
            s.id LIKE ? AS from_test
     FROM messages m
     JOIN users s ON s.id = m.sender_id
     JOIN users r ON r.id = m.recipient_id
     ORDER BY m.id DESC LIMIT ?`,
  )
    .bind(TEST_LIKE, limit)
    .all<any>();
  return json({ messages: rows.results.map((r) => ({ ...r, from_test: r.from_test === 1 })) });
}

export { TEST_PREFIX };
