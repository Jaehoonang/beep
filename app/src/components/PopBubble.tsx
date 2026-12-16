import { useEffect, useState, type ReactNode } from "react";
import { Animated, StyleSheet, View } from "react-native";

// 입력칸 위로 말풍선이 "띠용" 튀어나오는 공통 껍데기. 꼬리는 아래 왼쪽의 버튼을 가리킨다.
// tailX: 꼬리가 가리킬 가로 위치(말풍선 왼쪽 기준). tailUp: 꼬리를 위로. plain: 바깥 여백 없이 (직접 위치를 잡을 때)
export function PopBubble({ children, tailX = 34, tailUp = false, plain = false }: { children: ReactNode; tailX?: number; tailUp?: boolean; plain?: boolean }) {
  const [scale] = useState(() => new Animated.Value(0.4));
  const [lift] = useState(() => new Animated.Value(18));
  const [fade] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 4, tension: 180, useNativeDriver: true }),
      Animated.spring(lift, { toValue: 0, friction: 5, tension: 160, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: true }),
    ]).start();
  }, [scale, lift, fade]);

  return (
    <Animated.View style={[plain ? styles.plainWrap : styles.wrap, { opacity: fade, transform: [{ translateY: lift }, { scale }] }]}>
      <View style={styles.bubble}>{children}</View>
      <View style={[styles.tail, tailUp ? styles.tailUp : styles.tailDown, { left: tailX - 8 }]} />
    </Animated.View>
  );
}

const INK = "#1D1D1F";
const styles = StyleSheet.create({
  wrap: { marginHorizontal: 12, marginTop: 8, marginBottom: 14 },
  plainWrap: {},
  bubble: {
    backgroundColor: "#fff",
    borderWidth: 2,
    borderColor: INK,
    borderRadius: 20,
    padding: 14,
    gap: 10,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  tail: {
    position: "absolute",
    width: 16,
    height: 16,
    backgroundColor: "#fff",
    borderColor: INK,
    transform: [{ rotate: "45deg" }],
  },
  tailDown: { bottom: -8, borderRightWidth: 2, borderBottomWidth: 2 },
  tailUp: { top: -8, borderLeftWidth: 2, borderTopWidth: 2 },
});
