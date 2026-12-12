# System Blueprint: Martial Arts Electronic Scoring and Match Management System

**Full title:** Web-Based Martial Arts Electronic Scoring and Match Management System with Three-Judge Majority Validation

---

## 1. Overview

A real-time web platform for scoring and managing martial arts matches, inspired by the functionality of the KPNP Taekwondo Protector and Scoring System (PSS). The first target sport is Pencak Silat (tanding / sparring), and scoring rules are configurable for other martial arts.

| Interface                       | Device                       | Purpose                                                 |
| ------------------------------- | ---------------------------- | ------------------------------------------------------- |
| Admin dashboard                 | Desktop                      | Manage tournaments, athletes, matches, judges and rules |
| Scoreboard and operator console | Laptop, monitor or projector | Public display, plus timer and match control            |
| Judge scoring pad               | Mobile browser               | Submit scoring decisions                                |

**Core rule:** a score counts only when at least two assigned judges submit the same decision, for the same corner, within the same voting window.

### Objectives

1. Reduce manual score tallying.
2. Improve scoring consistency through majority validation.
3. Keep a transparent record of every judge's input.
4. Show validated scores on the scoreboard immediately.
5. Run on ordinary laptops and phones, with no special hardware.

### Scope

**Included:** tournament, athlete and match management, judge scoring, majority validation, timer and rounds, penalties, results and reports.

**Not included in version 1:** impact sensors, video review, automatic brackets.

---

## 2. Architecture

```mermaid
flowchart TB
    A[Admin dashboard] -->|REST API| S
    O[Operator console] <-->|Socket.IO| S
    J1[Judge 1 phone] <-->|Socket.IO| S
    J2[Judge 2 phone] <-->|Socket.IO| S
    J3[Judge 3 phone] <-->|Socket.IO| S
    S[Node.js server<br/>auth, voting engine, match clock] <--> D[(PostgreSQL)]
    S -->|validated data only| B[Public scoreboard]
```

**Principles**

- The server is the only authority for scores, time and match state.
- Clients send requests and display what the server returns.
- The public scoreboard never shows individual or pending votes during a match.
- Judges never see each other's votes while a voting window is open.

### Technology stack

| Layer          | Choice                                               |
| -------------- | ---------------------------------------------------- |
| Frontend       | React (Vite), React Router                           |
| Styling        | Tailwind CSS v4                                      |
| Backend        | Node.js, Express                                     |
| Real time      | Socket.IO                                            |
| Database       | PostgreSQL (`pg` driver)                             |
| Authentication | Password hashing with Argon2 or bcrypt, JWT sessions |
| Validation     | Zod                                                  |
| Testing        | Vitest, Playwright                                   |

---

## 3. Roles and Permissions

| Action                              | Admin | Operator | Judge | Public |
| ----------------------------------- | :---: | :------: | :---: | :----: |
| Manage users, tournaments, athletes |  ✅   |          |       |        |
| Create matches and assign judges    |  ✅   |          |       |        |
| Configure scoring rules             |  ✅   |          |       |        |
| Start, pause, end match             |  ✅   |    ✅    |       |        |
| Request score correction            |  ✅   |    ✅    |       |        |
| Submit votes (assigned match only)  |       |          |  ✅   |        |
| View scoreboard                     |  ✅   |    ✅    |  ✅   |   ✅   |

**Judge assignment rules**

- Minimum 2 and maximum 3 judges per match.
- The same judge cannot hold two seats in one match.
- With 3 judges, 2 must agree. With 2 judges, both must agree.
- The majority is based on **assigned** judges, not connected ones.
- Judges can be reassigned only before the match starts. A mid-match replacement requires a paused match, a reason and an audit entry.

---

## 4. Majority Validation (Core Feature)

### 4.1 How votes are grouped into events

Judges tap independently, so the server must decide which taps refer to the same action.

1. A vote arrives for a match, round, corner and category (`SCORE` or `PENALTY`).
2. The server looks for the oldest event with the same four values whose window is still open and which this judge has not voted on.
3. If one exists, the vote joins it. Otherwise the server creates a new event with a unique ID.
4. The window starts at the first vote and lasts `voting_window_ms` (default 3000, configurable).
5. An event stays joinable until its window closes, even after validation. This stops the third judge's tap from creating a stray new event.

