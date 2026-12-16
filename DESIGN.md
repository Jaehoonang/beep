---
version: alpha
name: beep
description: 무선호출기(삐삐) 컨셉의 짧은 메신저. 숫자 화면과 둥근 버튼이 달린 기기 모양이 화면의 중심이다. 세 가지 기기 스킨(기본·페이저·파스텔)이 같은 구조를 공유한다.

colors:
  # 기본 스킨 (기본값)
  basic-page: "#F5F5F7"
  basic-body: "#FFFFFF"
  basic-body-border: "#D2D2D7"
  basic-lcd: "#F5F5F7"
  basic-lcd-text: "#1D1D1F"
  basic-button: "#E8E8ED"
  basic-button-active: "#0071E3"
  basic-button-text: "#1D1D1F"
  basic-text: "#1D1D1F"
  basic-muted: "#86868B"
  basic-card: "#FFFFFF"
  basic-accent: "#A3CA28"
  # 페이저 스킨 (다크)
  pager-page: "#111827"
  pager-body: "#1F2937"
  pager-body-border: "#374151"
  pager-lcd: "#C9D6C3"
  pager-lcd-text: "#111827"
  pager-button: "#374151"
  pager-button-active: "#4B5563"
  pager-button-text: "#F9FAFB"
  pager-text: "#F9FAFB"
  pager-muted: "#9CA3AF"
  pager-card: "#1F2937"
  pager-accent: "#A3E635"
  # 파스텔 스킨
  pastel-page: "#FDF2F8"
  pastel-body: "#C4B5FD"
  pastel-body-border: "#A78BFA"
  pastel-lcd: "#E0F2FE"
  pastel-lcd-text: "#1E1B4B"
  pastel-button: "#34D399"
  pastel-button-active: "#10B981"
  pastel-button-text: "#FFFFFF"
  pastel-text: "#4C1D95"
  pastel-muted: "#7C3AED"
  pastel-card: "#FFFFFF"
  pastel-accent: "#F472B6"

typography:
  logo:
    fontFamily: "system-ui, sans-serif"
    fontWeight: 800
    note: "'beep!' 로고 워드마크"
  body-md:
    fontFamily: "system-ui, sans-serif"
    fontSize: 16px
    lineHeight: 1.5
  lcd-number:
    fontFamily: "system-ui, sans-serif"
    fontWeight: 300
    note: "번호 표시. 얇은 굵기 + tabular 숫자. adjustsFontSizeToFit으로 한 줄 유지"
  caption:
    fontFamily: "system-ui, sans-serif"
    fontSize: 13px
    note: "보조 설명, 라벨"

rounded:
  button: 12px
  card: 12px
  pill: 9999px

spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px

components:
  device-body:
    backgroundColor: "{colors.basic-body}"
    rounded: "{rounded.card}"
  lcd:
    backgroundColor: "{colors.basic-lcd}"
    textColor: "{colors.basic-lcd-text}"
  device-button:
    backgroundColor: "{colors.basic-button}"
    textColor: "{colors.basic-button-text}"
    rounded: "{rounded.button}"
    minHeight: 44px
  device-button-active:
    backgroundColor: "{colors.basic-button-active}"
  primary-button:
    backgroundColor: "{colors.basic-button}"
    textColor: "{colors.basic-button-text}"
    rounded: "{rounded.button}"
    minHeight: 44px
---

# beep DESIGN.md

이 문서는 앱(`app/`)의 화면을 만들거나 고칠 때 참고하는 디자인 기준이다. 코드의 실제 값은 `app/src/lib/theme.ts`의 `SKINS`가 정본이며, 이 문서의 토큰은 그 값을 옮긴 것이다. 값을 바꾸면 두 곳을 함께 고친다.

## 1. 개요 (Overview)

beep은 "짧게, 빠르게"를 시각으로 옮긴다. 화면의 주인공은 기기다. 상단에 삐삐 본체 모양의 영역이 있고, 그 안에 **숫자 화면(LCD)** 과 **둥근 버튼 3개**(친구 · 오늘 · 설정)가 들어간다. 나머지 화면은 카드와 목록이 받친다. 장식은 최소한으로 둔다.

