// 헤드리스 Edge를 CDP로 조작: 로고 5번 탭 → 관리자 로그인 → 메인 화면 캡처
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9333;
// 모든 산출물은 beep 폴더 안에 저장
const PROFILE = "C:\\Users\\12wkd\\Desktop\\project_personnel\\beep\\tools\\.edge-profile";
const SHOT_LOGIN = "C:\\Users\\12wkd\\Desktop\\project_personnel\\beep\\tools\\screenshots\\beep-admin-form.png";
const SHOT_HOME = "C:\\Users\\12wkd\\Desktop\\project_personnel\\beep\\tools\\screenshots\\beep-home.png";

const edge = spawn(EDGE, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,
  "--window-size=390,844",
  "http://localhost:8081/",
], { stdio: "ignore", detached: false });

let targets;
for (let i = 0; i < 60; i++) {
  try {
    targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    if (targets.find((t) => t.type === "page")) break;
  } catch {}
  await wait(1000);
}
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));

let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const myId = ++id;
    pending.set(myId, resolve);
    ws.send(JSON.stringify({ id: myId, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value;
};

// 페이지가 다 그려질 때까지 기다림
for (let i = 0; i < 60; i++) {
  if (await evaluate(`document.body && document.body.innerText.includes('beep!')`)) break;
  await wait(1000);
}

// 1) 로고 5번 탭 (RNW Pressable은 click 이벤트로 반응)
for (let i = 0; i < 5; i++) {
  await evaluate(`(() => { const el = [...document.querySelectorAll('div, span')].find(e => e.childElementCount === 0 && e.textContent === 'beep!'); if (el) el.click(); return !!el; })()`);
  await wait(150);
}
await wait(800);

// 2) 관리자 아이디/비밀번호 입력 (React가 감지하도록 native setter + input 이벤트)
const fill = (placeholder, value) =>
  evaluate(`(() => {
    const input = document.querySelector('input[placeholder="${placeholder}"]');
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
const idOk = await fill("관리자 아이디", "local-admin");
const pwOk = await fill("비밀번호", "local-pass-XyZ-2026");
console.log("form visible:", idOk, pwOk);
await wait(500);
await send("Page.captureScreenshot", { format: "png" }).then(async (r) => {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(SHOT_LOGIN, Buffer.from(r.result.data, "base64"));
});

// 3) 관리자로 로그인 버튼 클릭
const clicked = await evaluate(`(() => { const el = [...document.querySelectorAll('div')].filter(e => e.childElementCount === 0 && e.textContent === '관리자로 로그인').pop(); if (el) { el.click(); return true; } return false; })()`);
console.log("login clicked:", clicked);

// 4) 메인 화면이 뜰 때까지 대기 (관리자 페이지 버튼 또는 '내 번호' 텍스트)
let home = false;
for (let i = 0; i < 30; i++) {
  await wait(1000);
  home = await evaluate(`document.body.innerText.includes('내 번호')`);
  if (home) break;
}
console.log("home visible:", home);
await wait(1500);
const shot = await send("Page.captureScreenshot", { format: "png" });
const { writeFileSync } = await import("node:fs");
writeFileSync(SHOT_HOME, Buffer.from(shot.result.data, "base64"));

ws.close();
edge.kill();
console.log("done");
process.exit(0);
