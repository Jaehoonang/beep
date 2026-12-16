// 삐삐 기기 스킨. 기기 모양(기본 삐삐 / 다마고치)과 색(컬러웨이)을 함께 고른다.
export type DeviceStyle = "pager" | "tamagotchi";

export interface Skin {
  label: string;
  style: DeviceStyle; // 기기 모양
  premium: boolean; // true면 구매 후 사용 (구매 기능은 아직 없음)
  page: string; // 화면 배경
  body: string; // 기기 본체
  bodyBorder: string;
  bezel: string; // 화면 테두리(베젤) 또는 다마고치 핑크 틀
  lcd: string; // 숫자 화면 배경
  lcdText: string; // 숫자 색
  button: string; // 기기 버튼
  buttonActive: string; // 선택된 버튼
  buttonText: string; // 버튼 위 아이콘
  text: string;
  muted: string;
  card: string;
  accent: string; // 강조색 (LED, 링크, 버튼 배경)
  onAccent: string; // 강조색 위에 올리는 글자색 (대비 4.5:1 이상)
}

export const SKINS = {
  // 기본 삐삐: 한 줄 LCD, 버튼 3개 (무료). 블랙·화이트 중 고른다
  "basic-black": {
    label: "기본 · 블랙",
    style: "pager",
    premium: false,
    page: "#EDEDF0",
    body: "#1C1C1E",
    bodyBorder: "#000000",
    bezel: "#000000",
    lcd: "#A3CA28", // 브랜드 라임 LCD
    lcdText: "#1C1C1E",
    button: "#2C2C2E",
    buttonActive: "#48484A",
    buttonText: "#F2F2F7",
    text: "#1C1C1E",
    muted: "#6E6E73",
    card: "#FFFFFF",
    accent: "#A3CA28", // 브랜드 색 (LCD 라임, 2026-12-16 확정)
    onAccent: "#111111", // 밝은 강조색이라 글자는 검정
  },
  "basic-white": {
    label: "기본 · 화이트",
    style: "pager",
    premium: false,
    page: "#E9E9EE",
    body: "#F4F4F6",
    bodyBorder: "#A1A1A8",
    bezel: "#D8D8DE",
    lcd: "#A3CA28", // 브랜드 라임 LCD
    lcdText: "#1C1C1E",
    button: "#DADAE0",
    buttonActive: "#C4C4CC",
    buttonText: "#1C1C1E",
    text: "#1C1C1E",
    muted: "#6E6E73",
    card: "#FFFFFF",
    accent: "#A3CA28", // 브랜드 색 (LCD 라임, 2026-12-16 확정)
    onAccent: "#111111", // 밝은 강조색이라 글자는 검정
  },
  // 다마고치: 달걀 모양, 색깔 본체, 작은 버튼 3개
  "tamagotchi-purple": {
    label: "다마고치 · 퍼플",
    style: "tamagotchi",
    premium: true,
    page: "#F6F0FB",
    body: "#9B5DE5",
    bodyBorder: "#7A3FCB",
    bezel: "#F15BB5",
    lcd: "#CFE8D4",
    lcdText: "#2B2D42",
    button: "#F15BB5",
    buttonActive: "#C93C94",
    buttonText: "#FFFFFF",
    text: "#2B2D42",
    muted: "#6B5B7B",
    card: "#FFFFFF",
    accent: "#C93C94",
    onAccent: "#FFFFFF",
  },
  "tamagotchi-blue": {
    label: "다마고치 · 블루",
    style: "tamagotchi",
    premium: true,
    page: "#EEF4FF",
    body: "#3A86FF",
    bodyBorder: "#2667CC",
    bezel: "#FFD60A",
    lcd: "#CFE8D4",
    lcdText: "#1B1B2F",
    button: "#FFD60A",
    buttonActive: "#E0B800",
    buttonText: "#1B1B2F",
    text: "#1B1B2F",
    muted: "#4A5577",
    card: "#FFFFFF",
    accent: "#2667CC",
    onAccent: "#FFFFFF",
  },
  "tamagotchi-white": {
    label: "다마고치 · 화이트",
    style: "tamagotchi",
    premium: true,
    page: "#FDF2F8",
    body: "#FFFFFF",
    bodyBorder: "#E5E5EA",
    bezel: "#F15BB5",
    lcd: "#FDE7F3",
    lcdText: "#2B2D42",
    button: "#F15BB5",
    buttonActive: "#C93C94",
    buttonText: "#FFFFFF",
    text: "#2B2D42",
    muted: "#7A5C6F",
    card: "#FFFFFF",
    accent: "#C93C94",
    onAccent: "#FFFFFF",
  },
  "tamagotchi-black": {
    label: "다마고치 · 블랙",
    style: "tamagotchi",
    premium: true,
    page: "#15151B",
    body: "#1E1E24",
    bodyBorder: "#3A3A44",
    bezel: "#C0C6D0",
    lcd: "#C9D6C3",
    lcdText: "#111827",
    button: "#6B7280",
    buttonActive: "#9CA3AF",
    buttonText: "#FFFFFF",
    text: "#F5F5F7",
    muted: "#A1A1AA",
    card: "#24242C",
    accent: "#C93C94",
    onAccent: "#FFFFFF",
  },
} as const satisfies Record<string, Skin>;

export type SkinKey = keyof typeof SKINS;
