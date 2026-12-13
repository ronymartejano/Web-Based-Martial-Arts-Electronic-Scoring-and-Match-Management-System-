import express from "express";
import http from "http";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";
import { createStore } from "./store.js";
import { evaluateVotes } from "./domain/validate.js";
import { activeRemainingMs, advanceTimedMatch, resetRoundClock, startBreak } from "./domain/matchTimer.js";

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = Number(process.env.PORT || 3001);
const JWT_SECRET = process.env.JWT_SECRET || "development-only-secret";
const store = createStore();

app.use(cors());
app.use(express.json());

function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: "Authentication required" });
  }
}
function requireRole(...roles) {
  return (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ message: "Forbidden" });
}
function nextId(type) {
  return store.nextId[type]++;
}
function activeMatch(matchId) {
  return store.matches.find((match) => match.id === Number(matchId));
}
function athlete(id) {
  return store.athletes.find((item) => item.id === Number(id));
}
function judges(matchId) {
  return store.matchJudges.filter((item) => item.matchId === Number(matchId)).sort((a, b) => a.seat - b.seat);
}
function remainingMs(match) {
  return activeRemainingMs(match);
}
function ledgerTotal(matchId, corner) {
  return store.scoreLedger
    .filter((row) => row.matchId === matchId && row.corner === corner)
    .reduce((total, row) => total + row.points, 0);
}
function penaltyTotal(matchId, corner) {
  return store.scoreLedger
    .filter((row) => row.matchId === matchId && row.corner === corner && row.points < 0)
    .length;
}
function snapshot(matchId) {
  const match = activeMatch(matchId);
  if (!match) return null;
  const red = athlete(match.redAthleteId);
  const blue = athlete(match.blueAthleteId);
  const recentEvents = store.scoringEvents
    .filter((event) => event.matchId === match.id && event.status === "VALIDATED")
    .slice(-5)
    .reverse()
    .map((event) => ({
      id: event.id,
      corner: event.corner,
      label: match.rules.scoreActions.find((action) => action.code === event.decision)?.label
        || match.rules.penaltyActions.find((action) => action.code === event.decision)?.label
        || event.decision,
      votes: event.count,
      judgeCount: judges(match.id).length,
    }));
  return {
    matchId: match.id,
    matchNumber: match.matchNumber,
    round: match.currentRound,
    totalRounds: match.rules.rounds,
    status: match.status,
    remainingMs: remainingMs(match),
    finishedAt: match.finishedAt,
    winnerCorner: match.winnerCorner,
    winMethod: match.winMethod,
    rules: match.rules,
    red: { athlete: red?.fullName || "", team: red?.team || "", score: ledgerTotal(match.id, "RED"), penalties: penaltyTotal(match.id, "RED") },
    blue: { athlete: blue?.fullName || "", team: blue?.team || "", score: ledgerTotal(match.id, "BLUE"), penalties: penaltyTotal(match.id, "BLUE") },
    recentEvents,
  };
}
function emitState(matchId) {
  io.to(`match:${matchId}`).emit("match:state", snapshot(matchId));
}
function audit(userId, action, details) {
  store.auditLogs.push({ id: nextId("audit"), userId, action, details, createdAt: new Date().toISOString() });
}

app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body || {};
  const user = store.users.find((item) => item.username === username && item.active);
  if (!user || !bcrypt.compareSync(password || "", user.passwordHash)) {
    return res.status(401).json({ message: "Invalid username or password" });
  }
  const token = jwt.sign({ userId: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: "8h" });
  res.json({ token, user: { id: user.id, username: user.username, fullName: user.fullName, role: user.role } });
});

app.get("/api/me", auth, (req, res) => {
  const user = store.users.find((item) => item.id === req.user.userId);
  res.json(user ? { id: user.id, username: user.username, fullName: user.fullName, role: user.role } : null);
});

function validTiming(body) {
  const { rounds, roundSeconds, breakSeconds } = body || {};
  return Number.isInteger(rounds) && rounds >= 1 && rounds <= 10
    && Number.isInteger(roundSeconds) && roundSeconds >= 10 && roundSeconds <= 600
    && Number.isInteger(breakSeconds) && breakSeconds >= 0 && breakSeconds <= 600;
}

