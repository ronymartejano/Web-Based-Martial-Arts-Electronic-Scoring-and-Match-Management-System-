export function activeRemainingMs(match, now = Date.now()) {
  if (!["RUNNING", "BREAK"].includes(match.status) || !match.runningSince) {
    return match.remainingMs;
  }
  const elapsed = now - new Date(match.runningSince).getTime();
  return Math.max(0, match.remainingMs - elapsed);
}

export function startBreak(match, now = Date.now()) {
  if (match.status !== "RUNNING") return false;
  match.status = "BREAK";
  match.remainingMs = match.rules.breakSeconds * 1000;
  match.runningSince = new Date(now).toISOString();
  return true;
}

export function resetRoundClock(match, now = Date.now()) {
  if (!["READY", "RUNNING", "PAUSED"].includes(match.status)) {
    return { ok: false, message: "The round clock cannot be reset in this state" };
  }
  match.remainingMs = match.rules.roundSeconds * 1000;
  match.runningSince = match.status === "RUNNING"
    ? new Date(now).toISOString()
    : null;
  return { ok: true };
}

export function advanceTimedMatch(match, now = Date.now()) {
  if (match.status === "RUNNING" && activeRemainingMs(match, now) <= 0) {
    match.remainingMs = 0;
    startBreak(match, now);
    return "BREAK";
  }
  if (match.status === "BREAK" && activeRemainingMs(match, now) <= 0) {
    if (match.currentRound < match.rules.rounds) {
      match.currentRound += 1;
      match.status = "RUNNING";
      match.remainingMs = match.rules.roundSeconds * 1000;
      match.runningSince = new Date(now).toISOString();
      return "RUNNING";
    }
    match.remainingMs = 0;
    match.status = "FINISHED";
    match.runningSince = null;
    match.finishedAt = new Date(now).toISOString();
    return "FINISHED";
  }
  return match.status;
}
