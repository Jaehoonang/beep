import {
  adminLogin,
  createTestAccounts as adminCreateTest,
  deleteTestAccounts as adminDeleteTest,
  listUsers as adminUsers,
  recentMessages as adminMessages,
  runPicks as adminRunPicks,
  simulateMessage as adminSimulate,
  stats as adminStats,
} from "./admin";
import { HttpError, json } from "./http";
import { generateDailyPicks } from "./picks";
import {
  addFriend,
  changeNumber,
  connectSocket,
  listFriends,
  listMessages,
  listInbox,
  friendsOnline,
  todayStats,
  getMood,
  friendsWeather,
  friendsForecast,
  friendWeek,
  getArtists,
  listFriendRequests,
  respondFriendRequest,
  cancelFriendRequest,
  setMood,
  login,
  me,
  sendMessage,
  sendSong,
  setArtists,
  setPushToken,
  todaysPick,
  setTodaysPick,
} from "./routes";
import type { Env } from "./types";

export { InboxDO } from "./inbox";

type Handler = (env: Env, request: Request) => Promise<Response>;

// 응답에 헤더를 덧붙인다 (WebSocket 업그레이드 응답은 헤더를 바꾸면 안 되므로 그대로 둠)
function withHeaders(res: Response, extra: Record<string, string>): Response {
  if (res.status === 101 || Object.keys(extra).length === 0) return res;
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

// 메서드 + 경로 → 처리 함수
const routes: Record<string, Handler> = {
  "POST /api/auth/google": login,
  "GET /api/me": me,
  "PUT /api/me/number": changeNumber,
  "GET /api/me/artists": getArtists,
  "PUT /api/me/artists": setArtists,
  "PUT /api/me/push-token": setPushToken,
  "GET /api/friends": listFriends,
  "POST /api/friends": addFriend,
  "GET /api/friend-requests": listFriendRequests,
  "POST /api/friend-requests/respond": respondFriendRequest,
  "POST /api/friend-requests/cancel": cancelFriendRequest,
  "GET /api/messages": listMessages,
  "GET /api/inbox": listInbox,
  "GET /api/friends/online": friendsOnline,
  "GET /api/me/today": todayStats,
  "GET /api/me/mood": getMood,
  "GET /api/friends/weather": friendsWeather,
  "GET /api/friends/forecast": friendsForecast,
  "GET /api/friends/week": friendWeek,
  "PUT /api/me/mood": setMood,
  "POST /api/messages": sendMessage,
  "POST /api/songs": sendSong,
  "GET /api/today": todaysPick,
  "PUT /api/today": setTodaysPick,
  "GET /api/ws": connectSocket,

  // 관리자 전용
  "POST /api/admin/login": adminLogin,
  "GET /api/admin/stats": adminStats,
  "GET /api/admin/users": adminUsers,
  "POST /api/admin/test-accounts": adminCreateTest,
  "DELETE /api/admin/test-accounts": adminDeleteTest,
  "POST /api/admin/simulate": adminSimulate,
  "POST /api/admin/run-picks": adminRunPicks,
  "GET /api/admin/messages": adminMessages,
};

// 웹 미리보기 등 브라우저에서 호출할 수 있는 출처 목록 (쉼표 구분). 네이티브 앱은 CORS와 무관합니다.
const DEFAULT_WEB_ORIGINS = "http://localhost:8081,http://127.0.0.1:8081";

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get("Origin");
  if (!origin) return {};
  const allowed = (env.WEB_ORIGINS ?? DEFAULT_WEB_ORIGINS)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!allowed.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    Vary: "Origin",
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(request, env);

    // 브라우저의 사전 확인 요청
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const { pathname } = new URL(request.url);
    const handler = routes[`${request.method} ${pathname}`];
    if (!handler) return withHeaders(json({ error: "not found" }, 404), cors);

    try {
      return withHeaders(await handler(env, request), cors);
    } catch (err) {
      if (err instanceof HttpError) return withHeaders(json({ error: err.message }, err.status), cors);
      console.error("unhandled", err);
      return withHeaders(json({ error: "서버 오류가 발생했습니다" }, 500), cors);
    }
  },

  // 매일 자정(KST) 하루 한 곡 추천 배치
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(generateDailyPicks(env).then((r) => console.log("daily picks", r)));
  },
} satisfies ExportedHandler<Env>;
