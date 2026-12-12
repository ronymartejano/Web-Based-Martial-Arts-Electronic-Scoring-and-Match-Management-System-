import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useAuth } from "../../app/AuthContext";
import { useMatchSocket } from "../../hooks/useMatchSocket";
import { useMatchClock } from "../../hooks/useMatchClock";

export default function OperatorConsole() {
  const { matchId } = useParams();
  const { auth } = useAuth();
  const { socket, state, connected } = useMatchSocket(matchId, auth?.token);
  const clock = useMatchClock(state);
  const [winner, setWinner] = useState("RED");
  const [method, setMethod] = useState("Points");

  function control(event, extra = {}) {
    socket?.emit(event, { matchId: Number(matchId), ...extra });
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
          </div>
        </div>
        <div className="rounded-xl border border-white/10 p-5">
          <h2 className="font-bold">Finish match</h2>
          <div className="mt-3 flex gap-3">
            <select value={winner} onChange={(e) => setWinner(e.target.value)} className="rounded-lg bg-black/30 px-3"><option>RED</option><option>BLUE</option></select>
            <input value={method} onChange={(e) => setMethod(e.target.value)} className="min-w-0 flex-1 rounded-lg bg-black/30 px-3" />
            <button onClick={() => control("control:finish", { winnerCorner: winner, winMethod: method })} className="rounded-lg bg-corner-red px-5 font-bold">Finish</button>
          </div>
        </div>
      </section>
      <section className="mx-auto mt-4 max-w-5xl rounded-xl border border-white/10 p-5">
        <h2 className="font-bold">Latest validated events</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {state.recentEvents.length ? state.recentEvents.map((event) => <span key={event.id} className="rounded-full bg-white/10 px-4 py-2">{event.corner} · {event.label} · {event.votes}/{event.judgeCount}</span>) : <p className="text-white/50">No validated events</p>}
        </div>
      </section>
    </main>
  );
}
