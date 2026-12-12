import { useParams } from "react-router-dom";
import { useMatchSocket } from "../../hooks/useMatchSocket";
import { useMatchClock } from "../../hooks/useMatchClock";

function Corner({ side, athlete, score, penalties, team }) {
  return (
    <section className={`${side === "RED" ? "bg-corner-red" : "bg-corner-blue"} flex min-h-0 flex-col items-center justify-center p-4 text-chalk`}>
      <h2 className="text-xl font-black uppercase tracking-widest sm:text-3xl">{side}</h2>
      <p className="mt-2 text-center text-xl sm:text-4xl">{athlete}</p>
      <p className="text-white/70">{team}</p>
      <p className="mt-2 text-[20vw] leading-[0.9] font-black tabular">{score}</p>
      <p className="mt-4 text-lg sm:text-2xl">Penalties: {penalties}</p>
    </section>
  );
}

export default function Scoreboard() {
  const { matchId } = useParams();
  const key = new URLSearchParams(window.location.search).get("key") || "arena";
  const { state, connected } = useMatchSocket(matchId, `public:${key}`);
  const clock = useMatchClock(state);
  if (!state) return <main className="grid h-dvh place-items-center bg-arena text-chalk">Connecting to the match…</main>;
  return (
    <main className="grid h-dvh grid-rows-[auto_1fr_auto] bg-arena text-chalk">
      <header className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-6 sm:text-xl">
        <span>Match {state.matchNumber}</span>
        <span>Round {state.round} of {state.totalRounds}</span>
        <span className={connected ? "" : "text-signal"}>{connected ? "Connected" : "Reconnecting…"}</span>
      </header>
      <div className="grid min-h-0 grid-cols-[1fr_auto_1fr]">
        <Corner side="RED" {...state.red} />
        <div className="flex w-32 flex-col items-center justify-center bg-arena px-2 sm:w-56">
          <p className="text-3xl font-black tabular sm:text-[7vw]">{clock}</p>
          <p className="mt-3 text-sm font-bold text-signal sm:text-2xl">{state.status}</p>
        </div>
        <Corner side="BLUE" {...state.blue} />
      </div>
      <footer className="flex min-h-12 gap-6 overflow-hidden px-6 py-3 text-sm sm:text-xl">
        {state.recentEvents.map((event) => <span key={event.id}>{event.corner}: {event.label} ({event.votes} of {event.judgeCount})</span>)}
      </footer>
    </main>
  );
}
