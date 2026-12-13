CREATE TABLE IF NOT EXISTS users (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN','OPERATOR','JUDGE')),
  active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS scoring_presets (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  rules JSONB NOT NULL,
  updated_by INT REFERENCES users,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO scoring_presets (name, rules)
VALUES ('Default', '{"rounds":3,"roundSeconds":120,"breakSeconds":60}')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS tournaments (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  venue TEXT,
  start_date DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS athletes (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name TEXT NOT NULL,
  team TEXT,
  division TEXT,
  weight_class TEXT,
  photo_url TEXT
);

CREATE TABLE IF NOT EXISTS matches (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tournament_id INT NOT NULL REFERENCES tournaments,
  match_number TEXT NOT NULL,
  red_athlete_id INT NOT NULL REFERENCES athletes,
  blue_athlete_id INT NOT NULL REFERENCES athletes,
  rules JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'READY' CHECK (status IN ('READY','RUNNING','PAUSED','BREAK','FINISHED')),
  current_round INT NOT NULL DEFAULT 1,
  remaining_ms INT NOT NULL,
  running_since TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  winner_corner TEXT CHECK (winner_corner IN ('RED','BLUE')),
  win_method TEXT,
  UNIQUE (tournament_id, match_number),
  CHECK (red_athlete_id <> blue_athlete_id)
);

CREATE TABLE IF NOT EXISTS match_judges (
  match_id INT NOT NULL REFERENCES matches,
  judge_id INT NOT NULL REFERENCES users,
  seat INT NOT NULL CHECK (seat BETWEEN 1 AND 3),
  PRIMARY KEY (match_id, judge_id),
  UNIQUE (match_id, seat)
);

CREATE TABLE IF NOT EXISTS scoring_events (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id INT NOT NULL REFERENCES matches,
  round_no INT NOT NULL,
  corner TEXT NOT NULL CHECK (corner IN ('RED','BLUE')),
  category TEXT NOT NULL CHECK (category IN ('SCORE','PENALTY')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','VALIDATED','REJECTED','UNRESOLVED','VOIDED')),
  decision TEXT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  closes_at TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS scoring_events_lookup
  ON scoring_events (match_id, round_no, corner, category, closes_at);

CREATE INDEX IF NOT EXISTS scoring_events_action_lookup
  ON scoring_events (match_id, round_no, corner, category, decision, closes_at);

CREATE TABLE IF NOT EXISTS judge_votes (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id INT NOT NULL REFERENCES scoring_events,
  judge_id INT NOT NULL REFERENCES users,
  decision TEXT NOT NULL,
  client_msg_id TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (event_id, judge_id),
  UNIQUE (judge_id, client_msg_id)
);

CREATE TABLE IF NOT EXISTS score_ledger (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id INT NOT NULL REFERENCES matches,
  event_id INT REFERENCES scoring_events,
  corner TEXT NOT NULL CHECK (corner IN ('RED','BLUE')),
  points INT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('AWARD','CORRECTION','OPERATOR_PENALTY')),
  created_by INT REFERENCES users,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS one_award_per_event
  ON score_ledger (event_id) WHERE reason = 'AWARD';

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id INT REFERENCES users,
  action TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
