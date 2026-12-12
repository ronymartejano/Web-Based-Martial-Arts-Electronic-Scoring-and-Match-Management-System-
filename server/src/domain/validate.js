export function evaluateVotes(votes, assignedCount) {
  const required = assignedCount === 2 ? 2 : 2;
  const counts = new Map();
  for (const vote of votes) {
    counts.set(vote.decision, (counts.get(vote.decision) ?? 0) + 1);
  }
  for (const [decision, count] of counts) {
    if (count >= required) {
      return { status: decision === "NO_SCORE" ? "REJECTED" : "VALIDATED", decision, count };
    }
  }
  if (votes.length >= assignedCount) return { status: "UNRESOLVED", decision: null };
  return { status: "OPEN", decision: null };
}
