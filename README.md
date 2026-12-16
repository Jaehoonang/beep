# beep — 삐삐 컨셉 짧은 메신저

- `backend/` : Cloudflare Workers 서버 (로그인, 번호, 친구, 메시지, 하루 한 곡 추천)
- `app/`     : React Native(Expo) 앱 (iOS/Android)

## 0. 준비물

1. Node.js (설치 완료)
2. Cloudflare 계정 — https://dash.cloudflare.com
3. Google Cloud 프로젝트의 OAuth 클라이언트 (아래 2단계)
4. Last.fm API 키 — https://www.last.fm/api/account/create
5. Expo 계정 — https://expo.dev (앱을 실제 기기에 설치할 때 필요)

## 1. 백엔드 (Cloudflare)

```bash
cd backend
npm install
npx wrangler login                    # 브라우저가 열리면 Cloudflare 로그인
npx wrangler d1 create beep-db        # 출력된 database_id 를 wrangler.toml 에 붙여넣기
npm run db:remote                     # 데이터베이스 테이블 생성
npx wrangler secret put SESSION_SECRET   # 아무 긴 랜덤 문자열 입력
npx wrangler secret put LASTFM_API_KEY   # Last.fm 키 입력
# wrangler.toml 의 GOOGLE_CLIENT_IDS 에 Google 클라이언트 ID들을 쉼표로 넣기
npm run deploy                        # 배포. 끝에 나오는 https://beep-backend.xxx.workers.dev 주소를 메모
```

개발 중 로컬 실행: `npm run dev` (기본 주소 http://localhost:8787)

## 2. Google 로그인 설정

Google Cloud Console (https://console.cloud.google.com) → API 및 서비스 → 사용자 인증 정보 → OAuth 클라이언트 ID 만들기:

- **웹 애플리케이션** 유형 1개 → 이 값이 `GOOGLE_CLIENT_IDS` 와 앱의 `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
- **iOS** 유형 (번들 ID `com.beep.app`) → 앱의 `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`
- **Android** 유형 (패키지 `com.beep.app`, SHA-1 지문 필요) → `GOOGLE_CLIENT_IDS` 에 함께 넣기

iOS 클라이언트를 만들면 나오는 "반전된 클라이언트 ID"를 `app/app.json` 의
`iosUrlScheme` 자리(`REPLACE_WITH_IOS_CLIENT_ID_SUFFIX`)에 넣어야 합니다.

## 3. 앱 (React Native)

```bash
cd app
npm install
```

`app/.env` 파일을 만듭니다 (`.env.example` 을 복사):

```
EXPO_PUBLIC_API_URL=https://beep-backend.xxx.workers.dev
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=...
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=...
```

Google 로그인은 네이티브 코드를 쓰므로 **Expo Go 앱으로는 동작하지 않습니다.** 개발 빌드가 필요합니다:

```bash
npx eas-cli@latest login
npx eas-cli@latest init               # app.json 에 projectId 가 추가됨 (푸시 알림에 필요)
npx eas-cli@latest build --profile development --platform android
```

빌드가 끝나면 나오는 링크로 설치한 뒤, `npx expo start --dev-client` 로 개발 서버에 연결합니다.

## 4. 확인 명령

```bash
# backend
npm run typecheck

# app
npx tsc --noEmit
npx expo lint
```

## 구조 한눈에

- 로그인: 앱이 Google ID 토큰을 받아 `POST /api/auth/google` 로 보내면, 서버가 Google 서명을 검증하고 세션 토큰을 돌려줍니다.
- 실시간: 유저마다 Durable Object(`InboxDO`)가 WebSocket 연결을 들고 있다가, 메시지가 오면 열린 기기로 밀어 줍니다. 열린 기기가 없으면 Expo 푸시 알림을 보냅니다.
- 하루 한 곡: 매일 자정(KST) cron 이 `backend/src/picks.ts` 를 실행해 유저별 곡을 고릅니다. 좋아하는 가수 → 유사 가수(Last.fm) → 인기곡 → 친구가 최근 보낸 가수 가산점 → 최근 30일 중복 제외.
