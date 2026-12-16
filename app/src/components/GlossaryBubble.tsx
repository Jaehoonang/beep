import { FONT } from "../lib/fonts";
import { PAGER_CODES, type PagerCode } from "../lib/pagerCodes";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput } from "react-native";
import { PopBubble } from "./PopBubble";

// 대화창 위로 튀어나오는 숫자 사전. 숫자를 누르면 입력칸에 들어간다.
export function GlossaryBubble({ onPick }: { onPick: (code: string) => void }) {
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const q = query.trim();
    if (!q) return PAGER_CODES;
    return PAGER_CODES.filter((c) => c.code.includes(q) || c.meaning.includes(q));
  }, [query]);

  return (
    <PopBubble>
      <Text style={styles.title}>숫자 사전</Text>
      <TextInput
        style={styles.search}
        placeholder="숫자나 뜻으로 찾기…"
        accessibilityLabel="숫자 사전 검색"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <FlatList
        data={items}
        keyExtractor={(item: PagerCode, i) => `${item.code}-${i}`}
        style={styles.list}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={30}
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => onPick(item.code)}
            accessibilityRole="button"
            accessibilityLabel={`${item.code} ${item.meaning}`}
          >
            <Text style={styles.code}>{item.code}</Text>
            <Text style={styles.meaning}>{item.meaning}</Text>
          </Pressable>
        )}
        ListEmptyComponent={<Text style={styles.empty}>찾는 숫자가 없어요</Text>}
      />
    </PopBubble>
  );
}

const INK = "#1D1D1F";
const styles = StyleSheet.create({
  title: { fontFamily: FONT.bold, fontSize: 15, color: INK },
  search: {
    borderWidth: 1,
    borderColor: "#D2D2D7",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: FONT.regular,
    fontSize: 15,
    backgroundColor: "#F5F5F7",
  },
  list: { maxHeight: 240 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#D2D2D7" },
  code: { fontFamily: FONT.bold, fontSize: 15, minWidth: 80, color: INK },
  meaning: { flexShrink: 1, fontFamily: FONT.regular, fontSize: 14, color: INK },
  empty: { fontFamily: FONT.regular, fontSize: 13, color: "#86868B", paddingVertical: 12 },
});