app.get("/api/presets", auth, requireRole("ADMIN", "OPERATOR"), (req, res) => {
  res.json(store.scoringPresets.map((preset) => structuredClone(preset)).sort((a, b) => a.name.localeCompare(b.name)));
});

app.patch("/api/presets/:id", auth, requireRole("ADMIN", "OPERATOR"), (req, res) => {
  if (!validTiming(req.body)) return res.status(400).json({ message: "Check the values" });
  const preset = store.scoringPresets.find((item) => item.id === Number(req.params.id));
  if (!preset) return res.status(404).json({ message: "Preset not found" });
  preset.rules = { rounds: req.body.rounds, roundSeconds: req.body.roundSeconds, breakSeconds: req.body.breakSeconds };
  preset.updatedBy = req.user.userId;
  preset.updatedAt = new Date().toISOString();
  audit(req.user.userId, "PRESET_CHANGED", { presetId: preset.id, ...preset.rules });
  res.json({ ok: true });
});

app.patch("/api/matches/:id/rules", auth, requireRole("ADMIN", "OPERATOR"), (req, res) => {
  if (!validTiming(req.body)) return res.status(400).json({ message: "Check the values" });
  const match = activeMatch(req.params.id);
  if (!match) return res.status(404).json({ message: "Match not found" });
  if (match.status !== "READY") return res.status(409).json({ message: "Settings are locked once a match starts" });
  match.rules = {
    ...structuredClone(match.rules),
    rounds: req.body.rounds,
    roundSeconds: req.body.roundSeconds,
    breakSeconds: req.body.breakSeconds,
  };
  match.remainingMs = req.body.roundSeconds * 1000;
  audit(req.user.userId, "RULES_CHANGED", { matchId: match.id, rounds: req.body.rounds, roundSeconds: req.body.roundSeconds, breakSeconds: req.body.breakSeconds });
  emitState(match.id);
  res.json({ ok: true });
});

app.get("/api/users", auth, requireRole("ADMIN"), (req, res) => res.json(store.users.map(({ passwordHash, ...user }) => user)));
app.post("/api/users", auth, requireRole("ADMIN"), (req, res) => {
  const id = nextId("users");
  const user = { id, username: req.body.username, fullName: req.body.fullName, role: req.body.role, active: req.body.active !== false, passwordHash: bcrypt.hashSync(req.body.password || "password123", 10) };
  store.users.push(user);
  audit(req.user.userId, "USER_CREATED", { id, username: user.username });
  res.status(201).json({ ...user, passwordHash: undefined });
});

app.get("/api/tournaments", auth, requireRole("ADMIN"), (req, res) => res.json(store.tournaments));
app.post("/api/tournaments", auth, requireRole("ADMIN"), (req, res) => {
  const tournament = { id: nextId("tournaments"), name: req.body.name, venue: req.body.venue || "", startDate: req.body.startDate };
  store.tournaments.push(tournament);
  res.status(201).json(tournament);
});

app.get("/api/athletes", auth, requireRole("ADMIN"), (req, res) => res.json(store.athletes));
app.post("/api/athletes", auth, requireRole("ADMIN"), (req, res) => {
  const athlete = { id: nextId("athletes"), fullName: req.body.fullName, team: req.body.team || "", division: req.body.division || "", weightClass: req.body.weightClass || "", photoUrl: req.body.photoUrl || "" };
  store.athletes.push(athlete);
  res.status(201).json(athlete);
});