**Known limitation:** if two actions by the same corner happen within one window and a judge misses the first, their tap for the second joins the first. Tune the window length during trials with real judges.

### 4.2 Decision rules

| Situation                                    | Result                         |
| -------------------------------------------- | ------------------------------ |
| 2 or 3 judges submit the same decision       | **Validated** at once          |
| 2 or 3 judges submit "No score"              | **Rejected**, no points        |
| Votes differ and a judge has not voted       | **Open**, wait for the window  |
| All judges voted, all differ                 | **Unresolved**                 |
| Window closes without a majority             | **Unresolved**                 |
| Same request sent again                      | Ignored (idempotent)           |
| Judge changes a vote while the event is open | Vote updated, old value logged |
| Vote arrives after the window closes         | Treated as a new event         |

Unresolved and rejected events never change the score.

### 4.3 Examples

| Judge 1  | Judge 2  | Judge 3  | Result                               |
| -------- | -------- | -------- | ------------------------------------ |
| 2        | 2        | No score | Validated: 2 points                  |
| 1        | 2        | 2        | Validated: 2 points                  |
| 3        | 3        | 3        | Validated: 3 points                  |
| 1        | 2        | 3        | Unresolved                           |
| No score | No score | 2        | Rejected                             |
| 2        | (none)   | (none)   | Unresolved after window              |
| Red 2    | Blue 2   | (none)   | Two separate events, both unresolved |

Silence means a judge abstained. "No score" is an explicit vote.

A vote compares the **action code** (for example `KICK`), not only the point value, so two actions worth the same points are not treated as agreement.

### 4.4 Event lifecycle

```mermaid
stateDiagram-v2
    [*] --> OPEN: first vote
    OPEN --> VALIDATED: majority on an action
    OPEN --> REJECTED: majority on No score
    OPEN --> UNRESOLVED: window closed or all votes differ
    VALIDATED --> VOIDED: authorised correction
```

---

## 5. Scoring Configuration

Each match stores a **copy** of its rules, so later edits never change past results.

```json
{
  "name": "Pencak Silat (sample preset)",
  "rounds": 3,
  "roundSeconds": 120,
  "breakSeconds": 60,
  "votingWindowMs": 3000,
  "scoreActions": [
    { "code": "PUNCH", "label": "Punch", "points": 1 },
    { "code": "KICK", "label": "Kick", "points": 2 },
    { "code": "TAKEDOWN", "label": "Takedown", "points": 3 }
  ],
  "penaltyActions": [
    { "code": "WARNING_1", "label": "Warning 1", "points": -1 },
    { "code": "WARNING_2", "label": "Warning 2", "points": -2 }
  ],
  "penaltySource": "JUDGES"
}
```

> These values are placeholders. Verify them against the current official rulebook your competition follows before use.

