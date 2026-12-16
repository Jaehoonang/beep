// Expo 푸시 알림 전송. 앱이 꺼져 있을 때 "삐-" 알림을 보내는 데 씁니다.
// 앱은 Expo Push 토큰을 등록하고(PUT /api/me/push-token), 이 함수가 Expo 서버로 보냅니다.

export async function sendPush(token: string, title: string, body: string): Promise<void> {
  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ to: token, title, body, sound: "default" }),
  });
  if (!res.ok) {
    console.warn("push failed", res.status, await res.text());
  }
}
