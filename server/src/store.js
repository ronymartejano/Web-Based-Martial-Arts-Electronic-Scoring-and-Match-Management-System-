import bcrypt from "bcryptjs";

export const rules = {
  name: "Pencak Silat (sample preset)",
  rounds: 3,
  roundSeconds: 120,
  breakSeconds: 60,
  votingWindowMs: 3000,
  scoreActions: [
    { code: "PUNCH", label: "Punch", points: 1 },
    { code: "KICK", label: "Kick", points: 2 },
    { code: "TAKEDOWN", label: "Takedown", points: 3 },
  ],
  penaltyActions: [
    { code: "WARNING_1", label: "Warning 1", points: -1 },
    { code: "WARNING_2", label: "Warning 2", points: -2 },
    { code: "WARNING_5", label: "Warning 5", points: -5 },
    { code: "WARNING_10", label: "Warning 10", points: -10 },
  ],
  penaltySource: "JUDGES",
};

export function createStore() {
  const passwordHash = bcrypt.hashSync("admin123", 10);
  const users = [
    { id: 1, username: "admin", fullName: "Tournament Admin", role: "ADMIN", active: true, passwordHash },
    { id: 2, username: "operator", fullName: "Match Operator", role: "OPERATOR", active: true, passwordHash },
    { id: 3, username: "judge1", fullName: "Judge One", role: "JUDGE", active: true, passwordHash },
    { id: 4, username: "judge2", fullName: "Judge Two", role: "JUDGE", active: true, passwordHash },
    { id: 5, username: "judge3", fullName: "Judge Three", role: "JUDGE", active: true, passwordHash },
  ];
  const athletes = [
    { id: 1, fullName: "Athlete A", team: "Team Merah", division: "Open", weightClass: "70 kg" },
    { id: 2, fullName: "Athlete B", team: "Team Biru", division: "Open", weightClass: "70 kg" },
  ];
  const tournaments = [{ id: 1, name: "Championship 2026", venue: "Main Arena", startDate: "2026-12-12" }];
  const matches = [{
    id: 1,
    tournamentId: 1,
    matchNumber: "001",
    redAthleteId: 1,
    blueAthleteId: 2,
    rules: structuredClone(rules),
    status: "READY",
    currentRound: 1,
    remainingMs: 120000,
    runningSince: null,
    winnerCorner: null,
    winMethod: null,
    finishedAt: null,
  }, {
    id: 2,
    tournamentId: 1,
    matchNumber: "000",
    redAthleteId: 1,
    blueAthleteId: 2,
    rules: structuredClone(rules),
    status: "FINISHED",
    currentRound: 3,
    remainingMs: 0,
    runningSince: null,
    winnerCorner: "RED",
    winMethod: "Points",
    finishedAt: "2026-12-12T14:30:00.000Z",
  }];
  const scoreLedger = [
    { id: 1, matchId: 2, eventId: null, corner: "RED", points: 3, reason: "AWARD", createdBy: 2, createdAt: "2026-12-12T14:20:00.000Z" },
    { id: 2, matchId: 2, eventId: null, corner: "RED", points: 2, reason: "AWARD", createdBy: 2, createdAt: "2026-12-12T14:22:00.000Z" },
    { id: 3, matchId: 2, eventId: null, corner: "BLUE", points: 1, reason: "AWARD", createdBy: 2, createdAt: "2026-12-12T14:25:00.000Z" },
  ];
  const matchJudges = [
    { matchId: 1, judgeId: 3, seat: 1 },
    { matchId: 1, judgeId: 4, seat: 2 },
    { matchId: 1, judgeId: 5, seat: 3 },
    { matchId: 2, judgeId: 3, seat: 1 },
    { matchId: 2, judgeId: 4, seat: 2 },
    { matchId: 2, judgeId: 5, seat: 3 },
  ];
  const scoringPresets = [
    { id: 1, name: "Default", rules: { rounds: 3, roundSeconds: 120, breakSeconds: 60 }, updatedBy: null, updatedAt: new Date().toISOString() },
  ];
  return {
    users, athletes, tournaments, matches, matchJudges,
    scoringPresets,
    scoringEvents: [],
    judgeVotes: [],
    scoreLedger,
    auditLogs: [],
    nextId: { users: 6, athletes: 3, tournaments: 2, matches: 3, events: 1, votes: 1, ledger: 4, audit: 1 },
  };
}
