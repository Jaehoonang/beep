import { SignJWT, jwtVerify, createRemoteJWKSet } from "jose";
import type { Env } from "./types";

// Google이 서명 키를 공개하는 주소. 앱이 보낸 ID 토큰이 진짜 Google 것인지 확인할 때 씁니다.
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const SESSION_TTL = "30d";

export interface GoogleIdentity {
  sub: string; // Google 계정의 변하지 않는 고유 ID
  name: string | undefined;
  email: string | undefined; // 인증된 이메일만 (관리자 판별용)
}

function allowedAudiences(env: Env): string[] {
  return env.GOOGLE_CLIENT_IDS.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

// Google ID 토큰을 검증하고 계정 정보를 꺼냅니다. 실패하면 예외가 발생합니다.
export async function verifyGoogleIdToken(env: Env, idToken: string): Promise<GoogleIdentity> {
  const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, {
    issuer: GOOGLE_ISSUERS,
    audience: allowedAudiences(env),
  });
  if (typeof payload.sub !== "string") throw new Error("sub 없음");
  const verified = payload.email_verified === true && typeof payload.email === "string";
  return {
    sub: payload.sub,
    name: typeof payload.name === "string" ? payload.name : undefined,
    email: verified ? (payload.email as string).toLowerCase() : undefined,
  };
}

function secretKey(env: Env): Uint8Array {
  return new TextEncoder().encode(env.SESSION_SECRET);
}

// 이 백엔드 전용 세션 토큰 발급 (앱은 이후 이 토큰으로 요청합니다)
export function issueSession(env: Env, userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(SESSION_TTL)
    .sign(secretKey(env));
}

// 세션 토큰에서 사용자 ID를 꺼냅니다. 유효하지 않으면 null.
export async function readSession(env: Env, token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(env), { algorithms: ["HS256"] });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
