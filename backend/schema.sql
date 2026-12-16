-- 사용자 (id = Google 계정의 고유 sub 값)
CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,
  beep_number TEXT NOT NULL UNIQUE,      -- 삐삐 번호 (소문자 영문/숫자)
  name        TEXT,
  push_token  TEXT,                      -- Expo 푸시 토큰
  is_admin    INTEGER NOT NULL DEFAULT 0, -- 1 = 관리자
  number_changes INTEGER NOT NULL DEFAULT 0, -- 번호 변경 횟수 (1회까지 무료)
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 친구 관계 (양방향으로 두 줄 저장)
CREATE TABLE IF NOT EXISTS friendships (
  user_id    TEXT NOT NULL,
  friend_id  TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, friend_id)
);

-- 친구 요청 (보낸 사람 → 받는 사람). 수락하면 friendships에 양방향으로 저장된다
CREATE TABLE IF NOT EXISTS friend_requests (
  from_id    TEXT NOT NULL,
  to_id      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (from_id, to_id)
);

-- 메시지 (kind: text = 짧은 글, song = 곡 추천 / body는 {"title","artist"} JSON)
CREATE TABLE IF NOT EXISTS messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id    TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('text', 'song')),
  body         TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages (recipient_id, id);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages (sender_id, id);

-- 사용자가 고른 좋아하는 가수 (추천 시드)
CREATE TABLE IF NOT EXISTS user_artists (
  user_id TEXT NOT NULL,
  artist  TEXT NOT NULL,
  PRIMARY KEY (user_id, artist)
);

-- Last.fm 유사 가수 응답 캐시 (API 호출 절약)
CREATE TABLE IF NOT EXISTS artist_similar (
  artist    TEXT PRIMARY KEY,            -- 소문자 가수명
  payload   TEXT NOT NULL,               -- [{"name","match"}] JSON
  cached_at TEXT NOT NULL
);

-- 유저별 하루 한 곡
CREATE TABLE IF NOT EXISTS daily_picks (
  user_id   TEXT NOT NULL,
  pick_date TEXT NOT NULL,               -- KST 기준 YYYY-MM-DD
  title     TEXT NOT NULL,
  artist    TEXT NOT NULL,
  url       TEXT,
  source    TEXT NOT NULL DEFAULT ('engine'),  -- engine: 추천 엔진, self: 유저가 직접 고른 곡
  PRIMARY KEY (user_id, pick_date)
);

-- 오늘의 기분 (유저별 하루 한 번 고름, KST 날짜 기준)
CREATE TABLE IF NOT EXISTS daily_moods (
  user_id   TEXT NOT NULL,
  mood_date TEXT NOT NULL,
  mood      TEXT NOT NULL,
  PRIMARY KEY (user_id, mood_date)
);
