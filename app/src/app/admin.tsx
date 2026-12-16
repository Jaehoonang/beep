import { FONT } from "../lib/fonts";
import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api, type AdminMessage, type AdminStats, type AdminUser } from "../lib/api";
import { useSession } from "../lib/session";

type TabKey = "stats" | "users" | "test" | "messages";
const TABS: { key: TabKey; label: string }[] = [
  { key: "stats", label: "통계" },
  { key: "users", label: "사용자" },
  { key: "test", label: "테스트" },
  { key: "messages", label: "메시지" },
];

export default function AdminScreen() {
  const { token, user } = useSession();
  const [tab, setTab] = useState<TabKey>("stats");

  if (!token || !user?.isAdmin) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>관리자만 볼 수 있는 페이지입니다.</Text>
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <Stack.Screen options={{ title: "관리자" }} />
      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const selected = tab === t.key;
          return (
            <Pressable
              key={t.key}
              style={[styles.tab, selected && styles.tabActive]}
              onPress={() => setTab(t.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.tabText, selected && styles.tabTextActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <ScrollView contentContainerStyle={styles.page}>
        {tab === "stats" && <StatsTab token={token} />}
        {tab === "users" && <UsersTab token={token} />}
        {tab === "test" && <TestTab token={token} myNumber={user.number} />}
        {tab === "messages" && <MessagesTab token={token} />}
      </ScrollView>
    </View>
  );
}

function errorAlert(e: unknown) {
  Alert.alert("오류", e instanceof Error ? e.message : "알 수 없는 오류");
}

// ---------- 통계 ----------
function StatsTab({ token }: { token: string }) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [lastfm, setLastfm] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.adminStats(token);
      setStats(r.stats);
      setLastfm(r.lastfmEnabled);
    } catch (e) {
      errorAlert(e);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void (async () => {
      try {
        const r = await api.adminStats(token);
        setStats(r.stats);
        setLastfm(r.lastfmEnabled);
      } catch (e) {
        errorAlert(e);
      }
    })();
  }, [token]);

  async function runPicks() {
    try {
      const r = await api.adminRunPicks(token);
      Alert.alert("추천 실행", `대상 ${r.processed}명, 저장 ${r.saved}명${r.lastfmEnabled ? "" : " (Last.fm 미연결: 추천 꺼짐)"}`);
      load();
    } catch (e) {
      errorAlert(e);
    }
  }

  return (
    <View style={styles.gap}>
      <Pressable style={[styles.button, loading && styles.disabled]} onPress={load} disabled={loading} accessibilityRole="button">
        <Text style={styles.buttonText}>{loading ? "불러오는 중…" : "새로고침"}</Text>
      </Pressable>
      {stats && (
        <View style={styles.grid}>
          <Stat label="전체 사용자" value={stats.users} />
          <Stat label="테스트 계정" value={stats.test_users} />
          <Stat label="친구 관계" value={stats.friend_pairs} />
          <Stat label="전체 메시지" value={stats.messages} />
          <Stat label="최근 24시간 메시지" value={stats.messages_24h} />
          <Stat label="오늘 추천 곡" value={stats.picks_today} />
        </View>
      )}
      <View style={styles.card}>
        <Text style={styles.label}>오늘의 한 곡 배치</Text>
        <Text style={styles.muted}>{lastfm ? "Last.fm 연결됨" : "Last.fm 미연결: 추천은 꺼져 있습니다"}</Text>
        <Pressable style={styles.button} onPress={runPicks} accessibilityRole="button">
          <Text style={styles.buttonText}>지금 실행</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value ?? 0}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

