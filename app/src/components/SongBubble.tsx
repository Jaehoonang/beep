import { FONT } from "../lib/fonts";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput } from "react-native";
import { PopBubble } from "./PopBubble";

// 🎵 버튼 위로 튀어나오는 곡 추천 말풍선. 제목과 가수를 넣고 보낸다.
export function SongBubble({ sending, onSend }: { sending: boolean; onSend: (title: string, artist: string) => void }) {
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const ready = title.trim().length > 0 && artist.trim().length > 0 && !sending;

  return (
    <PopBubble>
      <Text style={styles.label}>♪ 친구에게 곡 추천</Text>
      <TextInput
        style={styles.input}
        placeholder="곡 제목…"
        accessibilityLabel="곡 제목"
        value={title}
        onChangeText={setTitle}
      />
      <TextInput
        style={styles.input}
        placeholder="가수…"
        accessibilityLabel="가수"
        value={artist}
        onChangeText={setArtist}
      />
      <Pressable
        style={[styles.button, !ready && styles.disabled]}
        disabled={!ready}
        onPress={() => {
          onSend(title.trim(), artist.trim());
          setTitle("");
          setArtist("");
        }}
        accessibilityRole="button"
        accessibilityState={{ busy: sending, disabled: !ready }}
      >
        <Text style={styles.buttonText}>곡 보내기</Text>
      </Pressable>
    </PopBubble>
  );
}

const INK = "#1D1D1F";
const styles = StyleSheet.create({
  label: { fontFamily: FONT.bold, fontSize: 15, color: INK },
  input: { borderWidth: 1, borderColor: "#D2D2D7", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontFamily: FONT.regular, fontSize: 15, backgroundColor: "#F5F5F7" },
  button: { alignSelf: "flex-end", backgroundColor: "#A3CA28", borderRadius: 999, paddingHorizontal: 18, minHeight: 40, justifyContent: "center", borderWidth: 2, borderColor: INK },
  buttonText: { fontFamily: FONT.bold, fontSize: 15, color: "#111111" },
  disabled: { opacity: 0.4 },
});