app.get("/api/matches", auth, requireRole("ADMIN", "OPERATOR"), (req, res) => res.json(store.matches.map((match) => ({
  ...match,
  redAthlete: athlete(match.redAthleteId),
  blueAthlete: athlete(match.blueAthleteId),
  redScore: ledgerTotal(match.id, "RED"),
  blueScore: ledgerTotal(match.id, "BLUE"),
  judges: judges(match.id).map((item) => {
    const judge = store.users.find((user) => user.id === item.judgeId);
    return { ...item, judge: judge ? { id: judge.id, username: judge.username, fullName: judge.fullName, role: judge.role, active: judge.active } : null };
  }),
}))));
app.post("/api/matches", auth, requireRole("ADMIN"), (req, res) => {
  const match = {
    id: nextId("matches"), tournamentId: Number(req.body.tournamentId), matchNumber: req.body.matchNumber,
    redAthleteId: Number(req.body.redAthleteId), blueAthleteId: Number(req.body.blueAthleteId),
    rules: req.body.rules ? structuredClone(req.body.rules) : structuredClone(store.matches[0].rules),
    status: "READY", currentRound: 1, remainingMs: req.body.rules?.roundSeconds ? req.body.rules.roundSeconds * 1000 : 120000,
    runningSince: null, winnerCorner: null, winMethod: null, finishedAt: null,
  };
  if (match.redAthleteId === match.blueAthleteId) return res.status(400).json({ message: "Athletes must be different" });
  store.matches.push(match);
  res.status(201).json(match);
});
app.put("/api/matches/:id/judges", auth, requireRole("ADMIN"), (req, res) => {
  const match = activeMatch(req.params.id);
  if (!match) return res.status(404).json({ message: "Match not found" });
  if (!["2", "3"].includes(String(req.body.judgeIds?.length))) return res.status(400).json({ message: "Match requires 2 or 3 judges" });
  if (new Set(req.body.judgeIds).size !== req.body.judgeIds.length) return res.status(400).json({ message: "Judges must be unique" });
  for (const id of req.body.judgeIds) {
    if (!store.users.some((user) => user.id === Number(id) && user.role === "JUDGE")) return res.status(400).json({ message: "Invalid judge" });
  }
  if (match.status !== "READY") return res.status(400).json({ message: "Judges can only change before a match starts" });
  store.matchJudges = store.matchJudges.filter((item) => item.matchId !== match.id);
  req.body.judgeIds.forEach((judgeId, index) => store.matchJudges.push({ matchId: match.id, judgeId: Number(judgeId), seat: index + 1 }));
  audit(req.user.userId, "JUDGES_ASSIGNED", { matchId: match.id, judgeIds: req.body.judgeIds });
  res.json({ ok: true });
});
app.post("/api/events/:id/void", auth, requireRole("ADMIN", "OPERATOR"), (req, res) => {
  const event = store.scoringEvents.find((item) => item.id === Number(req.params.id));
  if (!event) return res.status(404).json({ message: "Event not found" });
  if (!req.body.reason) return res.status(400).json({ message: "Correction reason required" });
  const award = store.scoreLedger.find((row) => row.eventId === event.id && row.reason === "AWARD");
  event.status = "VOIDED";
  if (award) store.scoreLedger.push({ id: nextId("ledger"), matchId: event.matchId, eventId: event.id, corner: event.corner, points: -award.points, reason: "CORRECTION", createdBy: req.user.userId, note: req.body.reason, createdAt: new Date().toISOString() });
  audit(req.user.userId, "EVENT_VOIDED", { eventId: event.id, reason: req.body.reason });
  emitState(event.matchId);
  res.json({ ok: true });
});
app.get("/api/matches/latest-finished", auth, requireRole("ADMIN", "OPERATOR"), (req, res) => {
  const matches = store.matches
    .filter((match) => match.status === "FINISHED")
    .sort((a, b) => new Date(b.finishedAt || 0) - new Date(a.finishedAt || 0));
  const match = matches[0];
  if (!match) return res.json(null);
  const red = athlete(match.redAthleteId);
  const blue = athlete(match.blueAthleteId);
  res.json({
    matchNumber: match.matchNumber,
    winnerCorner: match.winnerCorner,
    winMethod: match.winMethod,
    finishedAt: match.finishedAt,
    redName: red?.fullName || "",
    blueName: blue?.fullName || "",
    redScore: ledgerTotal(match.id, "RED"),
    blueScore: ledgerTotal(match.id, "BLUE"),
  });
});
app.get("/api/matches/:id/report", auth, requireRole("ADMIN", "OPERATOR"), (req, res) => {
  const match = activeMatch(req.params.id);
  if (!match) return res.status(404).json({ message: "Match not found" });
  res.json({
    match: snapshot(match.id),
    events: store.scoringEvents.filter((event) => event.matchId === match.id),
    votes: store.judgeVotes.filter((vote) => store.scoringEvents.some((event) => event.id === vote.eventId && event.matchId === match.id)),
    ledger: store.scoreLedger.filter((row) => row.matchId === match.id),
    audit: store.auditLogs,
  });
});

