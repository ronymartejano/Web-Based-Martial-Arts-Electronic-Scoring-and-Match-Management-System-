import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../app/AuthContext";
import { useMatchSocket } from "../../hooks/useMatchSocket";

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function JudgePad() {
  const { auth } = useAuth();
  const navigate = useNavigate();
  const [matchId, setMatchId] = useState("1");
  const [message, setMessage] = useState("Ready");
  const { socket, state, connected } = useMatchSocket(matchId, auth?.token);

  function vote(corner, action, category) {
    if (!socket?.connected) return setMessage("Not sent. You are offline.");
    navigator.vibrate?.(40);
    setMessage("Sending…");
    socket.timeout(2000).emit("judge:vote", {
      matchId: Number(matchId), corner, category,
      decision: action.code, clientMsgId: newId(),
    }, (err, res) => setMessage(err ? "Not confirmed. Check your connection." : res?.ok ? `${corner} ${action.label}: received` : res?.message || "Vote not accepted"));
  }

  return (
    <main className="flex h-dvh min-h-[580px] flex-col bg-[#0b0e13] text-chalk">
      <header className="grid grid-cols-[52px_1fr_1fr] items-stretch bg-[#17284f] pt-2">
        <button
          type="button"
          aria-label="Go back"
          onClick={() => navigate(-1)}
          className="grid place-items-center self-center text-3xl font-light"
        >
          <span aria-hidden="true">←</span>
        </button>
        {["RED", "BLUE"].map((corner) => (
          <div key={corner} className="min-w-0 px-2 text-center">
            <p className={`truncate px-2 text-lg font-black ${corner === "RED" ? "text-[#ff3b43]" : "text-[#5da7ff]"}`}>
              {corner === "RED"
                ? `Add Name for Red Corner${state?.red?.athlete ? ` · ${state.red.athlete}` : ""}`
                : `Add Name for Blue Corner${state?.blue?.athlete ? ` · ${state.blue.athlete}` : ""}`}
            </p>
            <div className="mt-3 h-16 bg-white" />
          </div>
        ))}
      </header>
      {!state ? (
        <p className="grid flex-1 place-items-center text-lg">{connected ? "Loading match…" : "Connecting…"}</p>
      ) : (
        <div className="flex flex-1 flex-col px-3 pb-3 pt-3">
          <div className="grid grid-cols-2 gap-3">
            {["RED", "BLUE"].map((corner) => (
              <div key={corner} className="grid grid-cols-3 gap-2">
                {state.rules.scoreActions.map((action) => (
                  <button
                    key={action.code}
                    type="button"
                    disabled={!connected || state.status !== "RUNNING"}
                    onClick={() => vote(corner, action, "SCORE")}
                    className={`h-20 rounded-md text-5xl font-black shadow-sm active:brightness-125 disabled:opacity-40 ${corner === "RED" ? "bg-corner-red" : "bg-corner-blue"}`}
                    aria-label={`${corner} ${action.label} ${action.points}`}
                  >
                    {action.points}
                  </button>
                ))}
              </div>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3">
            {["RED", "BLUE"].map((corner) => (
              <div key={corner} className="grid grid-cols-4 gap-2">
                {state.rules.penaltyActions.map((action) => (
                  <button
                    key={action.code}
                    type="button"
                    disabled={!connected || state.status !== "RUNNING"}
                    onClick={() => vote(corner, action, "PENALTY")}
                    className={`h-20 rounded-md text-4xl font-black shadow-sm active:brightness-125 disabled:opacity-40 ${corner === "RED" ? "bg-corner-red" : "bg-corner-blue"}`}
                    aria-label={`${corner} ${action.label}`}
                  >
                    {action.points}
                  </button>
                ))}
              </div>
            ))}
          </div>

          <div className="mt-auto grid grid-cols-[1fr_1fr] gap-3 pt-3">
            {["RED", "BLUE"].map((corner) => (
              <div
                key={corner}
                className={`grid h-24 place-items-center rounded-md border-4 text-5xl font-black tabular ${
                  corner === "RED" ? "border-corner-red" : "border-corner-blue"
                }`}
              >
                {corner === "RED" ? state.red.score : state.blue.score}
              </div>
            ))}
          </div>
          <p role="status" className="h-6 pt-1 text-center text-sm text-white/70">
            {message}
          </p>
        </div>
      )}
      {state && (
        <span className="sr-only" aria-live="polite">
          {connected ? "Connected" : "Offline"}; {state.status}
        </span>
      )}
    </main>
  );
}
