import { describe, expect, it } from "vitest";
import { evaluateVotes } from "./validate.js";

const run = (decisions, judges = 3) =>
  evaluateVotes(decisions.map((decision) => ({ decision })), judges).status;

describe("majority validation", () => {
  it("validates 2 of 3", () => expect(run(["KICK", "KICK", "NO_SCORE"])).toBe("VALIDATED"));
  it("rejects a No score majority", () => expect(run(["NO_SCORE", "NO_SCORE", "KICK"])).toBe("REJECTED"));
  it("unresolves three different votes", () => expect(run(["PUNCH", "KICK", "TAKEDOWN"])).toBe("UNRESOLVED"));
  it("waits for more votes", () => expect(run(["KICK"])).toBe("OPEN"));
  it("requires both with two judges", () => expect(run(["KICK", "PUNCH"], 2)).toBe("UNRESOLVED"));
});