app.get("/api/rules", auth, requireRole("ADMIN"), (req, res) => res.json([store.matches[0].rules]));
app.put("/api/rules", auth, requireRole("ADMIN"), (req, res) => res.json(req.body));

io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (typeof token === "string" && token.startsWith("public:")) {
    socket.data.user = { role: "PUBLIC", userId: null };
    return next();
  }
  try {
    socket.data.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    next(new Error("Authentication required"));
  }
});

io.on("connection", (socket) => {
  socket.on("match:join", ({ matchId }) => {
    const match = activeMatch(matchId);
    if (!match) return;
    const role = socket.data.user.role;
    const assigned = judges(match.id).some((item) => item.judgeId === socket.data.user.userId);
    if (role === "JUDGE" && !assigned) return;
    socket.join(`match:${match.id}`);
    socket.emit("match:state", snapshot(match.id));
  });
  socket.on("judge:vote", (payload, ack) => {
    const respond = typeof ack === "function" ? ack : () => {};
    if (socket.data.user.role !== "JUDGE") return respond({ ok: false, message: "Judge role required" });
    const match = activeMatch(payload.matchId);
    if (!match || !judges(match.id).some((item) => item.judgeId === socket.data.user.userId)) return respond({ ok: false, message: "You are not assigned to this match" });
    if (match.status !== "RUNNING") return respond({ ok: false, message: "The match is not running" });
    const existingMessage = store.judgeVotes.find((vote) => vote.judgeId === socket.data.user.userId && vote.clientMsgId === payload.clientMsgId);
    if (existingMessage) return respond({ ok: true, duplicate: true });
    const actions = payload.category === "PENALTY" ? match.rules.penaltyActions : match.rules.scoreActions;
    if (!actions.some((action) => action.code === payload.decision)) return respond({ ok: false, message: "Unknown action" });
    if (!["RED", "BLUE"].includes(payload.corner)) return respond({ ok: false, message: "Invalid corner" });

    let event = store.scoringEvents.find((item) =>
      item.matchId === match.id && item.roundNo === match.currentRound &&
      item.corner === payload.corner && item.category === payload.category &&
      item.decision === payload.decision &&
      item.status !== "VOIDED" && item.closesAt > Date.now() &&
      !store.judgeVotes.some((vote) => vote.eventId === item.id && vote.judgeId === socket.data.user.userId)
    );
    if (!event) {
      event = { id: nextId("events"), matchId: match.id, roundNo: match.currentRound, corner: payload.corner, category: payload.category, status: "OPEN", decision: payload.decision, openedAt: Date.now(), closesAt: Date.now() + match.rules.votingWindowMs, count: 0 };
      store.scoringEvents.push(event);
    }
    store.judgeVotes.push({ id: nextId("votes"), eventId: event.id, judgeId: socket.data.user.userId, decision: payload.decision, clientMsgId: payload.clientMsgId, receivedAt: new Date().toISOString() });
    const votes = store.judgeVotes.filter((vote) => vote.eventId === event.id);
    const result = evaluateVotes(votes, judges(match.id).length);
    event.count = votes.length;
    if (result.status !== "OPEN") {
      event.status = result.status;
      event.decision = result.decision;
      event.resolvedAt = new Date().toISOString();
      if (result.status === "VALIDATED") {
        const action = actions.find((item) => item.code === result.decision);
        if (action) store.scoreLedger.push({ id: nextId("ledger"), matchId: match.id, eventId: event.id, corner: payload.corner, points: action.points, reason: payload.category === "PENALTY" ? "OPERATOR_PENALTY" : "AWARD", createdBy: socket.data.user.userId, createdAt: new Date().toISOString() });
      }
    }
    respond({ ok: true, eventId: event.id, status: event.status });
    if (event.status !== "OPEN") emitState(match.id);
  });

  const control = (action) => (payload = {}, ack) => {
    const respond = typeof ack === "function" ? ack : () => {};
    if (!["ADMIN", "OPERATOR"].includes(socket.data.user.role)) return respond({ ok: false, message: "Not allowed" });
    const match = activeMatch(payload.matchId);
    if (!match) return respond({ ok: false, message: "Match not found" });
    const now = Date.now();
    if (action === "start") {
      if (match.status === "READY" || match.status === "PAUSED") {
        match.status = "RUNNING"; match.runningSince = new Date(now).toISOString();
      }
    }
    if (action === "pause" && match.status === "RUNNING") {
      match.remainingMs = remainingMs(match); match.status = "PAUSED"; match.runningSince = null;
    }
    if (action === "resume" && match.status === "PAUSED") {
      match.status = "RUNNING"; match.runningSince = new Date(now).toISOString();
    }
    if (action === "next-round") {
      if (match.status === "RUNNING") {
        startBreak(match, now);
      } else if (match.status === "BREAK" && match.currentRound < match.rules.rounds) {
        match.currentRound += 1;
        match.status = "RUNNING";
        match.remainingMs = match.rules.roundSeconds * 1000;
        match.runningSince = new Date(now).toISOString();
      }
    }
    if (action === "reset-clock") {
      const reset = resetRoundClock(match, now);
      if (!reset.ok) return respond(reset);
      audit(socket.data.user.userId, "ROUND_CLOCK_RESET", { matchId: match.id, currentRound: match.currentRound });
    }
    if (action === "finish") {
      if (match.status !== "FINISHED") {
        for (const event of store.scoringEvents) {
          if (event.matchId === match.id && event.status === "OPEN") {
            event.closesAt = now;
            event.status = "UNRESOLVED";
            event.resolvedAt = new Date(now).toISOString();
          }
        }
        if (match.status === "RUNNING" && match.runningSince) {
          match.remainingMs = Math.max(0, remainingMs(match));
        }
        const red = ledgerTotal(match.id, "RED");
        const blue = ledgerTotal(match.id, "BLUE");
        match.status = "FINISHED";
        match.runningSince = null;
        match.winnerCorner = red === blue ? null : red > blue ? "RED" : "BLUE";
        match.winMethod = match.winnerCorner ? "POINTS" : null;
        match.finishedAt = new Date(now).toISOString();
        audit(socket.data.user.userId, "MATCH_FINISHED", { matchId: match.id, red, blue });
      }
    }
    if (action !== "finish" && action !== "reset-clock") {
      audit(socket.data.user.userId, `MATCH_${action.toUpperCase()}`, { matchId: match.id });
    }
    emitState(match.id);
    respond({ ok: true });
  };
  socket.on("control:start", control("start"));
  socket.on("control:pause", control("pause"));
  socket.on("control:resume", control("resume"));
  socket.on("control:next-round", control("next-round"));
  socket.on("control:reset-clock", control("reset-clock"));
  socket.on("control:finish", control("finish"));

  socket.on("presence:update", () => {
    io.emit("presence:update", { matchId: socket.data.user.matchId, judgeId: socket.data.user.userId });
  });
});

setInterval(() => {
  for (const event of store.scoringEvents) {
    if (event.status === "OPEN" && event.closesAt <= Date.now()) {
      event.status = "UNRESOLVED";
      event.resolvedAt = new Date().toISOString();
      emitState(event.matchId);
    }
  }
  for (const match of store.matches) {
    const previousStatus = match.status;
    const transition = advanceTimedMatch(match);
    if (transition !== previousStatus) {
      if (match.status === "FINISHED") {
        const red = ledgerTotal(match.id, "RED");
        const blue = ledgerTotal(match.id, "BLUE");
        match.winnerCorner = red === blue ? null : red > blue ? "RED" : "BLUE";
        match.winMethod = match.winnerCorner ? "POINTS" : null;
      }
      emitState(match.id);
    }
  }
}, 250);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "../../dist");
app.use(express.static(distDir));
app.use((req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(distDir, "index.html"), (err) => err && next());
});
app.use((req, res) => res.status(404).json({ message: "Not found" }));

server.listen(PORT, () => console.log(`Martial Scoring server listening on http://localhost:${PORT}`));
