import { GoogleSignin, isSuccessResponse } from "@react-native-google-signin/google-signin";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { api, type User } from "./api";
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from "./config";
import { getPushToken } from "./push";
import { clearToken, loadToken, saveToken } from "./storage";

GoogleSignin.configure({
  webClientId: GOOGLE_WEB_CLIENT_ID,
  iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
});

interface SessionValue {
  ready: boolean; // 저장된 로그인 정보를 읽었는지
  token: string | null;
  user: User | null;
  signIn: () => Promise<boolean>; // 성공하면 true, 취소하면 false
  adminSignIn: (id: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: User) => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);

  // 앱을 켤 때 저장된 토큰으로 자동 로그인
  useEffect(() => {
    (async () => {
      const saved = await loadToken();
      if (saved) {
        try {
          const { user } = await api.me(saved);
          setToken(saved);
          setUser(user);
        } catch {
          await clearToken(); // 만료되었거나 잘못된 토큰
        }
      }
      setReady(true);
    })();
  }, []);

  async function signIn(): Promise<boolean> {
    if (Platform.OS === "android") await GoogleSignin.hasPlayServices();

    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) {
      const type = (response as { type?: string }).type ?? "unknown";
      throw new Error(type === "cancelled" ? "로그인이 취소되었습니다" : `Google 로그인이 완료되지 않았습니다 (${type})`);
    }

    // 백엔드가 검증할 Google ID 토큰
    const { idToken } = await GoogleSignin.getTokens();
    if (!idToken) throw new Error("Google ID 토큰을 가져오지 못했습니다");

    const result = await api.login(idToken);
    await saveToken(result.token);
    setToken(result.token);
    setUser(result.user);

    // 푸시 알림 등록 (실패해도 로그인은 유지)
    getPushToken()
      .then((pushToken) => (pushToken ? api.setPushToken(result.token, pushToken) : null))
      .catch(() => {});
    return true;
  }

  // 관리자 아이디/비밀번호 로그인 (Google과 별개)
  async function adminSignIn(id: string, password: string): Promise<void> {
    const result = await api.adminLogin(id, password);
    await saveToken(result.token);
    setToken(result.token);
    setUser(result.user);
  }

  async function signOut(): Promise<void> {
    await clearToken();
    setToken(null);
    setUser(null);
    await GoogleSignin.signOut().catch(() => {});
  }

  return (
    <SessionContext.Provider value={{ ready, token, user, signIn, adminSignIn, signOut, setUser }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("SessionProvider 안에서 사용해야 합니다");
  return value;
}
