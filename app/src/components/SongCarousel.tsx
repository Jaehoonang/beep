import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { FONT } from "../lib/fonts";
import type { Skin } from "../lib/theme";

export type SongSlide = { id: number; from: string; title: string; artist: string };

const INTERVAL_MS = 8000;

// 친구들이 추천한 곡을 가로로 넘겨 보는 슬라이드. 8초마다 한 장씩 자동으로 넘어간다.
export function SongCarousel({ items, skin }: { items: SongSlide[]; skin: Skin }) {
  const ref = useRef<FlatList<SongSlide>>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const count = items.length;

  function goTo(i: number) {
    indexRef.current = i;
    setIndex(i);
  }

  useEffect(() => {
    if (count < 2 || width === 0) return;
    const timer = setInterval(() => {
      const next = (indexRef.current + 1) % count;
      goTo(next);
      ref.current?.scrollToIndex({ index: next, animated: true });
    }, INTERVAL_MS);
    return () => clearInterval(timer);
  }, [count, width]);

  function onLayout(e: LayoutChangeEvent) {
    setWidth(e.nativeEvent.layout.width);
  }

  if (count === 0) {
    return <Text style={[styles.empty, { color: skin.muted }]}>아직 친구가 추천한 곡이 없어요.</Text>;
  }

  return (
    <View onLayout={onLayout}>
      {width > 0 && (
        <FlatList
          ref={ref}
          data={items}
          keyExtractor={(s) => String(s.id)}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={(e) => goTo(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <View style={[styles.slide, { width, backgroundColor: skin.page }]}>
              <View style={[styles.note, { backgroundColor: skin.accent }]}>
                <Ionicons name="musical-notes" size={22} color={skin.onAccent} />
              </View>
              <View style={styles.text}>
                <Text style={[styles.from, { color: skin.muted }]} numberOfLines={1}>{item.from}님의 추천</Text>
                <Text style={[styles.title, { color: skin.text }]} numberOfLines={1}>{item.title}</Text>
                <Text style={[styles.artist, { color: skin.muted }]} numberOfLines={1}>{item.artist}</Text>
              </View>
            </View>
          )}
        />
      )}
      {count > 1 && (
        <View style={styles.dots}>
          {items.map((s, i) => (
            <View key={s.id} style={[styles.dot, { backgroundColor: i === index ? skin.accent : skin.bodyBorder }]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: FONT.regular, fontSize: 14 },
  slide: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 14 },
  note: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0, gap: 2 },
  from: { fontFamily: FONT.regular, fontSize: 12 },
  title: { fontFamily: FONT.bold, fontSize: 18 },
  artist: { fontFamily: FONT.regular, fontSize: 14 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
