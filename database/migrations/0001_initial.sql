BEGIN;

CREATE TABLE countries (
  code CHAR(2) PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE player_profiles (
  id TEXT PRIMARY KEY,
  display_name VARCHAR(40) NOT NULL,
  country_code CHAR(2) REFERENCES countries(code),
  locale VARCHAR(12) NOT NULL DEFAULT 'en',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  suspended_at TIMESTAMPTZ,
  CONSTRAINT display_name_length CHECK (char_length(trim(display_name)) BETWEEN 2 AND 40)
);

CREATE TABLE question_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES question_categories(id),
  current_version INTEGER NOT NULL DEFAULT 1,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  created_by TEXT NOT NULL REFERENCES player_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT question_status CHECK (status IN ('draft', 'in_review', 'approved', 'published', 'retired'))
);

CREATE TABLE question_versions (
  question_id UUID NOT NULL REFERENCES questions(id),
  version INTEGER NOT NULL,
  locale VARCHAR(12) NOT NULL DEFAULT 'en',
  difficulty SMALLINT NOT NULL,
  prompt TEXT NOT NULL,
  explanation TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_option_id VARCHAR(40) NOT NULL,
  source_title TEXT NOT NULL,
  source_url TEXT,
  license_note TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES player_profiles(id),
  reviewed_by TEXT REFERENCES player_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ,
  PRIMARY KEY (question_id, version),
  CONSTRAINT question_difficulty CHECK (difficulty BETWEEN 1 AND 5),
  CONSTRAINT question_options_array CHECK (jsonb_typeof(options) = 'array' AND jsonb_array_length(options) BETWEEN 2 AND 8),
  CONSTRAINT question_correct_option CHECK (options @> jsonb_build_array(jsonb_build_object('id', correct_option_id)))
);

ALTER TABLE questions
  ADD CONSTRAINT questions_current_version_fk
  FOREIGN KEY (id, current_version)
  REFERENCES question_versions(question_id, version)
  DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE quiz_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id TEXT NOT NULL REFERENCES player_profiles(id),
  mode VARCHAR(16) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active',
  country_code_snapshot CHAR(2) REFERENCES countries(code),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  total_points INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT quiz_mode CHECK (mode IN ('practice', 'ranked', 'multiplayer')),
  CONSTRAINT quiz_status CHECK (status IN ('active', 'completed', 'abandoned')),
  CONSTRAINT quiz_points_nonnegative CHECK (total_points >= 0)
);

CREATE TABLE quiz_session_questions (
  session_id UUID NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
  position SMALLINT NOT NULL,
  question_id UUID NOT NULL,
  question_version INTEGER NOT NULL,
  presented_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deadline_at TIMESTAMPTZ,
  PRIMARY KEY (session_id, position),
  UNIQUE (session_id, question_id),
  FOREIGN KEY (question_id, question_version)
    REFERENCES question_versions(question_id, version)
);

CREATE TABLE quiz_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  position SMALLINT NOT NULL,
  player_id TEXT NOT NULL REFERENCES player_profiles(id),
  selected_option_id VARCHAR(40),
  is_correct BOOLEAN NOT NULL,
  response_ms INTEGER NOT NULL,
  points_awarded INTEGER NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  idempotency_key UUID NOT NULL UNIQUE,
  FOREIGN KEY (session_id, position)
    REFERENCES quiz_session_questions(session_id, position),
  UNIQUE (session_id, position, player_id),
  CONSTRAINT answer_response_time CHECK (response_ms >= 0),
  CONSTRAINT answer_points CHECK (points_awarded >= 0)
);

CREATE TABLE scoring_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id TEXT NOT NULL REFERENCES player_profiles(id),
  session_id UUID NOT NULL REFERENCES quiz_sessions(id),
  country_code_snapshot CHAR(2) REFERENCES countries(code),
  event_type VARCHAR(20) NOT NULL,
  points_delta INTEGER NOT NULL,
  source_answer_id UUID REFERENCES quiz_answers(id),
  idempotency_key UUID NOT NULL UNIQUE,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT scoring_event_type CHECK (event_type IN ('answer_awarded', 'admin_adjustment', 'reversal')),
  CONSTRAINT scoring_source_answer_unique UNIQUE (source_answer_id)
);

CREATE TABLE leaderboard_daily (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  leaderboard_date DATE NOT NULL,
  scope VARCHAR(12) NOT NULL,
  subject_key VARCHAR(80) NOT NULL,
  country_code CHAR(2) REFERENCES countries(code),
  player_id TEXT REFERENCES player_profiles(id),
  points BIGINT NOT NULL DEFAULT 0,
  games_played INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT leaderboard_scope CHECK (scope IN ('global', 'country')),
  CONSTRAINT leaderboard_subject CHECK (
    (scope = 'global' AND player_id IS NOT NULL AND country_code IS NULL AND subject_key = player_id) OR
    (scope = 'country' AND country_code IS NOT NULL AND player_id IS NULL AND subject_key = country_code)
  ),
  CONSTRAINT leaderboard_points CHECK (points >= 0),
  CONSTRAINT leaderboard_games CHECK (games_played >= 0),
  CONSTRAINT leaderboard_entry_unique UNIQUE (leaderboard_date, scope, subject_key)
);

CREATE TABLE matchmaking_queue (
  player_id TEXT PRIMARY KEY REFERENCES player_profiles(id),
  region VARCHAR(24) NOT NULL,
  mode VARCHAR(16) NOT NULL,
  skill_rating INTEGER NOT NULL DEFAULT 1000,
  country_code CHAR(2) REFERENCES countries(code),
  queued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT matchmaking_mode CHECK (mode IN ('ranked', 'casual')),
  CONSTRAINT matchmaking_rating CHECK (skill_rating BETWEEN 0 AND 5000)
);

CREATE INDEX matchmaking_search_idx
  ON matchmaking_queue (region, mode, skill_rating, queued_at);

CREATE TABLE matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  region VARCHAR(24) NOT NULL,
  mode VARCHAR(16) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'ready',
  rules JSONB NOT NULL,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT match_mode CHECK (mode IN ('ranked', 'casual')),
  CONSTRAINT match_status CHECK (status IN ('ready', 'in_progress', 'completed', 'cancelled', 'expired'))
);

CREATE TABLE match_players (
  match_id UUID NOT NULL REFERENCES matches(id),
  player_id TEXT NOT NULL REFERENCES player_profiles(id),
  country_code_snapshot CHAR(2) REFERENCES countries(code),
  final_points INTEGER,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  disconnected_at TIMESTAMPTZ,
  PRIMARY KEY (match_id, player_id),
  CONSTRAINT match_player_points CHECK (final_points IS NULL OR final_points >= 0)
);

CREATE TABLE admin_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id TEXT NOT NULL REFERENCES player_profiles(id),
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id TEXT NOT NULL,
  before_state JSONB,
  after_state JSONB,
  request_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX scoring_events_player_time_idx ON scoring_events (player_id, occurred_at DESC);
CREATE INDEX scoring_events_country_time_idx ON scoring_events (country_code_snapshot, occurred_at DESC);
CREATE INDEX quiz_sessions_player_time_idx ON quiz_sessions (player_id, started_at DESC);
CREATE INDEX matches_status_time_idx ON matches (status, created_at DESC);
CREATE INDEX audit_entity_time_idx ON admin_audit_log (entity_type, entity_id, created_at DESC);

COMMIT;
