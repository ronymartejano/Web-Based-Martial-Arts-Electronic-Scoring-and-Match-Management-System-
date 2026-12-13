import { useParams, Link } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../../app/AuthContext";
import { useMatchSocket } from "../../hooks/useMatchSocket";
import { useMatchClock } from "../../hooks/useMatchClock";
import RoundSettings from "./RoundSettings";
import FinishButton from "./FinishButton";

export default function OperatorConsole() {
  const { matchId } = useParams();
  const { auth } = useAuth();
  const { socket, state, connected } = useMatchSocket(matchId, auth?.token);
  const clock = useMatchClock(state);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetError, setResetError] = useState("");

  function control(event, extra = {}) {
    socket?.emit(event, { matchId: Number(matchId), ...extra });
  }

  function resetClock() {
    if (!socket?.connected) return setResetError("Offline. The clock was not reset.");
    socket.timeout(3000).emit("control:reset-clock", { matchId: Number(matchId) }, (err, res) => {
      if (err) return setResetError("No reply from the server. Try again.");
      if (!res?.ok) return setResetError(res?.message || "Could not reset the clock.");
      setResetError("");
      setConfirmReset(false);
    });
  }

  if (!state) return <main className="grid h-dvh place-items-center bg-arena text-chalk">Loading match…</main>;
  return (
    <main className="min-h-dvh bg-arena p-4 text-chalk">
      <header className="mx-auto flex max-w-5xl items-center justify-between">
        <div>
          <p className="text-signal">Operator console</p>
          <h1 className="text-3xl font-black">Match {state.matchNumber}</h1>
        </div>
        <div className="flex gap-2">
          <Link to={`/scoreboard/${matchId}`} target="_blank" className="rounded-lg border border-white/20 px-4 py-2">Open scoreboard</Link>
          <span className={connected ? "text-green-400" : "text-signal"}>{connected ? "Connected" : "Offline"}</span>
        </div>
      </header>
      <section className="mx-auto mt-6 grid max-w-5xl grid-cols-[1fr_auto_1fr] items-stretch rounded-2xl bg-white/5">
        <div className="bg-corner-red p-8 text-center">
          <p className="text-xl font-black">RED · {state.red.athlete}</p>
          <p className="mt-4 text-8xl font-black tabular">{state.red.score}</p>
          <p className="mt-2 text-xl">Penalties: {state.red.penalties}</p>
        </div>
        <div className="flex w-52 flex-col items-center justify-center p-4">
          <p className="text-6xl font-black tabular">{clock}</p>
          <p className="mt-3 text-signal">{state.status}</p>
          <p className="mt-1">Round {state.round} / {state.totalRounds}</p>
        </div>
        <div className="bg-corner-blue p-8 text-center">
          <p className="text-xl font-black">BLUE · {state.blue.athlete}</p>
          <p className="mt-4 text-8xl font-black tabular">{state.blue.score}</p>
          <p className="mt-2 text-xl">Penalties: {state.blue.penalties}</p>
        </div>
      </section>
      <section className="mx-auto mt-4 grid max-w-5xl grid-cols-2 gap-4">
        <div className="rounded-xl border border-white/10 p-5">
          <h2 className="font-bold">Match clock</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <button onClick={() => control("control:start")} className="rounded-lg bg-green-700 px-5 py-3 font-bold">Start</button>
            <button onClick={() => control("control:pause")} className="rounded-lg bg-signal px-5 py-3 font-bold text-black">Pause</button>
            <button onClick={() => control("control:resume")} className="rounded-lg bg-corner-blue px-5 py-3 font-bold">Resume</button>
            <button onClick={() => control("control:next-round")} className="rounded-lg bg-white/15 px-5 py-3 font-bold">Next round</button>
            <button
              disabled={["BREAK", "FINISHED"].includes(state.status)}
              onClick={confirmReset ? resetClock : () => setConfirmReset(true)}
              className="rounded-lg border border-white/30 px-5 py-3 font-bold disabled:opacity-40"
            >
              {confirmReset ? "Confirm reset" : "Reset clock"}
            </button>
            {confirmReset && (
              <button onClick={() => setConfirmReset(false)} className="rounded-lg px-3 py-3 text-white/70">Cancel</button>
            )}
          </div>
          {resetError && <p role="alert" className="mt-3 text-sm text-signal">{resetError}</p>}
        </div>
        <div className="rounded-xl border border-white/10 p-5">
          <h2 className="font-bold">Finish match</h2>
          <FinishButton socket={socket} matchId={matchId} status={state.status} />
        </div>
      </section>
      <section className="mx-auto mt-4 max-w-5xl">
        <RoundSettings matchId={matchId} rules={state.rules} status={state.status} token={auth?.token} />
      </section>
      <section className="mx-auto mt-4 max-w-5xl rounded-xl border border-white/10 p-5">
        <h2 className="font-bold">Latest validated inputs</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {state.recentEvents.length ? state.recentEvents.map((event) => <span key={event.id} className="rounded-full bg-white/10 px-4 py-2">{event.corner} · {event.label} · {event.votes}/{event.judgeCount}</span>) : <p className="text-white/50">No validated events</p>}
        </div>
      </section>
    </main>
  );
}