핵심 원칙
- **기기 은유를 지킨다.** 본체는 둥글고 두툼하며, 숫자 화면은 LCD처럼 보인다. 그림자와 그라데이션으로 입체감을 더하지 않는다.
- **숫자가 먼저 읽힌다.** 번호(7자리 숫자, 커스텀 번호)가 가장 큰 텍스트다.
- **메시지는 짧다.** 메시지는 1~15자다. 긴 문장을 전제로 한 레이아웃(여러 줄 말풍선, 긴 본문 영역)을 만들지 않는다.
- **스킨은 색만 바꾼다.** 기본·페이저·파스텔은 같은 구조에 색 토큰만 다르다. 구조가 스킨마다 달라지면 안 된다.

## 2. 색 (Colors)

색은 `theme.ts`의 `SKINS` 객체의 역할 이름으로 쓴다. 화면 코드에 hex 값을 직접 쓰지 않는다. 스킨 목록과 색 값의 정본은 `app/src/lib/theme.ts`다.

스킨 = 기기 모양(`style`) + 색(컬러웨이). 현재 9종이다.
- 기본 삐삐(`pager`, 무료, 기본 화면): 둥근 직사각형 본체, 굵은 윤곽(4px, 아래 10px), 초록 LED, 한 줄 LCD, 버튼 3개(하트·음표·톱니). 색은 블랙과 화이트 중 고른다.
- 오늘 탭 아이콘은 모든 스킨에서 음표다. 번호가 길면 숫자 글자 크기를 줄여 기기 안에 맞춘다.
- 다마고치(`tamagotchi`, 구매 예정): 퍼플, 블루, 화이트, 블랙
- `premium: true`인 스킨은 구매 기능이 생기기 전까지 설정에서 고를 수 없다.
- 브랜드 색(앱 전체 강조색)은 `#A3CA28`로 확정했다 (2026-12-16). 이름은 "라임 LCD". 아래 "브랜드" 절 참고.
- 강조색 위 글자는 검정(`#111111`)이다. 흰 글자는 이 색에서 대비가 4.5:1에 못 미친다.

| 역할 | 키 | 설명 |
|---|---|---|
| 기기 모양 | `style` | pager(기본 삐삐) 또는 tamagotchi(달걀 본체) |
| 화면 배경 | `page` | 화면 전체 바탕 |
| 기기 본체 | `body`, `bodyBorder` | 본체 색과 테두리 |
| 베젤 | `bezel` | 다마고치는 핑크·노랑 등 화면 틀 |
| 숫자 화면 | `lcd`, `lcdText` | 화면 배경과 글자 |
| 버튼 | `button`, `buttonActive`, `buttonText` | 기기 버튼, 선택된 버튼, 아이콘 색 |
| 본문 텍스트 | `text` | 본문 |
| 보조 텍스트 | `muted` | 설명, 라벨 |
| 카드 | `card` | 카드 배경 |
| 강조 | `accent`, `onAccent` | LED, 링크, 강조 버튼 배경과 그 위 글자 |

강조색 위 글자는 반드시 `onAccent`를 쓴다. 흰 글자를 고정으로 쓰지 않는다. 밝은 강조색(예: 연두, 분홍)에는 어두운 글자를 쓴다.
메인 색상(앱 전체 기본 강조색)은 `#A3CA28`(라임 LCD)로 확정했다. 기본 삐삐의 기기 화면(LCD)도 같은 색이다. 아래 "브랜드" 절 참고.

