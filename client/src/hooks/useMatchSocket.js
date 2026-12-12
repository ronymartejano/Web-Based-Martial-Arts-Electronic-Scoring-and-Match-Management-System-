import { useEffect, useState } from "react";
import { io } from "socket.io-client";

export function useMatchSocket(matchId, token) {
  const [socket, setSocket] = useState(null);
  const [state, setState] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!matchId) return;
    const url = import.meta.env.VITE_API_URL || window.location.origin;
    const s = io(url, { auth: { token } });
    s.on("connect", () => {
      setConnected(true);
      s.emit("match:join", { matchId: Number(matchId) });
    });
    s.on("disconnect", () => setConnected(false));
    s.on("match:state", (next) => setState({ ...next, receivedAt: performance.now() }));
    setSocket(s);
    return () => s.disconnect();
  }, [matchId, token]);

  return { socket, state, connected };
}
