import * as SecureStore from "expo-secure-store";

const KEY = "beep_session_token";

// 세션 토큰을 기기 안전 저장소에 보관합니다. 실패해도 앱은 계속 동작합니다 (재로그인만 필요).
export async function saveToken(token: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, token);
  } catch {
    // 저장 실패 시 무시
  }
}

export async function loadToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function clearToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    // 무시
  }
}
