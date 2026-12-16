import type { InboxDO } from "./inbox";

export interface Env {
  DB: D1Database;
  INBOX: DurableObjectNamespace<InboxDO>;
  GOOGLE_CLIENT_IDS: string; // 쉼표로 구분된 Google OAuth 클라이언트 ID 목록
  SESSION_SECRET: string; // 앱 세션 JWT 서명 키 (secret)
  LASTFM_API_KEY: string; // Last.fm API 키 (secret)
  ADMIN_EMAILS?: string; // 쉼표로 구분된 관리자 Google 이메일 목록 (secret, 이 계정으로 로그인하면 관리자)
  ADMIN_ID?: string; // 관리자 전용 로그인 아이디 (secret)
  ADMIN_PASSWORD?: string; // 관리자 전용 로그인 비밀번호 (secret)
  WEB_ORIGINS?: string; // 웹에서 호출을 허용할 출처 목록 (쉼표 구분)
}

// 클라이언트에 내려주는 사용자 정보
export interface PublicUser {
  number: string;
  name: string | null;
  isAdmin: boolean;
  canChangeNumber: boolean; // 무료 번호 변경을 아직 쓰지 않았는지
}

// 메시지 한 건 (DB 행을 클라이언트 형태로 변환한 것)
export interface ChatMessage {
  id: number;
  kind: "text" | "song";
  body: string;
  from: string; // 보낸 사람 삐삐 번호
  to: string; // 받는 사람 삐삐 번호
  created_at: string;
}
