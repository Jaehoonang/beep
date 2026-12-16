import { DurableObject } from "cloudflare:workers";
import type { Env } from "./types";

// 유저 한 명당 하나의 Durable Object ("우편함").
// - /ws      : 앱이 실시간 연결을 맺는 곳 (WebSocket Hibernation으로 연결 유지 비용을 줄임)
// - /deliver : 새 메시지가 도착했을 때 연결된 모든 기기로 밀어 줌
export class InboxDO extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") {
        return new Response("WebSocket 연결이 필요합니다", { status: 426 });
      }
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    // 이 유저의 앱이 지금 연결되어 있는지 (친구 접속 표시용)
    if (url.pathname === "/status") {
      return Response.json({ online: this.ctx.getWebSockets().length > 0 });
    }

    if (url.pathname === "/deliver" && request.method === "POST") {
      const payload = await request.text();
      const sockets = this.ctx.getWebSockets();
      for (const ws of sockets) {
        ws.send(payload);
      }
      return Response.json({ delivered: sockets.length });
    }

    return new Response("not found", { status: 404 });
  }

  // 앱의 살아 있는지 확인용 ping에 응답
  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (message === "ping") ws.send("pong");
  }

  webSocketClose(ws: WebSocket, code: number, reason: string): void {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, reason);
    } catch {
      // 이미 닫힌 소켓이면 무시
    }
  }
}
