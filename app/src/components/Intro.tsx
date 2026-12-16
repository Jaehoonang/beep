import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";
import { FONT } from "../lib/fonts";

// 앱을 처음 열 때 "beep" 글자가 호출기처럼 떨면서 나타난다.
// 진동 모터가 있으면 햅틱으로 같은 박자를 함께 준다. 끝나면 onDone을 부른다.
const SHAKE = [-7, 7, -6, 6, -4, 4, -2, 2, 0];
const BUZZ_MS = [0, 110, 220, 330];

export function Intro({ onDone }: { onDone: () => void }) {
  const [shake] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const [scale] = useState(() => new Animated.Value(0.9));

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (Platform.OS !== "web") {
      for (const ms of BUZZ_MS) {
        timers.push(setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), ms));
      }
    }

    Animated.parallel([
      Animated.timing(scale, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
      Animated.sequence([
        ...SHAKE.map((v) => Animated.timing(shake, { toValue: v, duration: 45, useNativeDriver: true })),
        Animated.delay(300),
        Animated.timing(fade, { toValue: 0, duration: 280, useNativeDriver: true }),
      ]),
    ]).start(({ finished }) => {
      if (finished) onDone();
    });

    return () => timers.forEach(clearTimeout);
  }, [shake, fade, scale, onDone]);

  return (
    <Animated.View style={[styles.wrap, { opacity: fade }]} pointerEvents="none">
      <Animated.View style={{ transform: [{ translateX: shake }, { scale }] }}>
        <View style={styles.box}>
          <Text style={styles.text}>beep</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { ...StyleSheet.absoluteFill, backgroundColor: "#1C1C1E", alignItems: "center", justifyContent: "center", zIndex: 10 },
  box: { backgroundColor: "#A3CA28", borderRadius: 26, paddingHorizontal: 36, paddingVertical: 22, borderWidth: 4, borderColor: "#000", borderBottomWidth: 10 },
  text: { fontFamily: FONT.bold, fontSize: 48, color: "#111111", letterSpacing: 2 },
});
