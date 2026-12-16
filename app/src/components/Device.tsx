import { FONT } from "../lib/fonts";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState, type ComponentProps } from "react";
import * as Haptics from "expo-haptics";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { Skin } from "../lib/theme";

export type DeviceTab = "friends" | "weather" | "song" | "settings";
type IconName = ComponentProps<typeof Ionicons>["name"];

// 모든 스킨 공통: 연락(하트), 날씨(구름 해), 음악(음표), 설정(톱니)
const BUTTONS: { key: DeviceTab; label: string; icon: IconName }[] = [
  { key: "friends", label: "연락", icon: "heart" },
  { key: "weather", label: "날씨", icon: "partly-sunny" },
  { key: "song", label: "음악", icon: "musical-notes" },
  { key: "settings", label: "설정", icon: "settings" },
];

// 기기 상단. 스킨의 style에 따라 기본 삐삐 / 다마고치 모양으로 그린다.
export function Device({
  skin,
  number,
  line,
  middle,
  onMiddlePress,
  tab,
  onTab,
}: {
  skin: Skin;
  number: string;
  line: string;
  middle?: { label: string; main: string };
  onMiddlePress?: () => void;
  tab: DeviceTab;
  onTab: (t: DeviceTab) => void;
}) {
  const isTama = skin.style === "tamagotchi";
  const bodyStyle = isTama ? styles.egg : styles.pager;
  // 화면 폭에 맞춰 기기 전체를 같은 비율로 키우고 줄인다 (기준 폭 360pt, 최대 420pt까지만 키움)
  const { width: screenWidth } = useWindowDimensions();
  const k = Math.min(Math.max(screenWidth - 32, 280), 420) / 360;

  return (
    <View style={[bodyStyle, { backgroundColor: skin.body, borderColor: skin.bodyBorder }]}>
      {!isTama && (
        <View style={styles.pagerTop}>
          <View style={styles.led} />
        </View>
      )}

      {isTama ? (
        <View style={[styles.tamaBezel, { backgroundColor: skin.bezel }]}>
          <Display skin={skin} number={number} line={line} middle={middle} onMiddlePress={onMiddlePress} radius={16} />
        </View>
      ) : (
        <Display skin={skin} number={number} line={line} middle={middle} onMiddlePress={onMiddlePress} radius={8} />
      )}

      <View style={isTama ? styles.tamaControls : styles.pagerControls}>
        {BUTTONS.map((b) => (
          <TabButton
            key={b.key}
            label={b.label}
            icon={b.icon}
            active={tab === b.key}
            onPress={() => onTab(b.key)}
            skin={skin}
            size={Math.round(48 * k)}
            scale={k}
            pager={!isTama}
            small={isTama}
          />
        ))}
      </View>
    </View>
  );
}

