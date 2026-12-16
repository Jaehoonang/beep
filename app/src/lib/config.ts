// 백엔드 주소와 Google 클라이언트 ID. 값은 app/.env 파일에 넣습니다 (README 참고).
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8787";
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? "";
