// 관리자 API 테스트 (로컬). u1 = 관리자, u2 = 일반 사용자
import { readFileSync } from "node:fs";

const B = "http://127.0.0.1:8787";
const tokens = Object.fromEntries(
  readFileSync("C:/Users/12wkd/Desktop/project_personnel/beep/tools/.test-tokens.txt", "utf8").trim().split("\n").map((l) => l.split("=")),
);
let failed = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${ok ? "" : extra}`);
  if (!ok) failed++;
};
const call = async (method, path, user, body) => {
  const res = await fetch(B + path, {
    method,
    headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

// 권한
let r = await call("GET", "/api/admin/stats", "u2");
check("non-admin blocked from admin API (403)", r.status === 403, JSON.stringify(r.data));
r = await call("POST", "/api/admin/test-accounts", "u2", { count: 1 });
check("non-admin cannot create test accounts (403)", r.status === 403, JSON.stringify(r.data));

// 현황
r = await call("GET", "/api/admin/stats", "u1");
check("admin stats", r.status === 200 && typeof r.data.stats.users === "number", JSON.stringify(r.data));
const before = r.data.stats.test_users;

// /api/me 에 isAdmin 포함
r = await call("GET", "/api/me", "u1");
check("me reports isAdmin=true for admin", r.data.user?.isAdmin === true, JSON.stringify(r.data));
r = await call("GET", "/api/me", "u2");
check("me reports isAdmin=false for user", r.data.user?.isAdmin === false, JSON.stringify(r.data));

// 테스트 계정 생성 (관리자와 자동 친구)
r = await call("POST", "/api/admin/test-accounts", "u1", { count: 3 });
check("create 3 test accounts", r.status === 200 && r.data.created.length === 3, JSON.stringify(r.data));
const testNumbers = (r.data.created || []).map((c) => c.number);
r = await call("GET", "/api/friends", "u1");
check("test accounts are admin's friends", r.data.friends.length === 3, JSON.stringify(r.data));

// 사용자 검색
r = await call("GET", "/api/admin/users?q=test", "u1");
check("user search finds test accounts flagged is_test", r.status === 200 && r.data.users.filter((u) => u.is_test).length >= 3, JSON.stringify(r.data).slice(0, 300));

// 테스트 계정이 보낸 것처럼 메시지 주입 (관리자에게)
const from = testNumbers[0];
r = await call("POST", "/api/admin/simulate", "u1", { from, to: "adminx", kind: "text", body: "안녕하세요" });
check("simulate text from test account to admin", r.status === 200 && r.data.message.from === from, JSON.stringify(r.data));
r = await call("POST", "/api/admin/simulate", "u1", { from, to: "adminx", kind: "song", body: { title: "Blueming", artist: "IU" } });
check("simulate song from test account", r.status === 200 && r.data.message.kind === "song", JSON.stringify(r.data));
r = await call("POST", "/api/admin/simulate", "u1", { from: "bobby", to: "adminx", kind: "text", body: "hi" });
check("simulate refuses non-test sender (400)", r.status === 400, JSON.stringify(r.data));
r = await call("POST", "/api/admin/simulate", "u1", { from, to: "adminx", kind: "text", body: "a".repeat(16) });
check("simulate enforces 15 chars (400)", r.status === 400, JSON.stringify(r.data));
r = await call("POST", "/api/admin/simulate", "u1", { from, to: "nobody", kind: "text", body: "hi" });
check("simulate unknown recipient (404)", r.status === 404, JSON.stringify(r.data));

// 최근 메시지
r = await call("GET", "/api/admin/messages?limit=10", "u1");
check("recent messages include test sender flag", r.status === 200 && r.data.messages.some((m) => m.from_test), JSON.stringify(r.data).slice(0, 200));

// 추천 배치 수동 실행
r = await call("POST", "/api/admin/run-picks", "u1");
check("run-picks executes (lastfmEnabled=false)", r.status === 200 && r.data.lastfmEnabled === false, JSON.stringify(r.data));

// 정리: 테스트 계정 삭제
r = await call("DELETE", "/api/admin/test-accounts", "u1");
check("delete test accounts", r.status === 200 && r.data.deleted >= 3, JSON.stringify(r.data));
r = await call("GET", "/api/friends", "u1");
check("friends cleaned up after delete", r.data.friends.length === 0, JSON.stringify(r.data));
r = await call("GET", "/api/admin/stats", "u1");
check("test_users back to previous count", r.data.stats.test_users === before, `${r.data.stats.test_users} vs ${before}`);

console.log(failed === 0 ? "\nALL PASSED" : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
