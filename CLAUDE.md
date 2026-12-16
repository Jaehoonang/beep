# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트 개요

"beep" — 무선호출기(삐삐) 컨셉의 짧은 메신저. 웹 백엔드 + React Native(Expo) 앱.

**핵심 철학:** 장문·과잉 소통을 역으로 보고, 짧은 메시지로 소통의 소중함과 빠른 연결을 살린다.
- 메시지는 **1~12자** (숫자 코드 또는 짧은 단어). 길이 제한은 앱과 서버 양쪽에서 강제한다.
- **음악 추천**은 부가 기능: 친구에게 곡 보내기 + 유저별 **하루 한 곡** 추천.

## 확정된 결정

- 로그인: **Google 로그인만** (ID 토큰을 백엔드가 검증 → 백엔드 전용 세션 JWT 발급)
- 삐삐 번호: 가입 시 7자리 숫자 자동 발급, 이후 **커스텀 가능** (영문 소문자/숫자 3~12자, 유일)
- 친구: 번호로 추가 (즉시 양방향 친구)
- 알림: **Expo Push** (RN 앱이라 Web Push는 쓰지 않음). 앱이 연결되어 있지 않을 때만 푸시
- 추천: **직접 개발**한 엔진 (`backend/src/picks.ts`). Last.fm은 유사 가수/인기곡 데이터만 제공
- Spotify Recommendations API는 신규 앱에서 사용 불가 (2024-11 정책) → 사용하지 않음

## 저장소 구조

- `backend/` — Cloudflare Workers + Durable Objects + D1 (자세한 설정은 README.md)
- `app/` — Expo SDK 58, Expo Router (`app/src/app/` 이 화면), TypeScript
- `README.md` — 사용자가 따라 하는 설정 절차 (초보자용)

## 명령어

```bash
# backend (backend/)
npm install
npm run dev            # 로컬 서버 http://localhost:8787
npm run typecheck      # tsc --noEmit
npm run db:local       # 로컬 D1에 schema.sql 적용
npm run db:remote      # 원격 D1에 schema.sql 적용
npm run deploy         # 배포

# app (app/)
npm install
npx expo start --dev-client   # 개발 빌드 앱에 연결
npx tsc --noEmit              # 타입 검사
npx expo lint                 # 린트
npx expo install <pkg>        # 패키지 추가 (npm install 대신 권장: SDK 호환 버전 선택)
```

테스트 프레임워크는 아직 없다. 추가하면 이 섹션에 단일 테스트 실행법을 적는다.

## 아키텍처 (여러 파일에 걸친 흐름)

**로그인**: 앱 `lib/session.tsx` → `GoogleSignin` 으로 ID 토큰 획득 → `POST /api/auth/google`
→ `backend/src/auth.ts` 가 Google JWKS로 서명 검증 → 유저 생성(번호 자동 발급) → 세션 JWT 반환.
앱은 토큰을 `expo-secure-store` 에 저장하고 이후 `Authorization: Bearer` 로 요청한다.

**실시간 메시지**: 유저마다 `InboxDO` (Durable Object, `backend/src/inbox.ts`) 1개.
- 앱은 `lib/socket.ts` 로 `GET /api/ws?token=` 에 WebSocket 연결 (끊기면 지수 백오프 재연결).
- 메시지 전송 `routes.ts:storeAndDeliver` → D1 저장 → 수신자 DO `/deliver` 로 전달.
- 수신자 연결이 0개면 `push.ts` 가 Expo 푸시 전송.

**하루 한 곡**: `picks.ts` — **현재 비활성**. `LASTFM_API_KEY` 가 없으면 `pickForUser` 가 null을 반환하고 추천을 건너뛴다. Last.fm 연동은 추후 추가 예정 (사용자 결정).
- 시드: 유저가 고른 가수(`user_artists`). 없으면 Last.fm 전체 차트.
- 유사 가수는 `lastfm.ts` 가 가져오고 D1 `artist_similar` 에 30일 캐시.
- 최근 7일 친구가 보낸 곡의 가수는 가산점(×1.5). 최근 30일 추천 곡은 제외.
- 매일 00:00 KST cron (`wrangler.toml` `[triggers]`) → `generateDailyPicks`, 실행당 최대 100명.
- `GET /api/today` 는 오늘 곡이 없으면 즉시 계산해 저장한다.

**라우팅**: `backend/src/index.ts` 의 `routes` 표가 `"METHOD /path"` → 핸들러 매핑. 에러는 `HttpError` 로 던지면 상태 코드로 응답.

## 주의점

- 백엔드 `wrangler.toml` 의 `database_id`, `GOOGLE_CLIENT_IDS` 는 실제 값으로 교체가 필요하다 (플레이스홀더 상태).
- `app/app.json` 의 `iosUrlScheme` 도 플레이스홀더다.
- Google 로그인은 네이티브 모듈이라 Expo Go에서 동작하지 않는다 → 개발 빌드 필요.
- Expo 푸시 원격 알림도 Expo Go(Android)에서는 SDK 53부터 동작하지 않는다.
- Durable Object WebSocket Hibernation: 진행 중인 `fetch()`가 있으면 hibernation이 막힌다.
- D1 무료 플랜은 2026-09-01부터 일일 row 한도 초과 시 쿼리가 실패한다.
- Cron 실행 시간 제한 수치는 공식 limits 페이지에서 확인되지 않았다.
- `google-signin` 라이브러리의 ID 토큰 필드 위치(`getTokens()`의 `idToken`)는 문서에서 완전히 확인하지 못했다. 실기기 테스트에서 검증할 것.