// 버튼 하나. 누르면 탭이 바뀐다 (터치 영역 44px 이상)
// 기본 삐삐: 버튼 색은 모두 같고, 누르면 버튼이 아래로 눌리는 느낌을 준다. 선택된 탭은 아래 점으로 표시.
function TabButton({
  label,
  icon,
  active,
  onPress,
  skin,
  size,
  pager,
  small,
  scale,
}: {
  label: string;
  icon: IconName;
  active: boolean;
  onPress: () => void;
  skin: Skin;
  size: number;
  pager?: boolean;
  small?: boolean;
  scale: number;
}) {
  const isPager = !!pager;

  function handlePress() {
    if (isPager && Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  }

  return (
    <Pressable
      onPress={handlePress}
      style={[styles.controlWrap, pager && styles.pagerWrap]}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
    >
      {({ pressed }) => (
        <>
          {isPager ? (
            <View
              style={[
                styles.pagerButton,
                { backgroundColor: skin.button, borderBottomColor: skin.bodyBorder, height: 50 * scale, maxWidth: 64 * scale },
                pressed && styles.pagerPressed,
              ]}
            >
              <Ionicons name={icon} size={Math.round(22 * scale)} color={skin.buttonText} />
            </View>
          ) : (
            <View
              style={[
                styles.control,
                {
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: active ? skin.buttonActive : skin.button,
                  borderBottomColor: skin.bodyBorder,
                },
                active && styles.controlPressed,
              ]}
            >
              <Ionicons name={icon} size={Math.round((small ? 20 : 24) * scale)} color={skin.buttonText} />
            </View>
          )}
          <Text style={[styles.controlLabel, { color: skin.text, fontSize: small ? 11 : 12 }, active && isPager && styles.labelActive]}>
            {label}
          </Text>
          {isPager && <View style={[styles.dot, { backgroundColor: active ? skin.accent : "transparent" }]} />}
        </>
      )}
    </Pressable>
  );
}

// 숫자 화면. 위: "내 번호 · 실제 번호"(작은 글씨). 가운데: 라벨+본문. 아래 오른쪽: 친구 수·접속 중 친구 수·오늘의 곡을 깜빡이며 넘기는 한 줄.
function Display({ skin, number, line, middle, onMiddlePress, radius }: { skin: Skin; number: string; line: string; middle?: { label: string; main: string }; onMiddlePress?: () => void; radius: number }) {
  return (
    <View style={[styles.display, { backgroundColor: skin.lcd, borderRadius: radius }]}>
      <View style={styles.topRow}>
        <Text style={[styles.label, styles.lcdFont, { color: skin.lcdText }]}>내 번호</Text>
        <Text style={[styles.label, styles.lcdFont, { color: skin.lcdText }]} numberOfLines={1}>
          {number}
        </Text>
      </View>
      <Pressable style={styles.middle} onPress={onMiddlePress} disabled={!onMiddlePress} accessibilityRole={onMiddlePress ? "button" : undefined} accessibilityLabel={onMiddlePress ? "날씨 고르러 가기" : undefined}>
        <BlinkLine text={middle?.label ?? ""} color={skin.lcdText} lcd />
        <BlinkLine text={middle?.main ?? ""} color={skin.lcdText} big lcd />
      </Pressable>
      <View style={styles.rightBottom}>
        <BlinkLine text={line} color={skin.lcdText} lcd />
      </View>
    </View>
  );
}

// 아래 한 줄. 내용이 바뀔 때 한 번 깜빡(사라졌다가 나타남)한 뒤 새 내용을 보여 준다
// 픽셀 글자 폭 추정 (Galmuri11: 반각 6px, 전각 11px, 큰 글자는 2배). 칸보다 길면 흘러가는 계산에 쓴다
function estimateLcdWidth(text: string, big?: boolean): number {
  const scale = big ? 2 : 1;
  let w = 0;
  for (const ch of text) w += (ch.charCodeAt(0) < 128 ? 6 : 11) * scale;
  return w;
}

// 픽셀 LCD 한 줄. 칸보다 길면 왼쪽으로 천천히 흘러가고, 끝나면 처음으로 돌아가 반복한다
function LcdLine({ text, color, big }: { text: string; color: string; big?: boolean }) {
  const [box, setBox] = useState(0);
  const [scroll] = useState(() => new Animated.Value(0));
  const textW = estimateLcdWidth(text, big);
  const drawW = Math.ceil(textW * 1.15) + 8;
  const over = Math.max(0, drawW - box);

  useEffect(() => {
    scroll.setValue(0);
    if (over <= 0) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1200),
        Animated.timing(scroll, { toValue: -over, duration: over * 40, easing: Easing.linear, useNativeDriver: true }),
        Animated.delay(800),
        Animated.timing(scroll, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      scroll.setValue(0);
    };
  }, [over, scroll]);

  return (
    <View style={styles.lcdClip} onLayout={(e) => setBox(e.nativeEvent.layout.width)}>
      <Animated.View style={{ width: drawW, transform: [{ translateX: scroll }] }}>
        <Text style={[styles.line, big ? styles.lcdBig : styles.lcdFont, { color }]}>{text}</Text>
      </Animated.View>
    </View>
  );
}

