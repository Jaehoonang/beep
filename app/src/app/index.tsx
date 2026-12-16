import { FONT } from "../lib/fonts";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Device, type DeviceTab } from "../components/Device";
import { api, type Friend, type Message, type Pick } from "../lib/api";
import { connectInbox } from "../lib/socket";
import { PAGER_CODES } from "../lib/pagerCodes";
import { useSession } from "../lib/session";
import { SKINS, type SkinKey } from "../lib/theme";

// 오늘의 날씨(마음 날씨) 선택지 (백엔드 MOODS와 같아야 함)
const MOOD_OPTIONS = ["맑음", "흐림", "비", "눈", "바람"];

// 곡 메시지 본문(JSON)을 "제목 - 가수"로 바꾼다
function songLabel(body: string): string {
  try {
    const { title, artist } = JSON.parse(body) as { title?: string; artist?: string };
    return `${title ?? ""} - ${artist ?? ""}`;
  } catch {
    return body;
  }
}

export default function Home() {
  const { ready, token, user } = useSession();

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!user || !token) return <LoginScreen />;
  return <HomeScreen token={token} />;
}

// ---------- 로그인 ----------

function LoginScreen() {
  const { signIn, adminSignIn } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminMode, setAdminMode] = useState(false);
  const [adminId, setAdminId] = useState("");
  const [adminPw, setAdminPw] = useState("");
  const tapCount = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isWeb = Platform.OS === "web";

  // 로고를 3초 안에 5번 누르면 관리자 로그인이 열린다
  function onLogoTap() {
    tapCount.current += 1;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => {
      tapCount.current = 0;
    }, 3000);
    if (tapCount.current >= 5) {
      tapCount.current = 0;
      setAdminMode(true);
    }
  }

  async function onPress() {
    if (isWeb) {
      setError("Google 로그인은 앱(개발 빌드)에서만 동작합니다. 웹에서는 관리자 로그인을 이용하세요.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "알 수 없는 오류");
    } finally {
      setBusy(false);
    }
  }

  async function onAdminLogin() {
    setBusy(true);
    setError(null);
    try {
      await adminSignIn(adminId.trim(), adminPw);
    } catch (e) {
      setError(e instanceof Error ? e.message : "알 수 없는 오류");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.center}>
      <Pressable onPress={onLogoTap} accessibilityLabel="beep 로고">
        <Text style={styles.logo}>beep!</Text>
      </Pressable>
      <Text style={styles.tagline}>짧게, 빠르게. 열두 글자면 충분해요.</Text>

      {!adminMode ? (
        <Pressable
          style={[styles.primaryButton, (isWeb || busy) && styles.disabled]}
          onPress={onPress}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ busy }}
        >
          <Text style={styles.primaryButtonText}>Google로 시작하기</Text>
        </Pressable>
      ) : (
        <View style={styles.adminForm}>
          <TextInput
            style={styles.loginInput}
            placeholder="관리자 아이디…"
            accessibilityLabel="관리자 아이디"
            autoCapitalize="none"
            autoCorrect={false}
            value={adminId}
            onChangeText={setAdminId}
          />
          <TextInput
            style={styles.loginInput}
            placeholder="비밀번호…"
            accessibilityLabel="비밀번호"
            secureTextEntry
            autoCapitalize="none"
            value={adminPw}
            onChangeText={setAdminPw}
          />
          <Pressable
            style={[styles.primaryButton, busy && styles.disabled]}
            onPress={onAdminLogin}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ busy }}
          >
            <Text style={styles.primaryButtonText}>관리자로 로그인</Text>
          </Pressable>
          <Pressable style={styles.linkButton} onPress={() => setAdminMode(false)} accessibilityRole="button">
            <Text style={styles.muted}>← 일반 로그인으로</Text>
          </Pressable>
        </View>
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

// ---------- 홈 (삐삐 기기 화면) ----------

