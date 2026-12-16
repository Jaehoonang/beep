import { API_URL } from "./config";

export interface User {
  number: string;
  name: string | null;
  isAdmin: boolean;
  canChangeNumber?: boolean; // 무료 번호 변경을 아직 쓰지 않았는지
}

export interface AdminStats {
  users: number;
  test_users: number;
  friend_pairs: number;
  messages: number;
  messages_24h: number;
  picks_today: number;
}

export interface AdminUser {
  number: string;
  name: string | null;
  is_admin: boolean;
  is_test: boolean;
  created_at: string;
  friends: number;
}

export interface AdminMessage extends Message {
  from_number: string;
  to_number: string;
  from_test: boolean;
}

export interface Friend {
  number: string;
  name: string | null;
}

export interface Message {
  id: number;
  kind: "text" | "song";
  body: string;
  from: string;
  to: string;
  created_at: string;
}

export interface Pick {
  title: string;
  artist: string;
  url: string | null;
  source?: "engine" | "self"; // engine: 추천 엔진, self: 내가 고른 곡
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, opts: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "요청에 실패했습니다");
  return data as T;
}

export const api = {
  login: (idToken: string) => request<{ token: string; user: User }>("/api/auth/google", { method: "POST", body: { idToken } }),
  me: (token: string) => request<{ user: User }>("/api/me", { token }),
  changeNumber: (token: string, number: string) =>
    request<{ user: User }>("/api/me/number", { method: "PUT", body: { number }, token }),
  artists: (token: string) => request<{ artists: string[] }>("/api/me/artists", { token }),
  setArtists: (token: string, artists: string[]) =>
    request<{ artists: string[] }>("/api/me/artists", { method: "PUT", body: { artists }, token }),
  setPushToken: (token: string, pushToken: string) =>
    request<{ ok: true }>("/api/me/push-token", { method: "PUT", body: { token: pushToken }, token }),
  friends: (token: string) => request<{ friends: Friend[] }>("/api/friends", { token }),
  friendRequests: (token: string) =>
    request<{ requests: { number: string; name: string | null; created_at: string }[]; sent: { number: string; name: string | null; created_at: string }[] }>("/api/friend-requests", { token }),
  cancelFriendRequest: (token: string, number: string) =>
    request<{ ok: true }>("/api/friend-requests/cancel", { method: "POST", body: { number }, token }),
  respondFriendRequest: (token: string, number: string, accept: boolean) =>
    request<{ ok: true; accepted: boolean }>("/api/friend-requests/respond", { method: "POST", body: { number, accept }, token }),
  addFriend: (token: string, number: string) =>
    request<{ status: "friends" | "requested"; friend: Friend }>("/api/friends", { method: "POST", body: { number }, token }),
  forecast: (token: string) =>
    request<{ friends: { number: string; name: string | null; count7: number; weather: string | null }[] }>("/api/friends/forecast", { token }),
  friendWeek: (token: string, number: string) =>
    request<{ number: string; days: { date: string; mood: string | null }[] }>(`/api/friends/week?with=${encodeURIComponent(number)}`, { token }),
  friendsWeather: (token: string) =>
    request<{ friends: { number: string; name: string | null; weather: string | null }[] }>("/api/friends/weather", { token }),
  mood: (token: string) => request<{ mood: string | null }>("/api/me/mood", { token }),
  setMood: (token: string, mood: string) =>
    request<{ mood: string }>("/api/me/mood", { method: "PUT", body: { mood }, token }),
  todayStats: (token: string) => request<{ received: number; sent: number }>("/api/me/today", { token }),
  friendsOnline: (token: string) => request<{ total: number; online: number }>("/api/friends/online", { token }),
  inbox: (token: string) => request<{ messages: Message[] }>("/api/inbox", { token }),
  messages: (token: string, number: string) =>
    request<{ messages: Message[] }>(`/api/messages?with=${encodeURIComponent(number)}`, { token }),
  sendText: (token: string, to: string, body: string) =>
    request<{ message: Message }>("/api/messages", { method: "POST", body: { to, body }, token }),
  sendSong: (token: string, to: string, title: string, artist: string) =>
    request<{ message: Message }>("/api/songs", { method: "POST", body: { to, title, artist }, token }),
  today: (token: string) => request<{ date: string; pick: Pick | null }>("/api/today", { token }),
  setToday: (token: string, title: string, artist: string) =>
    request<{ date: string; pick: Pick; shared: number }>("/api/today", { method: "PUT", body: { title, artist }, token }),

  // 관리자 전용
  adminLogin: (id: string, password: string) =>
    request<{ token: string; user: User }>("/api/admin/login", { method: "POST", body: { id, password } }),
  adminStats: (token: string) =>
    request<{ stats: AdminStats; lastfmEnabled: boolean }>("/api/admin/stats", { token }),
  adminUsers: (token: string, q: string) =>
    request<{ users: AdminUser[] }>(`/api/admin/users?q=${encodeURIComponent(q)}`, { token }),
  adminCreateTests: (token: string, count: number) =>
    request<{ created: { number: string; name: string }[] }>("/api/admin/test-accounts", {
      method: "POST",
      body: { count },
      token,
    }),
  adminDeleteTests: (token: string) =>
    request<{ deleted: number }>("/api/admin/test-accounts", { method: "DELETE", token }),
  adminSimulate: (token: string, from: string, to: string, kind: "text" | "song", body: string | { title: string; artist: string }) =>
    request<{ message: Message }>("/api/admin/simulate", { method: "POST", body: { from, to, kind, body }, token }),
  adminRunPicks: (token: string) =>
    request<{ processed: number; saved: number; lastfmEnabled: boolean }>("/api/admin/run-picks", {
      method: "POST",
      token,
    }),
  adminMessages: (token: string, limit = 50) =>
    request<{ messages: AdminMessage[] }>(`/api/admin/messages?limit=${limit}`, { token }),
};

// 실시간 연결 주소 (http → ws)
export function socketUrl(token: string): string {
  return `${API_URL.replace(/^http/, "ws")}/api/ws?token=${encodeURIComponent(token)}`;
}
