import { socketUrl } from "./api";
import type { Message } from "./api";

// 실시간 메시지 연결. 끊기면 자동으로 다시 연결하고, 닫으면 함수를 호출해 정리합니다.
export function connectInbox(token: string, onMessage: (m: Message) => void): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let retry = 0;
  let pingTimer: ReturnType<typeof setInterval> | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const open = () => {
    if (closed) return;
    ws = new WebSocket(socketUrl(token));

    ws.onopen = () => {
      retry = 0;
      pingTimer = setInterval(() => ws?.send("ping"), 25_000);
    };
    ws.onmessage = (event) => {
      if (typeof event.data !== "string" || event.data === "pong") return;
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === "message") onMessage(payload.message as Message);
      } catch {
        // 형식이 다른 메시지는 무시
      }
    };
    ws.onclose = () => {
      clearInterval(pingTimer);
      if (closed) return;
      const delay = Math.min(30_000, 1000 * 2 ** retry++);
      retryTimer = setTimeout(open, delay);
    };
  };

  open();

  return () => {
    closed = true;
    clearInterval(pingTimer);
    clearTimeout(retryTimer);
    ws?.close();
  };
}