function HomeScreen({ token }: { token: string }) {
  const { user, setUser, signOut } = useSession();
  const [tab, setTab] = useState<DeviceTab>("friends");
  const [skinKey, setSkinKey] = useState<SkinKey>("basic-black");
  const skin = SKINS[skinKey];

  const [friends, setFriends] = useState<Friend[]>([]);
  const [friendInput, setFriendInput] = useState("");
  const [inbox, setInbox] = useState<Message[]>([]);
  const [online, setOnline] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [slide, setSlide] = useState(0);
  const [stats, setStats] = useState<{ received: number; sent: number } | null>(null);
  // 날짜 기준 인덱스: 화면을 열었을 때의 날짜로 오늘의 코드를 고른다
  const [dayIndex] = useState(() => Math.floor(Date.now() / 86_400_000));
  const [mood, setMoodState] = useState<string | null>(null);
  const [infoSlide, setInfoSlide] = useState(0);
  const [pick, setPick] = useState<Pick | null>(null);
  const [pickLoaded, setPickLoaded] = useState(false);
  const [artistInput, setArtistInput] = useState("");
  const [songTitle, setSongTitle] = useState("");
  const [songArtist, setSongArtist] = useState("");
  const [newNumber, setNewNumber] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [f, t, i] = await Promise.all([api.friends(token), api.today(token), api.inbox(token)]);
        if (cancelled) return;
        setFriends(f.friends);
        setPick(t.pick);
        setInbox(i.messages);
      } catch (e) {
        if (!cancelled) Alert.alert("불러오기 실패", e instanceof Error ? e.message : "");
      } finally {
        if (!cancelled) setPickLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  // 접속 중인 친구 수: 처음 한 번 가져오고 30초마다 새로 고친다
  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      api
        .friendsOnline(token)
        .then((r) => {
          if (!cancelled) setOnline(r.online);
        })
        .catch(() => {});
      api
        .mood(token)
        .then((r) => {
          if (!cancelled) setMoodState(r.mood);
        })
        .catch(() => {});
      api
        .todayStats(token)
        .then((r) => {
          if (!cancelled) setStats(r);
        })
        .catch(() => {});
      api
        .inbox(token)
        .then((r) => {
          if (!cancelled) setInbox(r.messages);
        })
        .catch(() => {});
    };
    refresh();
    const id = setInterval(refresh, 30000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [token]);

  // LCD 아래 한 줄을 5초마다, 가운데 한 줄을 8초마다 다음 내용으로 넘긴다
  useEffect(() => {
    const id = setInterval(() => setSlide((v) => v + 1), 5000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const id = setInterval(() => setInfoSlide((v) => v + 1), 8000);
    return () => clearInterval(id);
  }, []);

  // 오늘의 날씨 고르기
  async function pickMood(m: string) {
    try {
      const r = await api.setMood(token, m);
      setMoodState(r.mood);
    } catch (e) {
      Alert.alert("오류", e instanceof Error ? e.message : "알 수 없는 오류");
    }
  }

  // 새로 온 메시지를 실시간으로 받아 LCD에 띄운다 (1분 뒤 사라짐)
  useEffect(() => {
    const close = connectInbox(token, (m) => {
      if (m.kind === "song") {
        setNotice(`♪ ${m.from}: ${songLabel(m.body)}`);
      } else {
        setNotice(`✉ ${m.from}: ${m.body}`);
      }
      setTimeout(() => setNotice(null), 60000);
    });
    return close;
  }, [token]);

  // 요청이 끝날 때까지 다른 제출을 막는다 (두 번 눌러도 한 번만 실행)
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (e) {
      Alert.alert("오류", e instanceof Error ? e.message : "알 수 없는 오류");
    } finally {
      setBusy(false);
    }
  }

  // LCD 아래 한 줄: 새 중요 메시지가 있으면 먼저, 그다음 친구 수 → 접속 중 친구 수 → 오늘의 추천곡
  const slides = [
    ...(notice ? [notice] : []),
    `친구 ${friends.length}명`,
    `접속 중인 친구 ${online ?? 0}명`,
    pick ? `♪ ${pick.title} - ${pick.artist}` : "오늘의 곡 준비 중",
  ];
  const line = slides[slide % slides.length];

  // 가운데: 작은 라벨(위) + 큰 본문(아래). 받은 연락 → 최근 연락 → 오늘의 날씨 → 오늘의 코드, 8초마다 넘김
  const latest = inbox[0];
  const todayCode = PAGER_CODES[dayIndex % PAGER_CODES.length];
  const middleItems = [
    { label: "오늘의 연락", main: stats && stats.received > 0 ? `${stats.received}건 도착` : "아직 조용해요" },
    {
      label: "최근 연락",
      main: latest
        ? `${latest.from}: ${latest.kind === "song" ? `♪ ${songLabel(latest.body)}` : latest.body}`
        : "아직 없어요",
    },
    { label: "오늘의 기분", main: mood ?? "날씨를 선택해주세요" },
    { label: "오늘의 코드", main: `${todayCode.code} ${todayCode.meaning}` },
  ];
  const middle = middleItems[infoSlide % middleItems.length];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: skin.page }} contentContainerStyle={[styles.page, { backgroundColor: skin.page }, styles.pageWidth]}>
      <Device skin={skin} number={user?.number ?? ""} line={line} middle={middle} tab={tab} onTab={setTab} />

      {tab === "friends" && (
        <View style={[styles.card, { backgroundColor: skin.card }]}>
          <Text style={[styles.label, { color: skin.muted }]}>받은 연락</Text>
          {inbox.length === 0 && <Text style={[styles.muted, { color: skin.muted }]}>아직 받은 연락이 없어요.</Text>}
          {inbox.slice(0, 10).map((m) => (
            <Pressable
              key={m.id}
              style={styles.friendRow}
              onPress={() => router.push(`/chat/${m.from}`)}
              accessibilityRole="button"
              accessibilityLabel={`${m.from}에게 온 연락 열기`}
            >
              <Text style={[styles.friendNumber, { color: skin.text }]} numberOfLines={1}>{m.from}</Text>
              <Text style={{ fontFamily: FONT.regular, color: skin.muted, flexShrink: 1 }} numberOfLines={1}>
                {m.kind === "song" ? `♪ ${songLabel(m.body)}` : m.body}
              </Text>
            </Pressable>
          ))}

          <Text style={[styles.label, { color: skin.muted }]}>친구</Text>
          {friends.length === 0 && <Text style={[styles.muted, { color: skin.muted }]}>아직 친구가 없어요. 번호로 추가해 보세요.</Text>}
          {friends.map((f) => (
            <Pressable
              key={f.number}
              style={styles.friendRow}
              onPress={() => router.push(`/chat/${f.number}`)}
              accessibilityRole="button"
              accessibilityLabel={`${f.number} 대화 열기`}
            >
              <Text style={[styles.friendNumber, { color: skin.text }]}>{f.number}</Text>
              <Text style={{ fontFamily: FONT.regular, color: skin.muted }}>{f.name ?? ""}</Text>
            </Pressable>
          ))}
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.flex]}
              placeholder="친구 번호 입력…"
              accessibilityLabel="친구 번호"
              autoCapitalize="none"
              autoCorrect={false}
              value={friendInput}
              onChangeText={setFriendInput}
            />
            <Pressable
              style={[styles.smallButton, { backgroundColor: skin.accent }, busy && styles.disabled]}
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ busy }}
              onPress={() =>
                run(async () => {
                  await api.addFriend(token, friendInput);
                  setFriendInput("");
                  const f = await api.friends(token);
                  setFriends(f.friends);
                })
              }
            >
              <Text style={[styles.smallButtonText, { color: skin.onAccent }]}>친구 추가</Text>
            </Pressable>
          </View>
        </View>
      )}

      {tab === "song" && (
        <View style={[styles.card, { backgroundColor: skin.card }]}>
          <Text style={[styles.label, { color: skin.muted }]}>오늘의 한 곡</Text>
          {!pickLoaded ? (
            <ActivityIndicator />
          ) : pick ? (
            <>
              <Text style={[styles.body, { color: skin.text }]}>
                {pick.title} — {pick.artist}
              </Text>
              <Text style={[styles.muted, { color: skin.muted }]}>
                {pick.source === "self" ? "내가 고른 곡 · 친구들에게 추천했어요" : "추천 엔진이 고른 곡"}
              </Text>
            </>
          ) : (
            <Text style={[styles.muted, { color: skin.muted }]}>아직 추천 곡을 준비하지 못했어요. 좋아하는 가수를 등록해 보세요.</Text>
          )}

          <Text style={[styles.label, { color: skin.muted }]}>내가 고른 오늘의 곡 (친구 모두에게 추천됩니다)</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.flex]}
              placeholder="곡 제목"
              accessibilityLabel="곡 제목"
              value={songTitle}
              onChangeText={setSongTitle}
            />
            <TextInput
              style={[styles.input, styles.flex]}
              placeholder="가수"
              accessibilityLabel="가수 이름"
              value={songArtist}
              onChangeText={setSongArtist}
            />
          </View>
          <Pressable
            style={[styles.smallButton, { backgroundColor: skin.accent, alignSelf: "flex-start" }, busy && styles.disabled]}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ busy }}
            onPress={() =>
              run(async () => {
                const r = await api.setToday(token, songTitle, songArtist);
                setPick(r.pick);
                setSongTitle("");
                setSongArtist("");
                Alert.alert("추천했어요", `친구 ${r.shared}명에게 보냈어요`);
              })
            }
          >
            <Text style={[styles.smallButtonText, { color: skin.onAccent }]}>오늘의 곡으로 정하고 추천</Text>
          </Pressable>

          <Text style={[styles.label, { color: skin.muted }]}>좋아하는 가수 (쉼표로 구분, 최대 5명)</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.flex]}
              placeholder="예: IU, Radiohead…"
              accessibilityLabel="좋아하는 가수"
              value={artistInput}
              onChangeText={setArtistInput}
            />
            <Pressable
              style={[styles.smallButton, { backgroundColor: skin.accent }, busy && styles.disabled]}
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ busy }}
              onPress={() =>
                run(async () => {
                  const artists = artistInput.split(",").map((s) => s.trim()).filter(Boolean);
                  await api.setArtists(token, artists);
                  setArtistInput("");
                  const t = await api.today(token);
                  setPick(t.pick);
                })
              }
            >
              <Text style={[styles.smallButtonText, { color: skin.onAccent }]}>가수 저장</Text>
            </Pressable>
          </View>
        </View>
      )}

      {tab === "settings" && (
        <View style={[styles.card, { backgroundColor: skin.card }]}>
          <Text style={[styles.label, { color: skin.muted }]}>내 번호</Text>
          <Text selectable style={[styles.myNumber, { color: skin.text }]} accessibilityLabel={`내 번호 ${user?.number ?? ""}`}>
            {user?.number ?? "-"}
          </Text>
          <Text style={[styles.label, { color: skin.muted }]}>삐삐 번호 바꾸기</Text>
          <Text style={[styles.muted, { color: skin.muted }]}>
            {user?.canChangeNumber === false ? "무료 변경을 이미 사용했어요. 추가 변경은 준비 중이에요." : "번호는 1회 무료로 바꿀 수 있어요."}
          </Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.flex]}
              placeholder="새 번호 입력…"
              accessibilityLabel="새 삐삐 번호"
              autoCapitalize="none"
              autoCorrect={false}
              value={newNumber}
              onChangeText={setNewNumber}
              maxLength={12}
            />
            <Pressable
              style={[styles.smallButton, { backgroundColor: skin.accent }, (busy || user?.canChangeNumber === false) && styles.disabled]}
              disabled={busy || user?.canChangeNumber === false}
              accessibilityRole="button"
              accessibilityState={{ busy }}
              onPress={() =>
                run(async () => {
                  const res = await api.changeNumber(token, newNumber);
                  setUser(res.user);
                  setNewNumber("");
                })
              }
            >
              <Text style={[styles.smallButtonText, { color: skin.onAccent }]}>번호 바꾸기</Text>
            </Pressable>
          </View>
          <Text style={[styles.muted, { color: skin.muted }]}>영문 소문자·숫자 3~12자</Text>

          <Text style={[styles.label, { color: skin.muted }]}>오늘의 기분 날씨</Text>
          <View style={styles.chipWrap}>
            {MOOD_OPTIONS.map((m) => {
              const selected = mood === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => void pickMood(m)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.chip, { borderColor: selected ? skin.accent : skin.bodyBorder, backgroundColor: selected ? skin.accent : skin.card }]}
                >
                  <Text style={{ color: selected ? skin.onAccent : skin.text, fontFamily: FONT.semibold }}>{m}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.label, { color: skin.muted }]}>기기 스타일 · 색상</Text>
          <View style={styles.chipWrap}>
            {(Object.keys(SKINS) as SkinKey[]).map((k) => {
              const selected = skinKey === k;
              const option = SKINS[k];
              // 구매 스킨은 구매 기능이 생기기 전까지 일반 유저는 고를 수 없다. 관리자는 바로 쓸 수 있다
              const locked = option.premium && !user?.isAdmin;
              return (
                <Pressable
                  key={k}
                  onPress={() => {
                    if (!locked) setSkinKey(k);
                  }}
                  disabled={locked}
                  accessibilityRole="button"
                  accessibilityLabel={locked ? `${option.label}, 구매 예정` : option.label}
                  accessibilityState={{ selected, disabled: locked }}
                  style={[
                    styles.chip,
                    { borderColor: selected ? option.accent : skin.bodyBorder, backgroundColor: selected ? option.accent : skin.card },
                    locked && styles.disabled,
                  ]}
                >
                  <View style={[styles.swatch, { backgroundColor: option.body, borderColor: option.bezel }]} />
                  <Text style={{ color: selected ? option.onAccent : skin.text, fontFamily: FONT.semibold }}>{option.label}</Text>
                  {locked && <Text style={{ color: skin.muted, fontFamily: FONT.regular, fontSize: 11 }}>구매 예정</Text>}
                  {option.premium && user?.isAdmin && <Text style={{ color: skin.muted, fontFamily: FONT.regular, fontSize: 11 }}>관리자</Text>}
                </Pressable>
              );
            })}
          </View>

          {user?.isAdmin && (
            <Pressable
              style={[styles.adminButton, { backgroundColor: skin.button }]}
              onPress={() => router.push("/admin")}
              accessibilityRole="button"
            >
              <Text style={[styles.smallButtonText, { color: skin.buttonText }]}>관리자 페이지</Text>
            </Pressable>
          )}

          <Pressable style={styles.logout} onPress={signOut} accessibilityRole="button">
            <Text style={{ fontFamily: FONT.regular, color: skin.muted }}>로그아웃</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 16 },
  myNumber: { fontFamily: FONT.bold, fontSize: 34, letterSpacing: 1 },
  // 웹·큰 화면에서도 기기가 너무 넓어지지 않도록 가운데 420pt 폭에 모은다
  pageWidth: { width: "100%", maxWidth: 420, alignSelf: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#F5F5F7" },
  logo: { fontSize: 56, fontFamily: FONT.bold, letterSpacing: -1.5, color: "#1D1D1F" },
  tagline: { fontFamily: FONT.regular, fontSize: 15, color: "#86868B", marginTop: 8, marginBottom: 32 },
  card: { borderRadius: 22, padding: 20, gap: 12, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  label: { fontSize: 13, fontFamily: FONT.semibold },
  body: { fontFamily: FONT.regular, fontSize: 16 },
  muted: { fontFamily: FONT.regular, fontSize: 14, color: "#86868B" },
  row: { flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" },
  // 가로로 나란히 있는 칸이 서로 밀지 않도록 최소 폭을 0으로 둔다 (긴 글자에도 박스 밖으로 안 나감)
  flex: { flex: 1, minWidth: 0 },
  input: { borderWidth: 1, borderColor: "#D2D2D7", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontFamily: FONT.regular, fontSize: 16, backgroundColor: "#fff", minHeight: 44 },
  smallButton: { borderRadius: 999, paddingHorizontal: 18, minHeight: 44, justifyContent: "center" },
  smallButtonText: { fontFamily: FONT.semibold },
  primaryButton: { backgroundColor: "#A3CA28", borderRadius: 999, paddingHorizontal: 28, minHeight: 48, justifyContent: "center" },
  primaryButtonText: { color: "#111111", fontSize: 16, fontFamily: FONT.semibold },
  disabled: { opacity: 0.5 },
  friendRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 44, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#D2D2D7" },
  friendNumber: { fontSize: 16, fontFamily: FONT.semibold, letterSpacing: 0.5 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  swatch: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  adminButton: { borderRadius: 10, minHeight: 44, alignItems: "center", justifyContent: "center" },
  logout: { alignItems: "center", justifyContent: "center", minHeight: 44 },
  errorText: { fontFamily: FONT.regular, fontSize: 14, color: "#B91C1C", marginTop: 16, textAlign: "center" },
  linkButton: { minHeight: 44, justifyContent: "center", marginTop: 8 },
  adminForm: { width: "100%", maxWidth: 320, gap: 10, alignItems: "stretch" },
  loginInput: { borderWidth: 1, borderColor: "#D2D2D7", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontFamily: FONT.regular, fontSize: 16, backgroundColor: "#fff", minHeight: 44 },
});
