import { FONT } from "../../lib/fonts";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api, type Message } from "../../lib/api";
import { GlossaryBubble } from "../../components/GlossaryBubble";
import { SongBubble } from "../../components/SongBubble";
import { connectInbox } from "../../lib/socket";
import { useSession } from "../../lib/session";

const MAX_CHARS = 15;

export default function ChatScreen() {
  const { number } = useLocalSearchParams<{ number: string }>();
  const { token, user } = useSession();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [songMode, setSongMode] = useState(false);
  const [sending, setSending] = useState(false);
  const [showCodes, setShowCodes] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);

  // 대화 불러오기 + 실시간 연결
  useEffect(() => {
    if (!token) return;
    let mounted = true;
    api
      .messages(token, number)
      .then((r) => mounted && setMessages(r.messages))
      .catch((e) => Alert.alert("오류", e instanceof Error ? e.message : ""));

    const close = connectInbox(token, (m) => {
      // 이 친구가 보낸 메시지만 여기에 표시
      if (m.from !== number) return;
      setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
    });
    return () => {
      mounted = false;
      close();
    };
  }, [token, number]);

  function append(m: Message) {
    setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
  }

  async function sendText() {
    const body = text.trim();
    if (!token || !body || sending) return;
    if (Array.from(body).length > MAX_CHARS) {
      Alert.alert("글자 수 초과", `${MAX_CHARS}자 이내로 적어 주세요.`);
      return;
    }
    setSending(true);
    try {
      const r = await api.sendText(token, number, body);
      append(r.message);
      setText("");
    } catch (e) {
      Alert.alert("전송 실패", e instanceof Error ? e.message : "");
    } finally {
      setSending(false);
    }
  }

  async function sendSongWith(title: string, artist: string) {
    if (!token || !title || !artist || sending) return;
    setSending(true);
    try {
      const r = await api.sendSong(token, number, title, artist);
      append(r.message);
      setSongMode(false);
    } catch (e) {
      Alert.alert("전송 실패", e instanceof Error ? e.message : "");
    } finally {
      setSending(false);
    }
  }

  function renderItem({ item }: { item: Message }) {
    const mine = item.from === user?.number;
    let label = item.body;
    if (item.kind === "song") {
      try {
        const s = JSON.parse(item.body) as { title: string; artist: string };
        label = `🎵 ${s.title} — ${s.artist}`;
      } catch {
        label = "🎵 곡";
      }
    }
    return (
      <View style={[styles.bubbleRow, mine ? styles.end : styles.start]}>
        <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
          <Text style={[styles.bubbleText, mine && styles.mineText]}>{label}</Text>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: `삐- ${number}` }} />
      <FlatList
        ref={listRef}
        style={styles.flex}
        contentContainerStyle={styles.list}
        data={messages}
        keyExtractor={(m) => String(m.id)}
        renderItem={renderItem}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<Text style={styles.empty}>첫 삐-를 보내 보세요</Text>}
      />

      {songMode && (
        <SongBubble
          sending={sending}
          onSend={(t, a) => {
            void sendSongWith(t, a);
          }}
        />
      )}

      {showCodes && (
        <GlossaryBubble
          onPick={(code) => {
            setText(code);
            setShowCodes(false);
          }}
        />
      )}

      <View style={styles.inputBar}>
        <View style={styles.sideButtons}>
        <Pressable
          onPress={() => setShowCodes((v) => !v)}
          style={styles.songToggle}
          accessibilityRole="button"
          accessibilityLabel={showCodes ? "숫자 사전 닫기" : "숫자 사전 열기"}
        >
          <Text>📖</Text>
        </Pressable>
        <Pressable
          onPress={() => setSongMode((v) => !v)}
          style={styles.songToggle}
          accessibilityRole="button"
          accessibilityLabel={songMode ? "곡 보내기 닫기" : "곡 보내기 열기"}
        >
          <Text>🎵</Text>
        </Pressable>
        </View>
        <View style={styles.flex}>
          <TextInput
            style={styles.input}
            placeholder="짧게 보내기…"
            accessibilityLabel="보낼 메시지"
            value={text}
            onChangeText={setText}
            maxLength={MAX_CHARS}
            onSubmitEditing={sendText}
            returnKeyType="send"
          />
          <Text style={styles.counter}>
            {Array.from(text).length}/{MAX_CHARS}
          </Text>
        </View>
        <Pressable
          style={[styles.button, sending && styles.disabled]}
          onPress={sendText}
          disabled={sending}
          accessibilityRole="button"
          accessibilityState={{ busy: sending }}
        >
          <Text style={styles.buttonText}>보내기</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: "#F5F5F7" },
  list: { padding: 14, gap: 8, flexGrow: 1 },
  empty: { textAlign: "center", color: "#86868B", marginTop: 40 },
  bubbleRow: { flexDirection: "row" },
  start: { justifyContent: "flex-start" },
  end: { justifyContent: "flex-end" },
  bubble: { maxWidth: "75%", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  theirs: { backgroundColor: "#E9E9EB" },
  mine: { backgroundColor: "#A3CA28" },
  bubbleText: { fontFamily: FONT.regular, fontSize: 16, color: "#1D1D1F" },
  mineText: { color: "#111111" },
  inputBar: { flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#D2D2D7", backgroundColor: "#fff" },
  input: { borderWidth: 1, borderColor: "#D2D2D7", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontFamily: FONT.regular, fontSize: 16, backgroundColor: "#fff", marginBottom: 4, minHeight: 44 },
  counter: { alignSelf: "flex-end", fontFamily: FONT.regular, fontSize: 12, color: "#86868B", marginRight: 4 },
  button: { backgroundColor: "#A3CA28", borderRadius: 999, paddingHorizontal: 18, minHeight: 44, justifyContent: "center" },
  buttonText: { color: "#111111", fontFamily: FONT.bold },
  disabled: { opacity: 0.5 },
  sideButtons: { justifyContent: "center" },
  songToggle: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
});
