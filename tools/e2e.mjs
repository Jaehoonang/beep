// 로컬 백엔드 end-to-end 테스트 (테스트용 세션 토큰 사용)
import { readFileSync } from "node:fs";

const B = "http://127.0.0.1:8787";
const tokens = Object.fromEntries(
  readFileSync("C:/Users/12wkd/Desktop/project_personnel/beep/tools/.test-tokens.txt", "utf8")
    .trim()
    .split("\n")
    .map((l) => l.split("=")),
);
const auth = (u) => ({ Authorization: `Bearer ${tokens[u]}`, "Content-Type": "application/json" });
let failed = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${extra}`);
  if (!ok) failed++;
};
const call = async (method, path, user, body) => {
  const res = await fetch(B + path, {
    method,
    headers: user ? auth(user) : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

// 1. 내 정보
let r = await call("GET", "/api/me", "u1");
check("me returns number", r.status === 200 && r.data.user.number === "1234567", JSON.stringify(r.data));

// 2. 커스텀 번호 변경 + 중복 방지
r = await call("PUT", "/api/me/number", "u1", { number: "Alice1" });
check("custom number lowercased and saved", r.status === 200 && r.data.user.number === "alice1", JSON.stringify(r.data));
r = await call("PUT", "/api/me/number", "u2", { number: "alice1" });
check("duplicate number rejected (409)", r.status === 409, JSON.stringify(r.data));
r = await call("PUT", "/api/me/number", "u2", { number: "ab" });
check("too-short number rejected (400)", r.status === 400, JSON.stringify(r.data));
await call("PUT", "/api/me/number", "u2", { number: "bobby" });

// 3. 친구 추가
r = await call("POST", "/api/friends", "u1", { number: "alice1" });
check("cannot add self (400)", r.status === 400, JSON.stringify(r.data));
r = await call("POST", "/api/friends", "u1", { number: "bobby" });
check("add friend by number", r.status === 200 && r.data.friend.number === "bobby", JSON.stringify(r.data));
r = await call("GET", "/api/friends", "u2");
check("friendship is mutual", r.data.friends?.some((f) => f.number === "alice1"), JSON.stringify(r.data));

// 4. 메시지 길이 제한
r = await call("POST", "/api/messages", "u1", { to: "bobby", body: "a".repeat(16) });
check("16 chars rejected (400)", r.status === 400, JSON.stringify(r.data));
r = await call("POST", "/api/messages", "u1", { to: "bobby", body: "" });
check("empty message rejected (400)", r.status === 400, JSON.stringify(r.data));

// 5. 실시간 전달: u2 가 WebSocket 연결 → u1 이 메시지 전송
const received = [];
const ws = new WebSocket(`ws://127.0.0.1:8787/api/ws?token=${tokens.u2}`);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = () => rej(new Error("ws error"));
});
ws.onmessage = (e) => received.push(e.data);

r = await call("POST", "/api/messages", "u1", { to: "bobby", body: "밥 먹을래?" });
check("send text message (<=15 chars, Korean)", r.status === 200 && r.data.message.body === "밥 먹을래?", JSON.stringify(r.data));
await new Promise((res) => setTimeout(res, 800));
const live = received.map((s) => JSON.parse(s)).find((p) => p.type === "message");
check("live delivery over WebSocket to connected friend", !!live && live.message.from === "alice1", JSON.stringify(received));

// 6. 곡 추천 메시지
r = await call("POST", "/api/songs", "u1", { to: "bobby", title: "Blueming", artist: "IU" });
check("send song recommendation", r.status === 200 && r.data.message.kind === "song", JSON.stringify(r.data));

// 7. 대화 조회
r = await call("GET", "/api/messages?with=bobby", "u1");
check("conversation history has 2 messages", r.status === 200 && r.data.messages.length === 2, JSON.stringify(r.data));

// 8. 친구 아닌 사람과는 대화 불가
const stranger = await call("GET", "/api/messages?with=bobby", "u3");
check("non-friend (u3) cannot read conversation (403)", stranger.status === 403, JSON.stringify(stranger.data));
const strangerSend = await call("POST", "/api/messages", "u3", { to: "bobby", body: "안녕" });
check("non-friend (u3) cannot send (403)", strangerSend.status === 403, JSON.stringify(strangerSend.data));

// 9. 오늘의 곡: Last.fm 키 없음 → 추천 꺼진 상태 (null)
r = await call("GET", "/api/today", "u1");
check("today's pick is null while Last.fm is disabled", r.status === 200 && r.data.pick === null, JSON.stringify(r.data));

// 10. 추천 목록 설정 (가수 저장)
r = await call("PUT", "/api/me/artists", "u1", { artists: ["IU", "IU", "Radiohead"] });
check("artists saved and deduplicated", r.status === 200 && r.data.artists.length === 2, JSON.stringify(r.data));

ws.close();
console.log(failed === 0 ? "\nALL PASSED" : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