규칙
- **강조색은 아껴 쓴다.** `accent`는 LED, 링크, 버튼 배경에 쓴다. 강조색 위의 글자는 반드시 `onAccent`를 쓴다(흰 글자를 고정으로 쓰지 않는다).
- **대비.** 본문과 배경의 대비는 WCAG AA(4.5:1) 이상을 목표로 한다. 스킨마다 `muted`와 `accent` 조합을 확인한다(확인용 페이지 4번 표). 기준은 [Vercel 가이드 "Minimum contrast"](https://vercel.com/design/guidelines)처럼 APCA를 함께 본다.
- **상태 색(성공·경고·오류)** 은 색만으로 구분하지 않는다. 텍스트 라벨을 함께 쓴다.
- **다크 스킨**(다마고치 블랙)에서는 입력창과 네이티브 컨트롤의 배경·글자색을 명시한다.

## 3. 타이포그래피 (Typography)

- 본문과 UI는 **Pretendard**(SIL OFL)를 쓴다. 애플 시스템 글꼴과 비슷한 느낌이며 한글과 영문이 함께 정돈된다. 파일은 `app/assets/fonts/`에 있고, 코드에서는 `app/src/lib/fonts.ts`의 `FONT`로 쓴다.
- 굵기는 `fontWeight`가 아니라 `FONT.light / regular / medium / semibold / bold` 이름으로 고른다. Android에서 굵기 이름이 안 먹는 문제를 피하기 위해서다.
- 새 화면에서 `fontWeight`를 쓰지 않는다. 글꼴이 로드되기 전에는 화면을 그리지 않는다(`_layout.tsx`).
- **숫자 화면**은 Light(300)와 tabular 숫자를 쓴다. 번호가 한 줄에 들어가도록 `adjustsFontSizeToFit`과 `numberOfLines={1}`을 함께 쓴다.
- 로고 `beep!` 은 굵기 700, 자간 -1.5px로 쓴다. 다른 곳에서 로고 스타일을 흉내 내지 않는다.
- 제목은 굵기 600, 자간을 살짝 좁혀(-0.2px) 쓴다. 본문은 기본 자간을 쓴다.
- 비교나 숫자 정렬이 필요한 곳은 tabular-nums(또는 고정폭 글꼴)를 쓴다.
- 따옴표는 둥근 따옴표를 쓴다. 로딩 문구나 메뉴 문구에 쓰는 말줄임표는 `…`(한 글자)을 쓴다.

## 4. 레이아웃 (Layout)

- 화면 구조: **상단 기기 영역 → 탭별 콘텐츠 → 하단 입력**. 기기 영역은 화면 위쪽에 고정된 느낌으로 둔다.
- 여백 단위는 4px 배수(4·8·12·16·24)를 쓴다. 섹션 간격은 `spacing.lg`(24px) 이상을 둔다.
- 좌우 콘텐츠 가장자리는 양쪽이 같아야 한다.
- **세이프 에어리어.** 노치와 홈 인디케이터 영역은 `SafeAreaView` 또는 safe-area inset으로 피한다.
- 태블릿이나 넓은 화면에서도 기기 영역의 최대 너비를 두어 본체가 늘어나지 않게 한다.

## 5. 깊이와 모양 (Elevation & Shapes)

- 기기 본체만 그림자를 쓴다(iOS 그림자 + Android elevation, 한 겹). 카드는 그림자 없이 테두리로 구분한다.
- 테두리는 본체(`bodyBorder`)와 카드에만 쓴다. 테두리 색은 바탕색과 같은 색조로 맞춘다.
- 모서리 반경: 버튼·카드 12px, 기기 본체는 카드보다 크게. 중첩된 요소는 바깥 반경보다 작고 같은 중심을 가지게 한다.

## 6. 컴포넌트 (Components)

### 기기 본체 (`Device`)
- 무드: 다마고치 참고. 장난감처럼 통통하고 색이 분명하다. 색은 스킨으로 고른다.
- 다마고치(`style: tamagotchi`): 달걀 모양 본체(위는 좁고 아래는 넓게). 핑크·노랑 등 틀(`bezel`)로 감싼 둥근 화면(모서리 14px). 작은 원형 버튼 3개(지름 32px)와 아래 10px 라벨.
- 디스플레이 공통: "내 번호" 라벨, 가운데 번호(굵기 Bold, 다마고치 26px 수준), 아래 한 줄 상태 문구.
- 버튼 아이콘: 하트(친구), 음표(오늘), 설정. Ionicons를 쓴다. 선택된 버튼은 `buttonActive`로 채우고, 아래 테두리는 얇게 눌린 모양을 준다.
- 설정 화면: "기기 스타일 · 색상" 칩 7개. 칩마다 본체 색 점을 보여 준다.
- 버튼 3개: 친구 · 오늘 · 설정. 선택된 버튼은 `buttonActive`로 바뀐다.
- 버튼의 시각 크기가 작더라도 **터치 영역은 최소 44px** 이다([Vercel 가이드: Mobile 44px](https://vercel.com/design/guidelines)).

### 버튼
- 주요 버튼(`primary`)은 화면에 하나만 둔다(예: "Google로 시작하기").
- 제출 버튼은 요청이 진행 중일 때 라벨을 그대로 두고 비활성화한다(투명도 50%, `accessibilityState.busy`). 같은 요청은 한 번에 하나만 보낸다.
- 라벨은 구체적으로 쓴다. "계속"보다는 "번호 저장"처럼 무엇을 하는지 말한다.

### 입력
- 입력창 글자 크기는 모바일에서 **16px 이상**이다. 작으면 iOS 사파리가 확대한다.
- 플레이스홀더는 빈 상태임을 알리고 말줄임표로 끝낸다. 예: `번호를 입력하세요…`, `메시지 (15자 이내)`.
- 길이 제한(1~15자)은 입력 중에 바로 보여 준다. 입력을 막기보다 남은 글자 수를 표시한다.
- 붙여넣기를 막지 않는다. 입력 종류에 맞게 `keyboardType`, `textContentType`, `autoComplete`를 설정한다(예: 번호는 숫자 키패드).
- 사용자 이름이나 코드처럼 맞춤법 검사가 필요 없는 입력은 `spellCheck={false}`로 둔다.

### 목록 (친구 · 메시지)
- 각 행은 번호와 이름을 보여 주고, 행 전체가 누를 수 있는 영역이다.
- 빈 상태(친구 없음, 메시지 없음)는 다음 행동을 안내한다. 예: "번호를 입력해 친구를 추가해 보세요."
- 긴 이름이나 커스텀 번호도 한 줄에서 잘린다(`numberOfLines={1}`).

### 알림·토스트
- 성공·오류 알림은 짧은 한 문장으로 쓴다. 오류는 해결 방법을 함께 쓴다. 예: "번호가 이미 사용 중이에요. 다른 번호를 골라 보세요."
- 알림 영역은 스크린 리더가 읽도록 `accessibilityLiveRegion`(Android)과 `accessibilityRole="alert"`를 쓴다.

## 7. 움직임 (Motion)

- 애니메이션은 원인과 결과를 보여 줄 때만 쓴다. 예: 메시지가 도착했을 때 기기 LED가 깜빡인다.
- 속성은 `transform`과 `opacity`를 기본으로 한다. 크기나 위치를 직접 바꾸지 않는다.
- 시스템 설정의 "동작 줄이기"를 켜면 깜빡임과 이동 애니메이션을 끈다(`AccessibilityInfo.isReduceMotionEnabled`).
- 로딩 스피너는 300ms 정도 지연 후 보여 주고, 최소 300~500ms는 유지해 깜빡임을 줄인다.

## 8. 기기와 플랫폼 (Platform)

- 앱은 Expo/React Native다. 웹 빌드에서는 Google 로그인이 동작하지 않는다(`index.tsx`는 안내 메시지를 띄운다). 이 제약을 화면 문구에 반영한다.
- 햅틱과 진동은 "메시지 도착"과 "번호 선택" 같은 순간에만 쓴다.
- 다크/라이트는 스킨으로 정한다. 시스템 설정을 따라가지 않는다는 점을 설정 화면에 명시한다.

## 9. 문구 (Copy)

- 짧고 직접적으로 쓴다. 경어는 `~요` 체로 통일한다.
- 로그인 화면 태그라인: "짧게, 빠르게. 열두 글자면 충분해요."
  - 태그라인은 슬로건이라 메시지 길이 제한(1~15자)의 대상이 아니다. "열두 글자"는 그대로 유지한다.
- 기능 이름은 한 가지로 통일한다. 탭 이름은 "친구 · 오늘 · 설정"이다.
- 숫자는 아라비아 숫자로 쓴다(예: 15자, 7자리).

## 10. Do's and Don'ts

Do
- 기기 은유(LCD, 버튼 3개)를 화면 구조에 유지한다.
- 색은 `SKINS` 역할 이름으로 쓴다.
- 터치 영역 44px, 입력 글자 16px을 지킨다.
- 빈 상태와 오류 상태를 함께 설계한다.

Don't
- 긴 본문, 여러 줄 말풍선, 장문 입력 영역을 만들지 않는다.
- 스킨마다 레이아웃을 다르게 만들지 않는다.
- 색만으로 상태를 구분하지 않는다.
- 외부 웹 폰트나 원격 이미지를 기본으로 쓰지 않는다(로딩과 오프라인에 취약하다).
- 그라데이션과 과한 그림자로 기기를 꾸미지 않는다.

## 11. 반응형 (Responsive)

- 기준 화면은 휴대폰 세로 모드다. 작은 화면(약 360px 너비)에서 기기 영역과 목록이 잘리지 않는지 확인한다.
- 큰 화면에서는 기기 영역을 가운데 정렬하고 최대 너비를 둔다.
- 글자 크기를 시스템 설정으로 키워도 번호 화면과 버튼 라벨이 잘리지 않게 `adjustsFontSizeToFit`과 줄바꿈 규칙을 둔다.

## 12. 반복 작업 방법 (Iteration Guide)

1. 바꾸려는 것이 색이면 `theme.ts`의 `SKINS`를 먼저 고친 뒤 이 문서의 표를 맞춘다.
2. 새 화면은 "기기 영역 → 콘텐츠 → 입력" 구조로 시작한다.
3. 완성 후 확인할 것: 44px 터치 영역, 16px 입력 글자, 대비, 빈·오류 상태, 세 가지 스킨 모두.
4. 웹 화면을 검토할 때는 `web-design-guidelines` 스킬로 점검한다.

## 13. 알려진 공백 (Known Gaps)

- 채팅, 로그인, 관리자 화면은 스킨을 따르지 않고 고정 색을 쓴다. 지금은 홈 화면(기기 + 탭)만 스킨이 적용된다.
- 아이콘 세트가 아직 정해지지 않았다. 지금은 텍스트 버튼을 쓴다.
- 기기 본체의 질감(예: 버튼 눌림 효과)은 정하지 않았다.
- 메시지 도착 알림 소리와 진동 패턴은 정하지 않았다.
- 태블릿 레이아웃은 검증하지 않았다.

## 참고

- 구조와 형식: [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md)의 DESIGN.md 형식을 따랐다. 예시는 `~/.claude/skills/awesome-design-md-ref/DESIGN-claude-example.md`에 복사해 두었다.
- 접근성과 인터랙션 기준: [Vercel Web Interface Guidelines](https://vercel.com/design/guidelines)
- 웹 화면 점검 스킬: `web-design-guidelines` (vercel-labs/agent-skills)
- 웹 랜딩 페이지 제작 스킬: `taste-skill` (Leonxlnx/taste-skill). 이 프로젝트의 앱 화면에는 맞지 않고, 소개 웹페이지를 만들 때만 쓴다.
- 브라우저 자동화와 화면 검증: `playwright-cli` (microsoft/playwright-cli)

## 브랜드

### 브랜드 스토리

**이름과 출발점.** beep은 무선호출기(삐삐)에서 이름을 가져왔다. 삐삐가 울리면 누군가 나를 찾는다는 뜻이었다. 긴 편지도, 목소리를 듣기 더 어렵던 시절에 번호 하나와 짧은 숫자로 마음을 전하던 기계다. beep은 그 짧은 연결을 지금의 메신저로 다시 가져온다.

**문제의식.** 요즘 메신저는 너무 많이 말한다. 긴 문장, 끝없는 답장, 읽음 확인에 대한 부담이 쌓인다. beep은 그 반대로 간다. 메시지는 **1~15자**다. 숫자 코드 하나, 짧은 단어 하나면 충분하다. 짧아서 소중하고, 짧아서 빠르게 닿는다. 이 제한은 앱과 서버 양쪽에서 강제한다.

**두 번째 즐거움: 하루 한 곡.** 음악은 부가 기능이지만 빠지지 않는다. 오늘의 추천곡은 두 가지 방식으로 정해진다. 첫째, 본인이 오늘의 곡을 직접 고르면 친구 모두에게 그 노래가 추천곡으로 간다. 둘째, 직접 고르지 않으면 직접 만든 추천 엔진이 친구의 취향과 최근 보낸 곡을 함께 보고 고른다. 긴 설명 없이 노래 한 곡이 하루의 분위기를 전한다.

**연결 방식.** 친구는 번호로 추가한다. 가입하면 7자리 번호가 자동으로 생기고, 영문 소문자와 숫자 3~12자로 바꿀 수 있다. 친구 추가는 즉시 양방향이다. 상대가 앱을 열고 있지 않을 때만 푸시 알림을 보낸다.

**색과 기기.** 브랜드 색은 옛 호출기 화면의 초록 불빛, `#A3CA28`(라임 LCD)이다. 기본 삐삐의 기기 화면도 같은 색이다. 기기 모양은 블랙·화이트 기본 삐삐가 무료이고, 다마고치 스킨은 구매 후 쓸 수 있다.

**사용자.** 20~30대. 짧은 말을 좋아하고, 음악과 레트로 감성을 즐기며, 과하게 꾸민 앱에 피로한 사람이다.

**톤.** 가볍고 귀엽고 과하지 않다. 말을 줄이고 감정은 짧게 전한다. 설명이 길어지면 그 자체가 beep답지 않은 것이다.

**한 줄 스토리.** 짧게 보내고, 짧게 닿는다. 옛 호출기의 초록 불빛처럼 번호 하나로 바로 연결되는 가벼운 메신저.

### 색

- **브랜드 색: `#A3CA28` (라임 LCD).** 2026-12-16 확정. 옛 LCD의 탁한 노란 기운이 섞인 초록이다. 형광처럼 튀지만 따뜻하다.
- 쓰임: 강조 버튼(친구 추가, 번호 바꾸기, 로그인), 내가 보낸 말풍선과 보내기 버튼, 기본 삐삐 기기 화면(LCD), 알림 표시.
- 글자: 이 색 위에서는 항상 검정(`#111111`)을 쓴다. 흰 글자는 대비가 4.5:1에 못 미친다.
- 피할 것: 배경 전체나 긴 본문 글자 색으로 쓰지 않는다. 색은 짧고 분명한 신호에만 쓴다.

### 처음 열 때와 버튼

- **인트로:** 앱을 열면 "beep" 글자가 라임 LCD 판 위에서 호출기처럼 떨며 나타난다. 진동 모터가 있으면 같은 박자로 햅틱을 준 뒤 사라지고 본 화면이 열린다. 앱을 새로 열 때마다 한 번 나온다.
- **기본 삐삐 버튼:** 세 버튼(친구, 오늘, 설정)은 같은 색이다. 누르면 버튼이 4px 아래로 내려가 눌리는 느낌을 주고 가벼운 햅틱이 울린다. 선택된 탭은 아래 점과 굵은 글자로 표시한다.

### 오늘의 곡 규칙

- 직접 고른 곡이 있으면 그 곡이 오늘의 곡이다. 친구 모두에게 곡 추천으로 보내진다.
- 직접 고르지 않으면 추천 엔진이 오늘 곡을 고른다. 이 곡은 친구에게 자동으로 보내지지 않는다.
- 하루에 한 번 고를 수 있고, 다시 고르면 오늘의 곡이 바뀐다.
