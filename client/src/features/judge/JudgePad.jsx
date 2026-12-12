import { useState } from "react";
import { useAuth } from "../../app/AuthContext";
import { useMatchSocket } from "../../hooks/useMatchSocket";
import { useMatchClock } from "../../hooks/useMatchClock";

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function JudgePad() {
  const { auth } = useAuth();
  const [matchId, setMatchId] = useState("1");
  const [message, setMessage] = useState("Ready");
  const { socket, state, connected } = useMatchSocket(matchId, auth?.token);
  const clock = useMatchClock(state);

  function vote(corner, action) {
    if (!socket?.connected) return setMessage("Not sent. You are offline.");
    navigator.vibrate?.(40);
    setMessage("Sending…");
    socket.timeout(2000).emit("judge:vote", {
      matchId: Number(matchId), corner, category: "SCORE",
      decision: action.code, clientMsgId: newId(),
    }, (err, res) => setMessage(err ? "Not confirmed. Check your connection." : res?.ok ? `${corner} ${action.label}: received` : res?.message || "Vote not accepted"));
  }

  return (
    <main className="flex h-dvh flex-col gap-2 bg-arena p-2 text-chalk">
      <header className="grid grid-cols-3 items-center text-lg">
        <span className={connected ? "text-green-400" : "text-signal"}>{connected ? "Connected" : "Offline"}</span>
        <label className="text-center">Match
          <select className="ml-2 rounded bg-white/10 p-1" value={matchId} onChange={(e) => setMatchId(e.target.value)}><option value="1">001</option></select>
        </label>
        <span className="text-right tabular">{clock}</span>
      </header>
      {!state ? <p className="grid flex-1 place-items-center">Connecting…</p> : (
        <div className="grid flex-1 grid-cols-2 gap-3">
          {["RED", "BLUE"].map((corner) => (
            <div key={corner} className="flex flex-col gap-2">
              <h2 className={`rounded py-2 text-center text-xl font-black ${corner === "RED" ? "bg-corner-red" : "bg-corner-blue"}`}>{corner}</h2>
              {[...state.rules.scoreActions, { code: "NO_SCORE", label: "No score", points: null }].map((action) => (
                <button key={action.code} disabled={!connected || state.status !== "RUNNING"} onClick={() => vote(corner, action)}
                  className={`min-h-16 flex-1 rounded-lg text-xl font-black active:brightness-150 disabled:opacity-40 ${corner === "RED" ? "bg-corner-red" : "bg-corner-blue"}`}>
                  {action.label}{action.points ? ` ${action.points}` : ""}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      <p role="status" className="py-2 text-center text-lg">{message}</p>
    </main>
  );
}
