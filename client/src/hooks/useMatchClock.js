import { useEffect, useState } from "react";

export function useMatchClock(state) {
  const [now, setNow] = useState(performance.now());
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(id);
  }, []);
  if (!state) return "--:--";
  const elapsed = ["RUNNING", "BREAK"].includes(state.status) ? Math.max(0, now - state.receivedAt) : 0;
  const total = Math.ceil(Math.max(0, state.remainingMs - elapsed) / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
