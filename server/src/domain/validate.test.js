import { describe, expect, it } from "vitest";
import { evaluateVotes } from "./validate.js";
import { advanceTimedMatch, resetRoundClock, startBreak } from "./matchTimer.js";

const run = (decisions, judges = 3) =>
  evaluateVotes(decisions.map((decision) => ({ decision })), judges).status;

describe("majority validation", () => {
  it("validates 2 of 3", () => expect(run(["KICK", "KICK", "NO_SCORE"])).toBe("VALIDATED"));
  it("rejects a No score majority", () => expect(run(["NO_SCORE", "NO_SCORE", "KICK"])).toBe("REJECTED"));
  it("unresolves three different votes", () => expect(run(["PUNCH", "KICK", "TAKEDOWN"])).toBe("UNRESOLVED"));
  it("waits for more votes", () => expect(run(["KICK"])).toBe("OPEN"));
  it("requires both with two judges", () => expect(run(["KICK", "PUNCH"], 2)).toBe("UNRESOLVED"));
});

describe("action-specific combo validation", () => {
  it("keeps a kick validated when only one of the punch and kick events is observed", () => {
    const punchVotes = [{ decision: "PUNCH" }];
    const kickVotes = [{ decision: "KICK" }, { decision: "KICK" }];

    expect(evaluateVotes(punchVotes, 3).status).toBe("OPEN");
    expect(evaluateVotes(kickVotes, 3).status).toBe("VALIDATED");
  });
});

describe("automatic round timer", () => {
  const makeMatch = () => ({
    status: "RUNNING",
    currentRound: 1,
    remainingMs: 1000,
    runningSince: "2026-12-13T12:00:00.000Z",
    finishedAt: null,
    rules: { rounds: 3, roundSeconds: 120, breakSeconds: 60 },
  });

  it("starts a break after round time expires", () => {
    const match = makeMatch();
    expect(advanceTimedMatch(match, Date.parse("2026-12-13T12:00:01.000Z"))).toBe("BREAK");
    expect(match.status).toBe("BREAK");
    expect(match.remainingMs).toBe(60000);
  });

  it("starts the next round after the break expires", () => {
    const match = makeMatch();
    startBreak(match, Date.parse("2026-12-13T12:00:01.000Z"));
    match.remainingMs = 60000;
    match.runningSince = "2026-12-13T12:00:01.000Z";

    expect(advanceTimedMatch(match, Date.parse("2026-12-13T12:01:01.000Z"))).toBe("RUNNING");
    expect(match.status).toBe("RUNNING");
    expect(match.currentRound).toBe(2);
    expect(match.remainingMs).toBe(120000);
  });

  it("finishes after the final round and break", () => {
    const match = makeMatch();
    match.currentRound = 3;
    startBreak(match, Date.parse("2026-12-13T12:00:01.000Z"));
    match.remainingMs = 60000;
    match.runningSince = "2026-12-13T12:00:01.000Z";

    expect(advanceTimedMatch(match, Date.parse("2026-12-13T12:01:01.000Z"))).toBe("FINISHED");
    expect(match.status).toBe("FINISHED");
  });
});

describe("reset round clock", () => {
  const makeMatch = (status) => ({
    status,
    remainingMs: 45000,
    runningSince: status === "RUNNING" ? "2026-12-13T12:00:00.000Z" : null,
    rules: { rounds: 3, roundSeconds: 120, breakSeconds: 60 },
  });

  it("resets a running round to the full round time", () => {
    const match = makeMatch("RUNNING");
    expect(resetRoundClock(match, Date.parse("2026-12-13T12:00:30.000Z")).ok).toBe(true);
    expect(match.remainingMs).toBe(120000);
    expect(match.runningSince).toBe("2026-12-13T12:00:30.000Z");
  });

  it("preserves paused state while resetting", () => {
    const match = makeMatch("PAUSED");
    expect(resetRoundClock(match).ok).toBe(true);
    expect(match.remainingMs).toBe(120000);
    expect(match.runningSince).toBeNull();
  });

  it("refuses reset during a break or after finishing", () => {
    expect(resetRoundClock(makeMatch("BREAK")).ok).toBe(false);
    expect(resetRoundClock(makeMatch("FINISHED")).ok).toBe(false);
  });
});
