import { FONT } from "../lib/fonts";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import * as Haptics from "expo-haptics";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Device, type DeviceTab } from "../components/Device";
import { PopBubble } from "../components/PopBubble";
import { SongCarousel } from "../components/SongCarousel";
import { api, type Friend, type Message, type Pick } from "../lib/api";
import { connectInbox } from "../lib/socket";
import { PAGER_CODES } from "../lib/pagerCodes";
import { useSession } from "../lib/session";
import { SKINS, type SkinKey } from "../lib/theme";

// 오늘의 날씨(마음 날씨) 선택지 (백엔드 MOODS와 같아야 함)
const MOOD_OPTIONS = ["맑음", "흐림", "비", "눈", "바람"];
const MOOD_EMOJI: Record<string, string> = { 맑음: "☀️", 흐림: "☁️", 비: "🌧️", 눈: "❄️", 바람: "🍃" };
// 날씨별로 보내 볼 짧은 안부 (12자 이내)
const MOOD_MESSAGES: Record<string, string> = {
  맑음: "선글라스 챙길 기분!",
  흐림: "곧 해뜰 기분!",
  비: "우산 챙길 기분!",
  눈: "핫팩 챙길 기분!",
  바람: "고어텍스 입을 기분!",
};
const WEEK_LABEL = ["일", "월", "화", "수", "목", "금", "토"];

// 날씨 말에 맞는 아이콘과 색 (오늘의 날씨 · 날씨 지도)
function weatherIcon(word: string): ComponentProps<typeof Ionicons>["name"] {
  if (word === "맑음") return "sunny";
  if (word === "흐림") return "cloudy";
  if (word === "비") return "rainy";
  if (word === "눈") return "snow";
  if (word === "바람") return "leaf";
  return "help-circle-outline";
}
function weatherColor(word: string): string {
  if (word === "맑음") return "#F5A623";
  if (word === "흐림") return "#8E8E93";
  if (word === "비") return "#4A90E2";
  if (word === "눈") return "#5AC8FA";
  if (word === "바람") return "#7ED321";
  return "#8E8E93";
}

// 지도 위 위치: 연락이 많을수록 가운데(나)에 가깝고, 연락이 없을수록 바깥쪽. 친구끼리는 각도로 고르게 나눈다
function mapPosition(f: { count7: number }, index: number, total: number, size: number, maxCount: number): { x: number; y: number } {
  const c = size / 2;
  const maxR = c - 34;
  const minR = 34;
  const ratio = Math.min(1, f.count7 / maxCount);
  const r = maxR - ratio * (maxR - minR);
  const angle = (2 * Math.PI * index) / Math.max(1, total) - Math.PI / 2;
  return { x: c + r * Math.cos(angle), y: c + r * Math.sin(angle) };
}

// 곡 메시지 본문(JSON)을 "제목 - 가수"로 바꾼다
function parseSong(body: string): { title: string; artist: string } {
  try {
    const { title, artist } = JSON.parse(body) as { title?: string; artist?: string };
    return { title: title ?? "", artist: artist ?? "" };
  } catch {
    return { title: body, artist: "" };
  }
}

function songLabel(body: string): string {
  try {
    const { title, artist } = JSON.parse(body) as { title?: string; artist?: string };
    return `${title ?? ""} - ${artist ?? ""}`;
  } catch {
    return body;
  }
}