`penaltySource` can be `JUDGES` (majority vote) or `OPERATOR` (entered on the console on the referee's call).

---

## 6. Screens and UI

### 6.1 Routes

| Route                  | Screen                  | Access          |
| ---------------------- | ----------------------- | --------------- |
| `/login`               | Login                   | Everyone        |
| `/admin`               | Dashboard               | Admin           |
| `/admin/tournaments`   | Tournaments             | Admin           |
| `/admin/athletes`      | Athletes                | Admin           |
| `/admin/judges`        | Judges and users        | Admin           |
| `/admin/matches`       | Matches and assignments | Admin           |
| `/admin/rules`         | Scoring presets         | Admin           |
| `/admin/reports`       | History and reports     | Admin           |
| `/control/:matchId`    | Operator console        | Operator, Admin |
| `/scoreboard/:matchId` | Public scoreboard       | Read-only link  |
| `/judge`               | Judge pad               | Judge           |

### 6.2 Design tokens

| Token         | Value     | Use                       |
| ------------- | --------- | ------------------------- |
| `corner-red`  | `#C8102E` | Red corner                |
| `corner-blue` | `#0047AB` | Blue corner               |
| `arena`       | `#101418` | Scoreboard background     |
| `chalk`       | `#FFFFFF` | Text on dark              |
| `signal`      | `#FFC400` | Timer warnings and alerts |

- Scores are the largest element on the scoreboard and use tabular numerals.
- Corners are labelled in text as well as colour.
- Judge buttons are at least 64 px tall, in fixed positions, usable without looking closely.

```css
/* src/index.css */
@import "tailwindcss";

@theme {
  --color-corner-red: #c8102e;
  --color-corner-blue: #0047ab;
  --color-arena: #101418;
  --color-chalk: #ffffff;
  --color-signal: #ffc400;
}
```

### 6.3 Wireframes

```text
SCOREBOARD (laptop)
+------------------------------------------------------+
| Match 001          Round 1 of 3          Connected   |
+------------------+----------------+------------------+
| RED              |     01:35      |             BLUE |
| Athlete A        |    Running     |        Athlete B |
|       12         |                |        10        |
| Penalties: 1     |                |     Penalties: 0 |
+------------------+----------------+------------------+
| Latest validated: Red, Kick +2 (2 of 3)              |
+------------------------------------------------------+

JUDGE PAD (phone, portrait)
+---------------------------+
| Judge 1        Connected  |
| Round 1            01:35  |
+-------------+-------------+
|     RED     |    BLUE     |
|  Punch  1   |  Punch  1   |
|  Kick   2   |  Kick   2   |
|  Takedown 3 |  Takedown 3 |
|  No score   |  No score   |
+-------------+-------------+
| Last: Red Kick, received  |
+---------------------------+
```

The two-column pad puts corner and action into **one tap**, which is faster than selecting a corner and then a value.

---

## 7. React Implementation

### 7.1 Folder structure

```text
martial-scoring/
├── client/
│   └── src/
│       ├── app/            # router, providers, route guards
│       ├── features/
│       │   ├── auth/
│       │   ├── admin/
│       │   ├── scoreboard/
│       │   ├── control/
│       │   └── judge/
│       ├── components/     # Button, Modal, Table, StatusBadge
│       ├── hooks/          # useMatchSocket, useMatchClock
│       └── index.css
├── server/
│   └── src/
│       ├── routes/         # REST endpoints
│       ├── sockets/        # event handlers
│       ├── services/       # voteService, clockService, resultService
│       ├── domain/         # pure voting engine
│       └── db/             # pool, migrations, seeds
└── shared/                 # event names, Zod schemas
```

### 7.2 Socket hook

```jsx
// client/src/hooks/useMatchSocket.js
import { useEffect, useState } from "react";
import { io } from "socket.io-client";

export function useMatchSocket(matchId, token) {
  const [socket, setSocket] = useState(null);
  const [state, setState] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = io(import.meta.env.VITE_API_URL, { auth: { token } });

    s.on("connect", () => {
      setConnected(true);
      s.emit("match:join", { matchId }); // server replies with a full snapshot
    });
    s.on("disconnect", () => setConnected(false));
    s.on("match:state", (next) =>
      setState({ ...next, receivedAt: performance.now() }),
    );

    setSocket(s);
    return () => s.disconnect();
  }, [matchId, token]);

  return { socket, state, connected };
}
```

### 7.3 Match clock hook

```jsx
// client/src/hooks/useMatchClock.js
import { useEffect, useState } from "react";

export function useMatchClock(state) {
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(id);
  }, []);

  if (!state) return "--:--";

  const elapsed =
    state.status === "RUNNING" ? Math.max(0, now - state.receivedAt) : 0;
  const total = Math.ceil(Math.max(0, state.remainingMs - elapsed) / 1000);
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}
```

### 7.4 Scoreboard

```jsx
// client/src/features/scoreboard/Scoreboard.jsx
import { useParams } from "react-router-dom";
import { useMatchSocket } from "../../hooks/useMatchSocket";
import { useMatchClock } from "../../hooks/useMatchClock";

function Corner({ side, athlete, score, penalties }) {
  const bg = side === "RED" ? "bg-corner-red" : "bg-corner-blue";
  return (
    <section className={`${bg} flex flex-col items-center justify-center p-6`}>
      <h2 className="text-2xl font-bold">{side === "RED" ? "Red" : "Blue"}</h2>
      <p className="text-4xl">{athlete}</p>
      <p className="text-[22vw] leading-none font-black tabular-nums">
        {score}
      </p>
      <p className="text-2xl">Penalties: {penalties}</p>
    </section>
  );
}

export default function Scoreboard() {
  const { matchId } = useParams();
  const token = new URLSearchParams(window.location.search).get("key");
  const { state, connected } = useMatchSocket(matchId, token);
  const clock = useMatchClock(state);

  if (!state) return <p className="p-8">Connecting to the match…</p>;

  return (
    <main className="grid h-dvh grid-rows-[auto_1fr_auto] bg-arena text-chalk">
      <header className="flex justify-between px-6 py-3 text-xl">
        <span>Match {state.matchNumber}</span>
        <span>
          Round {state.round} of {state.totalRounds}
        </span>
        <span className={connected ? "" : "text-signal"}>
          {connected ? "Connected" : "Reconnecting…"}
        </span>
      </header>

      <div className="grid min-h-0 grid-cols-[1fr_auto_1fr]">
        <Corner side="RED" {...state.red} />
        <div className="flex flex-col items-center justify-center px-6">
          <p className="text-[9vw] font-bold tabular-nums">{clock}</p>
          <p className="text-2xl">{state.status}</p>
        </div>
        <Corner side="BLUE" {...state.blue} />
      </div>

      <footer className="flex gap-8 px-6 py-3 text-xl">
        {state.recentEvents.map((e) => (
          <span key={e.id}>
            {e.corner}: {e.label} ({e.votes} of {e.judgeCount})
          </span>
        ))}
      </footer>
    </main>
  );
}
```

### 7.5 Judge pad

```jsx
// client/src/features/judge/JudgePad.jsx
import { useState } from "react";
import { useMatchSocket } from "../../hooks/useMatchSocket";
import { useMatchClock } from "../../hooks/useMatchClock";

// Works on plain HTTP too, unlike crypto.randomUUID()
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function JudgePad({ matchId, token }) {
  const { socket, state, connected } = useMatchSocket(matchId, token);
  const clock = useMatchClock(state);
  const [message, setMessage] = useState("Ready");

  function vote(corner, action) {
    // Never queue votes while offline: they would arrive too late
    if (!socket?.connected) {
      setMessage("Not sent. You are offline.");
      return;
    }
    navigator.vibrate?.(40);
    setMessage("Sending…");

    const payload = {
      matchId,
      corner,
      category: "SCORE",
      decision: action.code,
      clientMsgId: newId(),
    };

    socket.timeout(2000).emit("judge:vote", payload, (err, res) => {
      if (err) setMessage("Not confirmed. Check your connection.");
      else if (!res.ok) setMessage(res.message);
      else setMessage(`${corner} ${action.label}: received`);
    });
  }

  if (!state) return <p className="p-6">Connecting to the match…</p>;

  const actions = [
    ...state.rules.scoreActions,
    { code: "NO_SCORE", label: "No score" },
  ];
  const canVote = connected && state.status === "RUNNING";

  return (
    <main className="flex h-dvh touch-manipulation select-none flex-col gap-2 bg-arena p-2 text-chalk">
      <header className="flex justify-between text-lg">
        <span>{connected ? "Connected" : "Offline"}</span>
        <span>Round {state.round}</span>
        <span className="tabular-nums">{clock}</span>
      </header>

      <div className="grid flex-1 grid-cols-2 gap-3">
        {["RED", "BLUE"].map((corner) => (
          <div key={corner} className="flex flex-col gap-2">
            <h2 className="text-center text-xl font-bold">{corner}</h2>
            {actions.map((a) => (
              <button
                key={a.code}
                disabled={!canVote}
                onClick={() => vote(corner, a)}
                className={`min-h-16 flex-1 rounded-lg text-2xl font-bold active:brightness-150 disabled:opacity-40 ${
                  corner === "RED" ? "bg-corner-red" : "bg-corner-blue"
                }`}
              >
                {a.label}
                {a.points ? ` ${a.points}` : ""}
              </button>
            ))}
          </div>
        ))}
      </div>

      <p role="status" className="py-2 text-center text-lg">
        {message}
      </p>
    </main>
  );
}
```

Penalty buttons, vote correction and the wake lock are added in Phase 3.

---

## 8. Backend Implementation

### 8.1 Pure voting engine

```js
// server/src/domain/validate.js
export function evaluateVotes(votes, assignedCount) {
  const required = Math.floor(assignedCount / 2) + 1;

  const counts = new Map();
  for (const v of votes) {
    counts.set(v.decision, (counts.get(v.decision) ?? 0) + 1);
  }

  for (const [decision, count] of counts) {
    if (count >= required) {
      return {
        status: decision === "NO_SCORE" ? "REJECTED" : "VALIDATED",
        decision,
        count,
      };
    }
  }

  if (votes.length >= assignedCount) {
    return { status: "UNRESOLVED", decision: null };
  }
  return { status: "OPEN", decision: null };
}
```

### 8.2 Vote service (transactional)

The match row is locked so that simultaneous votes are processed one at a time.

```js
// server/src/services/voteService.js
import { evaluateVotes } from "../domain/validate.js";

export class VoteError extends Error {}

export async function submitVote(pool, input) {
  const { matchId, judgeId, corner, category, decision, clientMsgId } = input;
  const db = await pool.connect();

  try {
    await db.query("BEGIN");

    const match = (
      await db.query("SELECT * FROM matches WHERE id = $1 FOR UPDATE", [
        matchId,
      ])
    ).rows[0];
    if (!match) throw new VoteError("Match not found");

    const judges = (
      await db.query("SELECT judge_id FROM match_judges WHERE match_id = $1", [
        matchId,
      ])
    ).rows;
    if (!judges.some((j) => j.judge_id === judgeId)) {
      throw new VoteError("You are not assigned to this match");
    }

    const resent = (
      await db.query(
        "SELECT event_id FROM judge_votes WHERE judge_id = $1 AND client_msg_id = $2",
        [judgeId, clientMsgId],
      )
    ).rows[0];
    if (resent) {
      await db.query("COMMIT");
      return { eventId: resent.event_id, duplicate: true };
    }

    const actions =
      category === "PENALTY"
        ? match.rules.penaltyActions
        : match.rules.scoreActions;
    const action = actions.find((a) => a.code === decision);
    if (!action && decision !== "NO_SCORE") {
      throw new VoteError("Unknown action");
    }

    let event = (
      await db.query(
        `SELECT * FROM scoring_events e
        WHERE match_id = $1 AND round_no = $2 AND corner = $3
          AND category = $4 AND status <> 'VOIDED'
          AND closes_at > clock_timestamp()
          AND NOT EXISTS (SELECT 1 FROM judge_votes v
                           WHERE v.event_id = e.id AND v.judge_id = $5)
        ORDER BY opened_at
        LIMIT 1`,
        [matchId, match.current_round, corner, category, judgeId],
      )
    ).rows[0];

    let isNew = false;
    if (!event) {
      if (match.status !== "RUNNING") {
        throw new VoteError("The match is not running");
      }
      event = (
        await db.query(
          `INSERT INTO scoring_events
           (match_id, round_no, corner, category, closes_at)
         VALUES ($1, $2, $3, $4,
                 clock_timestamp() + $5 * interval '1 millisecond')
         RETURNING *`,
          [
            matchId,
            match.current_round,
            corner,
            category,
            match.rules.votingWindowMs,
          ],
        )
      ).rows[0];
      isNew = true;
    }

    await db.query(
      `INSERT INTO judge_votes (event_id, judge_id, decision, client_msg_id)
       VALUES ($1, $2, $3, $4)`,
      [event.id, judgeId, decision, clientMsgId],
    );

    let result = { status: event.status };
    if (event.status === "OPEN") {
      const votes = (
        await db.query("SELECT decision FROM judge_votes WHERE event_id = $1", [
          event.id,
        ])
      ).rows;
      result = evaluateVotes(votes, judges.length);

      if (result.status !== "OPEN") {
        await db.query(
          `UPDATE scoring_events
              SET status = $2, decision = $3, resolved_at = clock_timestamp()
            WHERE id = $1`,
          [event.id, result.status, result.decision],
        );
      }
      if (result.status === "VALIDATED") {
        const winner = actions.find((a) => a.code === result.decision);
        await db.query(
          `INSERT INTO score_ledger (match_id, event_id, corner, points, reason)
           VALUES ($1, $2, $3, $4, 'AWARD')`,
          [matchId, event.id, corner, winner.points],
        );
      }
    }

    await db.query("COMMIT");
    return { eventId: event.id, isNew, status: result.status };
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  } finally {
    db.release();
  }
}

export async function closeEvent(pool, eventId) {
  await pool.query(
    `UPDATE scoring_events
        SET status = 'UNRESOLVED', resolved_at = clock_timestamp()
      WHERE id = $1 AND status = 'OPEN'`,
    [eventId],
  );
}
```

### 8.3 Socket handler

```js
// server/src/sockets/judge.js
import { submitVote, closeEvent, VoteError } from "../services/voteService.js";
import { voteSchema } from "../../../shared/schemas.js";
import { buildSnapshot } from "../services/snapshot.js";

export function registerJudgeHandlers(io, socket, pool) {
  socket.on("judge:vote", async (payload, ack) => {
    if (typeof ack !== "function") return;

    const parsed = voteSchema.safeParse(payload);
    if (socket.data.role !== "JUDGE" || !parsed.success) {
      return ack({ ok: false, message: "Vote not accepted" });
    }

    try {
      // judgeId comes from the session, never from the payload
      const res = await submitVote(pool, {
        ...parsed.data,
        judgeId: socket.data.userId,
      });
      ack({ ok: true });

      if (res.isNew) {
        const windowMs = await getWindowMs(pool, parsed.data.matchId);
        setTimeout(
          () => closeEvent(pool, res.eventId).catch(console.error),
          windowMs + 50,
        );
      }
      if (res.status === "VALIDATED") {
        const room = `match:${parsed.data.matchId}`;
        io.to(room).emit(
          "match:state",
          await buildSnapshot(pool, parsed.data.matchId),
        );
      }
    } catch (err) {
      if (!(err instanceof VoteError)) console.error(err);
      ack({
        ok: false,
        message: err instanceof VoteError ? err.message : "Server error",
      });
    }
  });
}

async function getWindowMs(pool, matchId) {
  const { rows } = await pool.query(
    "SELECT rules->>'votingWindowMs' AS ms FROM matches WHERE id = $1",
    [matchId],
  );
  return Number(rows[0].ms);
}
```

On server start, mark any `OPEN` event past its `closes_at` as `UNRESOLVED`.

---

## 9. Database Schema

```mermaid
erDiagram
    TOURNAMENTS ||--o{ MATCHES : contains
    ATHLETES ||--o{ MATCHES : competes_in
    MATCHES ||--|{ MATCH_JUDGES : assigns
    USERS ||--o{ MATCH_JUDGES : serves_as
    MATCHES ||--o{ SCORING_EVENTS : generates
    SCORING_EVENTS ||--|{ JUDGE_VOTES : receives
    USERS ||--o{ JUDGE_VOTES : submits
    MATCHES ||--o{ SCORE_LEDGER : records
    USERS ||--o{ AUDIT_LOGS : performs
```

```sql
CREATE TABLE users (
  id            INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  full_name     TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('ADMIN','OPERATOR','JUDGE')),
  active        BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE tournaments (
  id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT NOT NULL,
  venue      TEXT,
  start_date DATE NOT NULL
);

CREATE TABLE athletes (
  id           INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name    TEXT NOT NULL,
  team         TEXT,
  division     TEXT,
  weight_class TEXT,
  photo_url    TEXT
);

CREATE TABLE matches (
  id              INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tournament_id   INT NOT NULL REFERENCES tournaments,
  match_number    TEXT NOT NULL,
  red_athlete_id  INT NOT NULL REFERENCES athletes,
  blue_athlete_id INT NOT NULL REFERENCES athletes,
  rules           JSONB NOT NULL,
  status          TEXT NOT NULL DEFAULT 'READY'
                  CHECK (status IN ('READY','RUNNING','PAUSED','BREAK','FINISHED')),
  current_round   INT NOT NULL DEFAULT 1,
  remaining_ms    INT NOT NULL,
  running_since   TIMESTAMPTZ,
  winner_corner   TEXT CHECK (winner_corner IN ('RED','BLUE')),
  win_method      TEXT,
  UNIQUE (tournament_id, match_number),
  CHECK (red_athlete_id <> blue_athlete_id)
);

-- Seats 1 to 3 enforce the three-judge maximum
CREATE TABLE match_judges (
  match_id INT NOT NULL REFERENCES matches,
  judge_id INT NOT NULL REFERENCES users,
  seat     INT NOT NULL CHECK (seat BETWEEN 1 AND 3),
  PRIMARY KEY (match_id, judge_id),
  UNIQUE (match_id, seat)
);

CREATE TABLE scoring_events (
  id          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id    INT NOT NULL REFERENCES matches,
  round_no    INT NOT NULL,
  corner      TEXT NOT NULL CHECK (corner IN ('RED','BLUE')),
  category    TEXT NOT NULL CHECK (category IN ('SCORE','PENALTY')),
  status      TEXT NOT NULL DEFAULT 'OPEN'
              CHECK (status IN ('OPEN','VALIDATED','REJECTED','UNRESOLVED','VOIDED')),
  decision    TEXT,
  opened_at   TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  closes_at   TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ
);
CREATE INDEX ON scoring_events (match_id, round_no, corner, category, closes_at);

CREATE TABLE judge_votes (
  id            INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id      INT NOT NULL REFERENCES scoring_events,
  judge_id      INT NOT NULL REFERENCES users,
  decision      TEXT NOT NULL,
  client_msg_id TEXT NOT NULL,
  received_at   TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (event_id, judge_id),
  UNIQUE (judge_id, client_msg_id)
);

-- Append-only. A score is the SUM of its rows.
CREATE TABLE score_ledger (
  id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id   INT NOT NULL REFERENCES matches,
  event_id   INT REFERENCES scoring_events,
  corner     TEXT NOT NULL CHECK (corner IN ('RED','BLUE')),
  points     INT NOT NULL,
  reason     TEXT NOT NULL CHECK (reason IN ('AWARD','CORRECTION','OPERATOR_PENALTY')),
  created_by INT REFERENCES users,
  note       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_award_per_event
  ON score_ledger (event_id) WHERE reason = 'AWARD';

CREATE TABLE audit_logs (
  id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    INT REFERENCES users,
  action     TEXT NOT NULL,
  details    JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 10. API and Real-Time Events

### 10.1 REST endpoints

| Method           | Endpoint                  | Purpose                                     |
| ---------------- | ------------------------- | ------------------------------------------- |
| POST             | `/api/auth/login`         | Sign in                                     |
| GET, POST, PATCH | `/api/users`              | Manage accounts                             |
| GET, POST, PATCH | `/api/tournaments`        | Manage tournaments                          |
| GET, POST, PATCH | `/api/athletes`           | Manage athletes                             |
| GET, POST, PATCH | `/api/matches`            | Manage matches                              |
| PUT              | `/api/matches/:id/judges` | Assign 2 or 3 judges                        |
| POST             | `/api/events/:id/void`    | Correct a validated score (reason required) |
| GET              | `/api/matches/:id/report` | Scores, votes and audit trail               |

Voiding an event sets it to `VOIDED` and adds a reversing `CORRECTION` row. Nothing is deleted.

### 10.2 Socket.IO events

| Event                                | Direction         | Purpose                                     |
| ------------------------------------ | ----------------- | ------------------------------------------- |
| `match:join`                         | Client → Server   | Join a match room                           |
| `match:state`                        | Server → Clients  | Full snapshot on join and after each change |
| `judge:vote`                         | Judge → Server    | Submit a vote (with acknowledgement)        |
| `judge:amend`                        | Judge → Server    | Change a vote while the event is open       |
| `control:start` / `pause` / `resume` | Operator → Server | Control the clock                           |
| `control:next-round`                 | Operator → Server | Advance the round                           |
| `control:finish`                     | Operator → Server | End the match and confirm result            |
| `presence:update`                    | Server → Operator | Which judges are connected                  |

The server checks the role and match assignment on **every** event, including `match:join`.

---

## 11. Match Workflow

1. Admin creates the tournament and registers athletes.
2. Admin creates a match, sets corners and rules, and assigns judges.
3. Judges sign in on their phones.
4. Operator confirms all devices are connected and runs a test vote.
5. Operator starts the round.
6. Judges vote; the server validates; the scoreboard updates.
7. At 0:00 the server stops new events. Open windows still finish.
8. Operator runs the break and starts the next round.
9. System proposes a result; an authorised official confirms it.
10. The match locks and the report is saved.

**Winner determination:** highest total is the default. Tie-breaks, disqualification, knockout and referee decisions follow the sport's rules, so the operator must be able to set the winner and method with a reason.

---

## 12. Security and Reliability

| Area            | Requirement                                                   |
| --------------- | ------------------------------------------------------------- |
| Authentication  | Hashed passwords, short-lived sessions, login rate limit      |
| Authorisation   | Role and assignment checks on the server                      |
| Sessions        | One active device per judge; a new login replaces the old one |
| Scoreboard link | Read-only key that cannot vote or control                     |
| Integrity       | Transactions, unique constraints, append-only ledger          |
| Reconnection    | Client rejoins and receives a full snapshot                   |
| Offline votes   | Not queued; the judge is told the vote was not sent           |
| Backup          | Database backup before and after each competition day         |

### Recommended venue setup

Run the server and database **on a local laptop** connected to a dedicated router. Phones join that Wi-Fi, so the competition does not depend on internet access.

- Give the server laptop a fixed local IP address.
- Use HTTPS with a locally trusted certificate, installed on the judge phones.
- Use a private, password-protected network for officials only.
- Keep the laptop and router on backup power.
- Run a single server process, because voting timers live in memory.

---

## 13. Testing

```js
// server/src/domain/validate.test.js
import { describe, it, expect } from "vitest";
import { evaluateVotes } from "./validate.js";

const run = (decisions, judges = 3) =>
  evaluateVotes(
    decisions.map((decision) => ({ decision })),
    judges,
  ).status;

describe("evaluateVotes", () => {
  it("validates 2 of 3", () =>
    expect(run(["KICK", "KICK", "NO_SCORE"])).toBe("VALIDATED"));
  it("rejects a No score majority", () =>
    expect(run(["NO_SCORE", "NO_SCORE", "KICK"])).toBe("REJECTED"));
  it("leaves three different votes unresolved", () =>
    expect(run(["PUNCH", "KICK", "TAKEDOWN"])).toBe("UNRESOLVED"));
  it("waits for more votes", () => expect(run(["KICK"])).toBe("OPEN"));
  it("needs both judges when two are assigned", () =>
    expect(run(["KICK", "PUNCH"], 2)).toBe("UNRESOLVED"));
});
```

| Integration test                      | Expected result                               |
| ------------------------------------- | --------------------------------------------- |
| Three votes arrive at the same moment | One event, points added once                  |
| Same message sent twice               | One vote stored                               |
| One judge disconnects                 | The other two can still validate              |
| Scoreboard refreshes                  | Correct score and time restored               |
| Vote after the window closes          | New event; old one unchanged                  |
| Judge votes on an unassigned match    | Refused                                       |
| Correction applied                    | Score adjusts; history remains                |
| Weak Wi-Fi rehearsal                  | No duplicate or silently lost confirmed votes |

---

## 14. Development Roadmap

| Phase                      | Deliverable                               | Done when                                |
| -------------------------- | ----------------------------------------- | ---------------------------------------- |
| 1. Voting engine           | Pure logic and tests                      | All decision rules pass                  |
| 2. Foundation              | Database, login, roles                    | Each role sees only its screens          |
| 3. Scoring loop            | Judge pad, sockets, basic scoreboard      | 3 phones can score a test match          |
| 4. Match control           | Clock, rounds, penalties                  | A full match runs end to end             |
| 5. Administration          | Tournament, athlete, judge, match screens | A match is set up without developer help |
| 6. Reports and corrections | Results, vote history, voiding            | Every point is traceable                 |
| 7. Field testing           | Rehearsal with real judges                | Voting window and layout confirmed       |

Estimate durations after deciding team size.

---

## 15. Decisions to Confirm Before Building

1. Which official rulebook and version will the presets follow?
2. Are penalties decided by judge majority or entered from the referee's call?
3. What voting window suits your judges? Start at 3 seconds and test.
4. Who may correct a validated score?
5. Is a match allowed to continue if only two of three judges remain connected? The recommended default is yes, with both remaining judges required to agree.
6. Will more than one arena run at once? If so, each needs its own operator and judge assignments.

---

## 16. Project Description

The Web-Based Martial Arts Electronic Scoring and Match Management System is a real-time platform that supports accurate and transparent scoring in martial arts competitions. Inspired by the KPNP Taekwondo Protector and Scoring System, it connects a laptop-based electronic scoreboard with mobile scoring pads for up to three judges.

Its central feature is Three-Judge Majority Validation. Each judge submits decisions independently, and the server adds a score only when at least two judges agree on the same action and athlete corner within a set time window. The system also manages tournaments, athletes and matches, synchronises round timers, records penalties and voting history, and produces match results. It aims to reduce manual scoring, improve consistency and provide a traceable record of every point.