// ---------- 사용자 ----------
function UsersTab({ token }: { token: string }) {
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<AdminUser[]>([]);

  async function search() {
    try {
      const r = await api.adminUsers(token, q.trim());
      setUsers(r.users);
    } catch (e) {
      errorAlert(e);
    }
  }

  useEffect(() => {
    // 처음 한 번 전체 목록 로드
    void (async () => {
      try {
        const r = await api.adminUsers(token, "");
        setUsers(r.users);
      } catch (e) {
        errorAlert(e);
      }
    })();
  }, [token]);

  return (
    <View style={styles.gap}>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.flex]}
          placeholder="번호 또는 이름 검색…"
          accessibilityLabel="사용자 검색"
          value={q}
          onChangeText={setQ}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Pressable style={styles.smallButton} onPress={search} accessibilityRole="button">
          <Text style={styles.buttonText}>검색</Text>
        </Pressable>
      </View>
      {users.length === 0 && <Text style={styles.muted}>결과가 없습니다.</Text>}
      {users.map((u) => (
        <View key={u.number} style={styles.card}>
          <Text style={styles.body}>
            {u.number} {u.is_admin ? "· 관리자" : ""} {u.is_test ? "· 테스트" : ""}
          </Text>
          <Text style={styles.muted}>
            {u.name ?? "(이름 없음)"} · 친구 {u.friends}명 · 가입 {u.created_at.slice(0, 10)}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ---------- 테스트 ----------
function TestTab({ token, myNumber }: { token: string; myNumber: string }) {
  const [count, setCount] = useState("3");
  const [accounts, setAccounts] = useState<AdminUser[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const loadAccounts = useCallback(async () => {
    try {
      const r = await api.adminUsers(token, "");
      setAccounts(r.users.filter((u) => u.is_test));
    } catch (e) {
      errorAlert(e);
    }
  }, [token]);

  useEffect(() => {
    void (async () => {
      try {
        const r = await api.adminUsers(token, "");
        setAccounts(r.users.filter((u) => u.is_test));
      } catch (e) {
        errorAlert(e);
      }
    })();
  }, [token]);

  // 요청 중에는 다른 작업을 막는다
  async function guarded(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (e) {
      errorAlert(e);
    } finally {
      setBusy(false);
    }
  }

  function create() {
    void guarded(async () => {
      const r = await api.adminCreateTests(token, Number(count) || 1);
      Alert.alert("생성 완료", `${r.created.length}개 테스트 계정이 만들어졌고 나와 친구가 되었습니다.`);
      await loadAccounts();
    });
  }

  // 되돌릴 수 없으므로 확인을 먼저 받는다
  function confirmRemoveAll() {
    Alert.alert(
      "테스트 계정 전부 삭제",
      "테스트 계정과 관련 데이터가 모두 삭제됩니다. 되돌릴 수 없어요.",
      [
        { text: "취소", style: "cancel" },
        {
          text: "삭제",
          style: "destructive",
          onPress: () =>
            void guarded(async () => {
              const r = await api.adminDeleteTests(token);
              setSelected(null);
              Alert.alert("삭제 완료", `테스트 계정 ${r.deleted}개와 관련 데이터를 삭제했습니다.`);
              await loadAccounts();
            }),
        },
      ],
    );
  }

  function send() {
    if (!selected || !text.trim()) return;
    void guarded(async () => {
      await api.adminSimulate(token, selected, myNumber, "text", text.trim());
      setText("");
      Alert.alert("전송", `${selected} 이름으로 나에게 보냈습니다. 내 앱에서 실시간/알림이 오는지 확인해 보세요.`);
    });
  }

  return (
    <View style={styles.gap}>
      <View style={styles.card}>
        <Text style={styles.label}>테스트 계정 만들기</Text>
        <View style={styles.row}>
          <TextInput
            style={[styles.input, styles.flex]}
            accessibilityLabel="만들 계정 수"
            keyboardType="number-pad"
            value={count}
            onChangeText={setCount}
          />
          <Pressable style={[styles.smallButton, busy && styles.disabled]} onPress={create} disabled={busy} accessibilityRole="button">
            <Text style={styles.buttonText}>계정 만들기</Text>
          </Pressable>
        </View>
        <Text style={styles.muted}>생성한 계정은 나와 자동으로 친구가 됩니다. 로그인은 할 수 없고, 아래에서 메시지를 대신 보내는 용도입니다.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>테스트 계정 선택 → 나에게 메시지 보내기</Text>
        {accounts.length === 0 && <Text style={styles.muted}>테스트 계정이 없습니다.</Text>}
        {accounts.map((a) => {
          const isSelected = selected === a.number;
          return (
            <Pressable
              key={a.number}
              style={[styles.accountRow, isSelected && styles.accountSelected]}
              onPress={() => setSelected(a.number)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
            >
              <Text style={styles.body}>{a.number}</Text>
              <Text style={styles.muted}>{a.name}</Text>
            </Pressable>
          );
        })}
        <View style={styles.row}>
          <TextInput
            style={[styles.input, styles.flex]}
            placeholder="12자 이내…"
            accessibilityLabel="보낼 메시지"
            value={text}
            onChangeText={setText}
            maxLength={12}
          />
          <Pressable style={[styles.smallButton, busy && styles.disabled]} onPress={send} disabled={busy} accessibilityRole="button">
            <Text style={styles.buttonText}>보내기</Text>
          </Pressable>
        </View>
      </View>

      <Pressable style={[styles.dangerButton, busy && styles.disabled]} onPress={confirmRemoveAll} disabled={busy} accessibilityRole="button">
        <Text style={styles.buttonText}>테스트 계정 전부 삭제</Text>
      </Pressable>
    </View>
  );
}

// ---------- 메시지 ----------
function MessagesTab({ token }: { token: string }) {
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.adminMessages(token, 50);
      setMessages(r.messages);
    } catch (e) {
      errorAlert(e);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const r = await api.adminMessages(token, 50);
        setMessages(r.messages);
      } catch (e) {
        errorAlert(e);
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  return (
    <View style={styles.gap}>
      <Pressable style={[styles.button, loading && styles.disabled]} onPress={load} disabled={loading} accessibilityRole="button">
        <Text style={styles.buttonText}>{loading ? "불러오는 중…" : "새로고침"}</Text>
      </Pressable>
      {messages.length === 0 && <Text style={styles.muted}>메시지가 없습니다.</Text>}
      {messages.map((m) => (
        <View key={m.id} style={styles.card}>
          <Text style={styles.muted}>
            {m.from_number} → {m.to_number} {m.from_test ? "· 테스트" : ""} · {m.created_at}
          </Text>
          <Text style={styles.body}>{m.kind === "song" ? `🎵 ${m.body}` : m.body}</Text>
        </View>
      ))}
      {loading && <ActivityIndicator />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  page: { padding: 16, gap: 12, backgroundColor: "#FAFAF7" },
  gap: { gap: 12 },
  tabBar: { flexDirection: "row", backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  tab: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" },
  tabActive: { borderBottomWidth: 2, borderBottomColor: "#4338CA" },
  tabText: { color: "#6B7280", fontFamily: FONT.semibold },
  tabTextActive: { color: "#4338CA" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stat: { width: "48%", backgroundColor: "#fff", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#E5E7EB" },
  statValue: { fontSize: 24, fontFamily: FONT.bold, color: "#111827" },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 14, gap: 6, borderWidth: 1, borderColor: "#E5E7EB" },
  label: { fontSize: 13, color: "#6B7280", fontFamily: FONT.semibold },
  body: { fontFamily: FONT.regular, fontSize: 15, color: "#111827" },
  muted: { fontFamily: FONT.regular, fontSize: 13, color: "#6B7280" },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontFamily: FONT.regular, fontSize: 16, backgroundColor: "#fff", minHeight: 44 },
  button: { backgroundColor: "#1F2937", borderRadius: 8, minHeight: 44, alignItems: "center", justifyContent: "center" },
  smallButton: { backgroundColor: "#1F2937", borderRadius: 8, paddingHorizontal: 14, minHeight: 44, justifyContent: "center" },
  buttonText: { color: "#fff", fontFamily: FONT.bold },
  disabled: { opacity: 0.5 },
  dangerButton: { backgroundColor: "#B91C1C", borderRadius: 8, minHeight: 44, alignItems: "center", justifyContent: "center" },
  accountRow: { minHeight: 44, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB", justifyContent: "center" },
  accountSelected: { borderColor: "#4338CA", backgroundColor: "#EEF2FF" },
});