// 로그인 화면 로고가 처음에 떨리는(진동) 박자
const SHAKE = [-7, 7, -6, 6, -4, 4, -2, 2, 0];
const BUZZ_MS = [0, 110, 220, 330];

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
  const [shake] = useState(() => new Animated.Value(0));
  const [contentFade] = useState(() => new Animated.Value(0));
  const [darkFade] = useState(() => new Animated.Value(1));

  // 처음 열 때: 어두운 화면에서 브랜드 로고(라임 네모 beep)가 떨리며 진동하고 가운데에 남는다. 그 뒤 어두움이 걷히고 아래 내용이 나타난다
  useEffect(() => {
    const timers = BUZZ_MS.map((ms) =>
      setTimeout(() => {
        if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }, ms),
    );
    Animated.sequence([
      Animated.sequence(SHAKE.map((v) => Animated.timing(shake, { toValue: v, duration: 45, useNativeDriver: true }))),
      Animated.parallel([
        Animated.timing(darkFade, { toValue: 0, duration: 600, useNativeDriver: true }),
        Animated.timing(contentFade, { toValue: 1, duration: 500, useNativeDriver: true }),
      ]),
    ]).start();
    return () => timers.forEach(clearTimeout);
  }, [shake, contentFade, darkFade]);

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
    // 로고 높이의 절반만큼 위에서 시작해 로고가 정확히 화면 가운데에 놓이게 한다
    <View style={[styles.center, styles.loginTop, { paddingTop: Dimensions.get("window").height / 2 - 55 }]}>
      {/* 처음 열 때의 어두운 배경. 로고가 자리 잡은 뒤 걷힌다 */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.darkLayer, { opacity: darkFade }]} pointerEvents="none" />
      <Animated.View style={{ transform: [{ translateX: shake }] }}>
        <Pressable onPress={onLogoTap} accessibilityLabel="beep 로고">
          <View style={styles.brandBox}>
            <Text style={styles.brandText}>beep!</Text>
          </View>
        </Pressable>
      </Animated.View>
      <Animated.View style={[styles.afterLogo, { opacity: contentFade }]}>
      <Text style={styles.tagline}>짧고, 빠르게. 열두 글자면 충분해요.</Text>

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
      </Animated.View>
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
  const [artists, setArtists] = useState<string[]>([]);
  const [requests, setRequests] = useState<{ number: string; name: string | null; created_at: string }[]>([]);
  const [sentRequests, setSentRequests] = useState<{ number: string; name: string | null; created_at: string }[]>([]);
  const [hoverArtist, setHoverArtist] = useState<string | null>(null);
  const [sentFlash, setSentFlash] = useState(false);
  const [weatherMe, setWeatherMe] = useState(false);
  const [myWeek, setMyWeek] = useState<{ date: string; mood: string | null }[]>([]);
  const [myNote, setMyNote] = useState("");
  const [weatherFriend, setWeatherFriend] = useState<string | null>(null);
  const [week, setWeek] = useState<{ date: string; mood: string | null }[]>([]);
  const [online, setOnline] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [slide, setSlide] = useState(0);
  const [stats, setStats] = useState<{ received: number; sent: number } | null>(null);
  // 날짜 기준 인덱스: 화면을 열었을 때의 날짜로 오늘의 코드를 고른다
  const [dayIndex] = useState(() => Math.floor(Date.now() / 86_400_000));
  const [mood, setMoodState] = useState<string | null>(null);
  const [forecast, setForecast] = useState<{ number: string; name: string | null; count7: number; weather: string | null }[]>([]);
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
        .forecast(token)
        .then((r) => {
          if (!cancelled) setForecast(r.friends);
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

  useEffect(() => {
    let cancelled = false;
    void api.artists(token).then((r) => {
      if (!cancelled) setArtists(r.artists);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token]);

  // 나에게 온 친구 요청
  async function loadRequests() {
    const r = await api.friendRequests(token);
    setRequests(r.requests);
    setSentRequests(r.sent);
  }
  useEffect(() => {
    let cancelled = false;
    void api.friendRequests(token).then((r) => {
      if (!cancelled) {
        setRequests(r.requests);
        setSentRequests(r.sent);
      }
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token]);

  // 날씨 지도에서 가운데 나를 눌렀을 때 나의 최근 7일 날씨
  useEffect(() => {
    if (!weatherMe || !user?.number) return;
    let cancelled = false;
    void api.friendWeek(token, user.number).then((r) => {
      if (!cancelled) setMyWeek(r.days);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token, weatherMe, user?.number]);

  // 날씨 지도에서 고른 친구의 최근 7일 날씨
  useEffect(() => {
    if (!weatherFriend) return;
    let cancelled = false;
    void api
      .friendWeek(token, weatherFriend)
      .then((r) => {
        if (!cancelled) setWeek(r.days);
      })
      .catch(() => {
        if (!cancelled) setWeek([]);
      });
    return () => {
      cancelled = true;
    };
  }, [token, weatherFriend]);

  // 새로 온 메시지를 실시간으로 받아 LCD에 띄운다 (1분 뒤 사라짐)
  useEffect(() => {
    const close = connectInbox(token, (m) => {
      if (m.kind === "song") {
        setNotice(`♪ ${m.from}: ${songLabel(m.body)}`);
      } else {
        setNotice(`✉ ${m.from}: ${m.body}`);
      }
      setInbox((prev) => [m, ...prev.filter((x) => x.id !== m.id)]);
      setTimeout(() => setNotice(null), 60000);
    });
    return close;
  }, [token]);

  // 좋아하는 가수: 추가/삭제 때마다 서버에 전체 목록을 저장한다 (최대 5명)
  async function saveArtists(next: string[]) {
    const r = await api.setArtists(token, next);
    setArtists(r.artists);
    const t = await api.today(token);
    setPick(t.pick);
  }
  async function addArtist() {
    const name = artistInput.trim();
    if (!name) return;
    if (artists.includes(name)) {
      setArtistInput("");
      return;
    }
    if (artists.length >= 5) {
      Alert.alert("가수는 최대 5명까지 등록할 수 있어요");
      return;
    }
    await run(async () => {
      await saveArtists([...artists, name]);
      setArtistInput("");
    });
  }
  async function removeArtist(name: string) {
    await run(async () => {
      setHoverArtist(null);
      await saveArtists(artists.filter((a) => a !== name));
    });
  }

  // 내 날씨 참견하기: 나 자신에게 쓴 짧은 말(12자 이내)을 보낸다
  async function sendNote() {
    const text = myNote.trim();
    if (!user?.number || !text) return;
    await api.sendText(token, user.number, text);
    setMyNote("");
    setSentFlash(true);
    setTimeout(() => setSentFlash(false), 1600);
  }

  // 날씨 탭에서 친구에게 짧은 안부를 바로 보낸다
  async function sendQuick(to: string, body: string) {
    await api.sendText(token, to, body);
    setSentFlash(true);
    setTimeout(() => setSentFlash(false), 1600);
  }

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
  // 친구별로 가장 최근 연락 한 줄만 (inbox는 최신순)
  const selectedFriend = forecast.find((f) => f.number === weatherFriend) ?? null;
  const selectedNumber = selectedFriend?.number ?? null;
  const selectedIndex = forecast.findIndex((f) => f.number === weatherFriend);
  const selectedPos = selectedFriend && selectedIndex >= 0 ? mapPosition(selectedFriend, selectedIndex, forecast.length, Math.min(Dimensions.get("window").width - 80, 340), Math.max(1, ...forecast.map((x) => x.count7))) : null;
  const mapSize = Math.min(Dimensions.get("window").width - 80, 340);
  const maxCount = Math.max(1, ...forecast.map((x) => x.count7));
  const friendSongs = inbox.filter((m) => m.kind === "song").map((m) => ({ id: m.id, from: m.from, ...parseSong(m.body) }));
  const BUBBLE_W = 250;
  const meBubbleLeft = Math.max(0, Math.min(mapSize / 2 - BUBBLE_W / 2, mapSize - BUBBLE_W));
  const bubbleLeft = selectedPos ? Math.max(0, Math.min(selectedPos.x - BUBBLE_W / 2, mapSize - BUBBLE_W)) : 0;
  const latestByFriend = inbox.filter((m, i, arr) => arr.findIndex((x) => x.from === m.from) === i);
  const todayCode = PAGER_CODES[dayIndex % PAGER_CODES.length];
  const middleItems = [
    { label: "오늘의 연락", main: stats && stats.received > 0 ? `${stats.received}건 도착` : "아직 조용해요" },
    {
      label: "최근 연락",
      main: latest
        ? `${latest.from}: ${latest.kind === "song" ? `♪ ${songLabel(latest.body)}` : latest.body}`
        : "아직 없어요",
    },
    { label: "오늘의 기분", main: mood ? `${MOOD_EMOJI[mood] ?? ""} ${mood}입니다!` : "날씨를 선택해주세요" },
    { label: "오늘의 코드", main: `${todayCode.code} ${todayCode.meaning}` },
  ];
  const middle = middleItems[infoSlide % middleItems.length];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: skin.page }} contentContainerStyle={[styles.page, { backgroundColor: skin.page }, styles.pageWidth]}>
      <Device skin={skin} number={user?.number ?? ""} line={line} middle={middle} onMiddlePress={() => setTab("weather")} tab={tab} onTab={setTab} />

      {tab === "friends" && (
        <View style={[styles.card, { backgroundColor: skin.card }]}>
          {requests.length > 0 && (
            <>
              <Text style={[styles.label, { color: skin.muted }]}>친구 요청</Text>
              {requests.map((r) => (
                <View key={r.number} style={styles.requestRow}>
                  <Text style={[styles.friendNumber, { color: skin.text }]} numberOfLines={1}>{r.number}</Text>
                  <View style={styles.requestButtons}>
                    <Pressable
                      style={[styles.smallButton, { backgroundColor: skin.accent }, busy && styles.disabled]}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={`${r.number} 친구 요청 수락`}
                      onPress={() =>
                        run(async () => {
                          await api.respondFriendRequest(token, r.number, true);
                          const f = await api.friends(token);
                          setFriends(f.friends);
                          await loadRequests();
                        })
                      }
                    >
                      <Text style={[styles.smallButtonText, { color: skin.onAccent }]}>수락</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.smallButton, { backgroundColor: skin.card, borderWidth: 1, borderColor: skin.bodyBorder }, busy && styles.disabled]}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={`${r.number} 친구 요청 거절`}
                      onPress={() =>
                        run(async () => {
                          await api.respondFriendRequest(token, r.number, false);
                          await loadRequests();
                        })
                      }
                    >
                      <Text style={[styles.smallButtonText, { color: skin.text }]}>거절</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </>
          )}

          {sentRequests.length > 0 && (
            <>
              <Text style={[styles.label, { color: skin.muted }]}>보낸 친구 요청</Text>
              {sentRequests.map((r) => (
                <View key={r.number} style={styles.requestRow}>
                  <Text style={[styles.friendNumber, { color: skin.text }]} numberOfLines={1}>{r.number}</Text>
                  <View style={styles.requestButtons}>
                    <Text style={{ fontFamily: FONT.semibold, color: skin.muted }}>요청 중</Text>
                    <Pressable
                      style={[styles.miniButton, { backgroundColor: skin.card, borderWidth: 1, borderColor: skin.bodyBorder }, busy && styles.disabled]}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={`${r.number} 보낸 친구 요청 취소`}
                      onPress={() =>
                        run(async () => {
                          await api.cancelFriendRequest(token, r.number);
                          await loadRequests();
                        })
                      }
                    >
                      <Text style={[styles.miniButtonText, { color: skin.text }]}>취소</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </>
          )}

          <Text style={[styles.label, { color: skin.muted }]}>받은 연락</Text>
          {latestByFriend.length === 0 && <Text style={[styles.muted, { color: skin.muted }]}>아직 받은 연락이 없어요.</Text>}
          {latestByFriend.slice(0, 10).map((m) => (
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
                  const res = await api.addFriend(token, friendInput);
                  setFriendInput("");
                  const f = await api.friends(token);
                  setFriends(f.friends);
                  Alert.alert(res.status === "friends" ? "친구가 됐어요" : "친구 요청을 보냈어요", res.status === "friends" ? `${res.friend.number}님과 친구가 됐어요` : `${res.friend.number}님이 수락하면 친구가 돼요`);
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
          <Text style={[styles.label, { color: skin.muted }]}>친구들의 추천곡</Text>
          <SongCarousel items={friendSongs} skin={skin} />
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

          <Text style={[styles.label, { color: skin.muted }]}>좋아하는 가수 (최대 5명)</Text>
          <View style={styles.balloonRow}>
            {artists.map((name) => {
              const showX = Platform.OS !== "web" || hoverArtist === name;
              return (
                <Pressable
                  key={name}
                  onHoverIn={() => setHoverArtist(name)}
                  onHoverOut={() => setHoverArtist(null)}
                  style={[styles.balloon, { backgroundColor: skin.accent }]}
                  accessibilityLabel={`${name} 가수`}
                >
                  <Text style={[styles.balloonText, { color: skin.onAccent }]}>{name}</Text>
                  {showX && (
                    <Pressable
                      onPress={() => void removeArtist(name)}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={`${name} 삭제`}
                      style={styles.balloonX}
                    >
                      <Text style={styles.balloonXText}>✕</Text>
                    </Pressable>
                  )}
                </Pressable>
              );
            })}
          </View>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.flex]}
              placeholder="예: IU, Radiohead…"
              accessibilityLabel="좋아하는 가수"
              value={artistInput}
              onChangeText={setArtistInput}
              onSubmitEditing={() => void addArtist()}
              returnKeyType="done"
            />
            <Pressable
              style={[styles.smallButton, { backgroundColor: skin.accent }, busy && styles.disabled]}
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ busy }}
              onPress={() => void addArtist()}
            >
              <Text style={[styles.smallButtonText, { color: skin.onAccent }]}>추가</Text>
            </Pressable>
          </View>
        </View>
      )}

      {tab === "weather" && (
        <>
          <View style={[styles.card, { backgroundColor: skin.card }]}>
            <Text style={[styles.label, { color: skin.muted }]}>오늘의 날씨</Text>
            <View style={styles.todayRow}>
              <Ionicons name={weatherIcon(mood ?? "")} size={44} color={mood ? weatherColor(mood) : skin.muted} />
              <Text style={[styles.todayText, { color: skin.text }]}>{mood ? `${mood}입니다!` : "아직 고르지 않았어요"}</Text>
            </View>
            <Text style={[styles.muted, { color: skin.muted }]}>아래에서 고르면 친구들의 날씨 지도에 보여요.</Text>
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
          </View>

          <View style={[styles.card, { backgroundColor: skin.card }]}>
            <Text style={[styles.label, { color: skin.muted }]}>날씨 지도</Text>
            <Text style={[styles.muted, { color: skin.muted }]}>주변의 날씨 둘러보아요.</Text>
            {forecast.length === 0 ? (
              <Text style={[styles.muted, { color: skin.muted }]}>아직 친구가 없어요.</Text>
            ) : (
              <View style={{ width: mapSize, height: mapSize, alignSelf: "center" }}>
                <View style={[styles.mapPanel, { width: mapSize, height: mapSize }]}>
                  {[0.33, 0.66, 1].map((f) => (
                    <View
                      key={f}
                      style={[
                        styles.mapRing,
                        { width: mapSize * f, height: mapSize * f, borderRadius: (mapSize * f) / 2, left: (mapSize * (1 - f)) / 2, top: (mapSize * (1 - f)) / 2 },
                      ]}
                    />
                  ))}
                  <Pressable
                    onPress={() => {
                      setWeatherMe((v) => !v);
                      setWeatherFriend(null);
                    }}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="나의 최근 7일 날씨 보기"
                    style={[styles.mapMe, { left: mapSize / 2 - 6, top: mapSize / 2 - 6 }, weatherMe && { borderWidth: 3 }]}
                  />
                  <Text style={[styles.mapMeLabel, { left: mapSize / 2 - 20, top: mapSize / 2 + 8 }]}>나</Text>
                  {forecast.map((f, i) => {
                    const pos = mapPosition(f, i, forecast.length, mapSize, maxCount);
                    const word = f.weather;
                    const picked = selectedNumber === f.number;
                    return (
                      <Pressable key={f.number} onPress={() => {
                        setWeatherMe(false);
                        setWeatherFriend((prev) => (prev === f.number ? null : f.number));
                      }} accessibilityRole="button" accessibilityLabel={`${f.number} 최근 7일 날씨 보기`} style={[styles.mapPin, { left: pos.x - 24, top: pos.y - 24 }]}>
                        <View style={[styles.mapBadge, picked && { borderColor: "#A3CA28", borderWidth: 4 }]}>
                          <Ionicons name={weatherIcon(word ?? "")} size={24} color={word ? weatherColor(word) : "#8E8E93"} />
                        </View>
                        <Text style={styles.mapPinLabel} numberOfLines={1}>{f.number}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                {weatherMe && (
                  <View style={[styles.mapBubbleWrap, { top: mapSize / 2 + 26, left: meBubbleLeft }]}>
                    <PopBubble key="me" plain tailX={mapSize / 2 - meBubbleLeft} tailUp>
                      <View style={styles.bubbleInner}>
                        <Text style={styles.bubbleTitle}>나의 최근 7일</Text>
                        <View style={styles.weekRow}>
                          {myWeek.map((d) => (
                            <View key={d.date} style={styles.weekDay}>
                              <Text style={styles.weekLabel}>{WEEK_LABEL[new Date(d.date + "T00:00:00Z").getUTCDay()]}</Text>
                              <Ionicons name={weatherIcon(d.mood ?? "")} size={18} color={d.mood ? weatherColor(d.mood) : "#B0B0B5"} />
                            </View>
                          ))}
                        </View>
                        <Text style={styles.bubbleSub}>내 날씨 참견하기</Text>
                        <Text style={styles.noteHint}>나에게 남기는 말이에요. 12자 이내로 적어요</Text>
                        <TextInput
                          style={styles.noteInput}
                          placeholder="예: 우산 챙겨!"
                          placeholderTextColor="#8E8E93"
                          accessibilityLabel="친구에게 보낼 말"
                          value={myNote}
                          onChangeText={setMyNote}
                          maxLength={12}
                        />
                        <Pressable
                          onPress={() => void run(() => sendNote())}
                          disabled={busy || myNote.trim().length === 0}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.noteSend,
                            pressed && styles.phrasePressed,
                            myNote.trim().length === 0 && styles.disabled,
                          ]}
                        >
                          <Text style={styles.noteSendText}>보내기</Text>
                        </Pressable>
                        {sentFlash && <Text style={styles.sentText}>전송되었습니다!</Text>}
                      </View>
                    </PopBubble>
                  </View>
                )}
                {selectedFriend && selectedPos && (
                  <View style={[styles.mapBubbleWrap, selectedPos.y > mapSize / 2 ? { bottom: mapSize - selectedPos.y + 26 } : { top: selectedPos.y + 26 }, { left: bubbleLeft }]}>
                    <PopBubble key={selectedFriend.number} plain tailX={selectedPos.x - bubbleLeft} tailUp={selectedPos.y <= mapSize / 2}>
                      <View style={styles.bubbleInner}>
                        <Text style={styles.bubbleTitle}>{selectedFriend.number}의 최근 7일</Text>
                        <View style={styles.weekRow}>
                          {week.map((d) => (
                            <View key={d.date} style={styles.weekDay}>
                              <Text style={styles.weekLabel}>{WEEK_LABEL[new Date(d.date + "T00:00:00Z").getUTCDay()]}</Text>
                              <Ionicons name={weatherIcon(d.mood ?? "")} size={18} color={d.mood ? weatherColor(d.mood) : "#B0B0B5"} />
                            </View>
                          ))}
                        </View>
                        <Text style={styles.bubbleSub}>날씨 참견하기</Text>
                        {MOOD_OPTIONS.map((m) => (
                          <Pressable
                            key={m}
                            onPress={() => void run(() => sendQuick(selectedFriend.number, MOOD_MESSAGES[m]))}
                            disabled={busy}
                            accessibilityRole="button"
                            style={({ pressed }) => [styles.phraseChip, pressed && styles.phrasePressed]}
                          >
                            <Ionicons name={weatherIcon(m)} size={15} color={weatherColor(m)} />
                            <Text style={styles.phraseText}>{MOOD_MESSAGES[m]}</Text>
                          </Pressable>
                        ))}
                        {sentFlash && <Text style={styles.sentText}>전송되었습니다!</Text>}
                      </View>
                    </PopBubble>
                  </View>
                )}
              </View>
            )}
          </View>
        </>
      )}


      {tab === "settings" && (
        <View style={[styles.card, { backgroundColor: skin.card }]}>
          <Text style={[styles.label, { color: skin.muted }]}>내 정보</Text>
          <View style={styles.infoRow}>
            <Text style={[styles.muted, { color: skin.muted }]}>이름</Text>
            <Text style={[styles.body, { color: skin.text }]}>{user?.name ?? "-"}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={[styles.muted, { color: skin.muted }]}>앱 버전</Text>
            <Text style={[styles.body, { color: skin.text }]}>{Constants.expoConfig?.version ?? "-"}</Text>
          </View>
          <Text style={[styles.muted, { color: skin.muted }]}>새 연락과 추천곡은 앱이 꺼져 있을 때 푸시 알림으로 와요.</Text>

          <Text style={[styles.label, { color: skin.muted }]}>내 번호</Text>
          <Text selectable style={[styles.myNumber, { color: skin.text }]} accessibilityLabel={`내 번호 ${user?.number ?? ""}`}>
            {user?.number ?? "-"}
          </Text>
          <Text style={[styles.label, { color: skin.muted }]}>beep 번호 바꾸기</Text>
          <Text style={[styles.muted, { color: skin.muted }]}>
            {user?.canChangeNumber === false ? "무료 변경을 이미 사용했어요. 추가 변경은 준비 중이에요." : "번호는 1회 무료로 바꿀 수 있어요."}
          </Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.flex]}
              placeholder="새 번호 입력…"
              accessibilityLabel="새 beep 번호"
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
  page: { padding: 16, paddingTop: 84, gap: 16 },
  myNumber: { fontFamily: FONT.bold, fontSize: 34, letterSpacing: 1 },
  // 웹·큰 화면에서도 기기가 너무 넓어지지 않도록 가운데 420pt 폭에 모은다
  requestRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingVertical: 4 },
  requestButtons: { flexDirection: "row", alignItems: "center", gap: 8 },
  // 취소처럼 작은 버튼: 글자 옆에 붙도록 크기를 줄였다
  miniButton: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, justifyContent: "center" },
  miniButtonText: { fontFamily: FONT.semibold, fontSize: 12 },
  infoRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 4 },
  pageWidth: { width: "100%", maxWidth: 420, alignSelf: "center" },
  loginTop: { justifyContent: "flex-start" },
  darkLayer: { backgroundColor: "#1C1C1E" },
  todayRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
  todayText: { fontFamily: FONT.bold, fontSize: 24 },
  mapPanel: { alignSelf: "center", borderRadius: 16, backgroundColor: "#EAF6FB", overflow: "hidden" },
  mapRing: { position: "absolute", borderWidth: 1, borderColor: "#B9DCEB", borderStyle: "dashed" },
  mapMe: { position: "absolute", width: 12, height: 12, borderRadius: 6, backgroundColor: "#A3CA28", borderWidth: 2, borderColor: "#111111" },
  mapMeLabel: { position: "absolute", width: 40, textAlign: "center", fontFamily: FONT.semibold, fontSize: 11, color: "#1D1D1F" },
  mapPin: { position: "absolute", width: 48, alignItems: "center", gap: 2 },
  mapBadge: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#1D1D1F" },
  weekRow: { flexDirection: "row", justifyContent: "space-between" },
  weekDay: { width: 28, alignItems: "center", gap: 3 },
  weekLabel: { fontFamily: FONT.regular, fontSize: 11, color: "#6E6E73" },
  mapBubbleWrap: { position: "absolute", width: 250 },
  bubbleInner: { gap: 8 },
  bubbleTitle: { fontFamily: FONT.bold, fontSize: 15, color: "#1D1D1F" },
  bubbleSub: { fontFamily: FONT.semibold, fontSize: 12, color: "#6E6E73", marginTop: 2 },
  phraseChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 12, backgroundColor: "#F2F2F7" },
  noteHint: { fontFamily: FONT.regular, fontSize: 11, color: "#6E6E73" },
  noteInput: { borderWidth: 1, borderColor: "#D2D2D7", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontFamily: FONT.regular, fontSize: 14, color: "#1D1D1F" },
  noteSend: { alignSelf: "flex-end", backgroundColor: "#A3CA28", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 6 },
  noteSendText: { fontFamily: FONT.bold, fontSize: 13, color: "#111111" },
  phrasePressed: { transform: [{ translateY: 3 }], backgroundColor: "#D8D8DE" },
  sentText: { fontFamily: FONT.bold, fontSize: 14, color: "#1D1D1F", textAlign: "center", marginTop: 2 },
  phraseText: { fontFamily: FONT.semibold, fontSize: 13, color: "#1D1D1F" },
  balloonRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingTop: 6 },
  balloon: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, position: "relative" },
  balloonText: { fontFamily: FONT.semibold, fontSize: 14 },
  balloonX: { position: "absolute", top: -7, right: -7, width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#1D1D1F" },
  balloonXText: { fontSize: 10, fontFamily: FONT.bold, color: "#1D1D1F" },
  mapPinLabel: { fontFamily: FONT.semibold, fontSize: 11, color: "#1D1D1F", maxWidth: 48 },
  afterLogo: { width: "100%", alignItems: "center", marginTop: 28 },
  // 브랜드 로고: 라임 네모 박스 + beep (브랜드 색 #A3CA28, 글자 검정)
  brandBox: { backgroundColor: "#A3CA28", borderRadius: 26, paddingHorizontal: 36, paddingVertical: 22, borderWidth: 4, borderColor: "#000", borderBottomWidth: 10 },
  // 픽셀 도트 로고: Galmuri11을 44px(11의 4배)로 키워 격자가 또렷하게 보이게 한다
  // 기기 LCD와 같은 글꼴(Galmuri11)·같은 글자 색(#1C1C1E). 기기 큰 글자(22px)의 정확히 2배라 격자가 맞는다
  // 굵은 픽셀 글꼴. 그림자 없이 글자 사이를 살짝 띄워 겹치지 않게 한다
  brandText: { fontFamily: FONT.pixelBold, fontSize: 44, lineHeight: 56, letterSpacing: 4, color: "#1C1C1E" },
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
  primaryButtonText: { color: "#FFFFFF", fontSize: 16, fontFamily: FONT.semibold },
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
