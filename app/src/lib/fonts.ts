// 앱 글꼴: Pretendard (SIL Open Font License). 애플 시스템 글꼴과 비슷한 느낌의 한글·영문 글꼴이다.
// 굵기마다 파일이 따로 있어서, 스타일에는 fontWeight 대신 FONT 이름을 쓴다.
export const FONT = {
  light: "Pretendard-Light",
  regular: "Pretendard-Regular",
  medium: "Pretendard-Medium",
  semibold: "Pretendard-SemiBold",
  bold: "Pretendard-Bold",
  // 픽셀 도트 글꼴 (Galmuri11, SIL OFL). LCD 화면 전용. 11px 격자라 11의 배수 크기로 쓴다
  pixel: "Galmuri11",
  pixelBold: "Galmuri11-Bold",
} as const;

// useFonts()에 넘기는 파일 목록
export const FONT_ASSETS = {
  [FONT.light]: require("../../assets/fonts/Pretendard-Light.otf"),
  [FONT.regular]: require("../../assets/fonts/Pretendard-Regular.otf"),
  [FONT.medium]: require("../../assets/fonts/Pretendard-Medium.otf"),
  [FONT.semibold]: require("../../assets/fonts/Pretendard-SemiBold.otf"),
  [FONT.bold]: require("../../assets/fonts/Pretendard-Bold.otf"),
  [FONT.pixel]: require("../../assets/fonts/Galmuri11.ttf"),
  [FONT.pixelBold]: require("../../assets/fonts/Galmuri11-Bold.ttf"),
};