function BlinkLine({ text, color, big, lcd }: { text: string; color: string; big?: boolean; lcd?: boolean }) {
  const [shown, setShown] = useState(text);
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (text === shown) return;
    Animated.timing(opacity, { toValue: 0, duration: 140, useNativeDriver: true }).start(({ finished }) => {
      if (!finished) return;
      setShown(text);
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    });
  }, [text, shown, opacity]);

  return (
    <Animated.View style={[styles.lineWrap, { opacity }]}>
      {lcd ? (
        <LcdLine text={shown} color={color} big={big} />
      ) : (
        <Text style={[styles.line, big && styles.lineBig, { color }]} numberOfLines={1} ellipsizeMode="tail">
          {shown}
        </Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // 기본 삐삐: 둥근 직사각형, 굵은 윤곽, 아래가 더 두꺼운 통통한 모양
  pager: {
    borderRadius: 26,
    borderWidth: 4,
    borderBottomWidth: 10,
    padding: 18,
    gap: 14,
    width: "100%",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  pagerTop: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 4 },
  led: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#4ADE80" },
  pagerControls: { flexDirection: "row", justifyContent: "space-between", gap: 4, paddingHorizontal: 0 },
  pagerButton: {
    width: "100%",
    maxWidth: 96,
    height: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 4,
  },
  // 기본 삐삐: 버튼 3개가 같은 칸을 나눠 가져서 서로 겹치지 않는다
  pagerWrap: { flex: 1, minWidth: 0, alignItems: "center" },
  // 누른 순간: 버튼이 4px 아래로 내려가고 아래 윤곽이 얇아져 눌리는 느낌
  pagerPressed: { transform: [{ translateY: 4 }], borderBottomWidth: 1 },
  labelActive: { fontFamily: FONT.bold },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: -2 },

  // 다마고치: 달걀 모양 (위가 좁고 아래가 넓은 실루엣), 굵은 윤곽
  egg: {
    borderTopLeftRadius: 130,
    borderTopRightRadius: 130,
    borderBottomLeftRadius: 150,
    borderBottomRightRadius: 150,
    borderWidth: 5,
    paddingTop: 46,
    paddingBottom: 28,
    paddingHorizontal: 28,
    gap: 22,
    width: "100%",
    alignItems: "stretch",
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  // 다마고치 화면 틀: 두껍고 살짝 각진 둥근 사각형
  tamaBezel: { borderRadius: 28, padding: 16, borderWidth: 5, borderColor: "rgba(255,255,255,0.35)" },
  tamaControls: { flexDirection: "row", justifyContent: "space-around", alignItems: "flex-start" },

  display: { paddingVertical: 12, paddingHorizontal: 14, gap: 4, width: "100%" },
  label: { fontSize: 12, fontFamily: FONT.medium, opacity: 0.7 },
  // 번호는 앱 공통 글꼴(Pretendard Bold)로 통일
  number: {
    fontFamily: FONT.bold,
    letterSpacing: 1,
  },
  topRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  rightBottom: { alignItems: "flex-end" },
  middle: { flex: 1, minHeight: 88, justifyContent: "flex-start", gap: 8, marginTop: 14 },
  lineBig: { fontSize: 24, fontFamily: FONT.bold, opacity: 1 },
  // 픽셀 도트 LCD 글자: Galmuri11 (11px 격자). 작은 글자 11px, 큰 글자 22px(2배 확대)로 격자에 맞춘다
  lcdFont: { fontFamily: FONT.pixel, fontSize: 11, lineHeight: 16 },
  lcdBig: { fontFamily: FONT.pixel, fontSize: 22, lineHeight: 30 },
  lcdClip: { overflow: "hidden", width: "100%" },
  lineWrap: { minHeight: 22, justifyContent: "center" },
  line: { fontSize: 12, fontFamily: FONT.medium, opacity: 0.7 },

  controlWrap: { alignItems: "center", gap: 6, minWidth: 64, minHeight: 44 },
  control: {
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 6,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.4)",
  },
  controlPressed: { marginTop: 4, borderBottomWidth: 2 },
  controlLabel: { fontFamily: FONT.semibold },
});
