import { useState } from "react";

export default function FinishButton({ socket, matchId, status }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  function finish() {
    if (!socket?.connected) return setError("Offline. The match was not finished.");
    socket.timeout(3000).emit("control:finish", { matchId: Number(matchId) }, (err, res) => {
      if (err) return setError("No reply from the server. Try again.");
      if (res?.ok === false) return setError(res.message);
      setError("");
      setConfirming(false);
    });
  }

  if (status === "FINISHED") return <p>Match finished</p>;

  return (
    <div className="mt-3">
      <div className="flex gap-3">
        <button onClick={confirming ? finish : () => setConfirming(true)} className="rounded-lg bg-corner-red px-5 py-3 font-bold">
          {confirming ? "Confirm finish" : "Finish match"}
        </button>
        {confirming && <button onClick={() => setConfirming(false)} className="rounded-lg border border-white/20 px-4 py-2">Cancel</button>}
      </div>
      <p role="alert" className="mt-2 text-sm">{error}</p>
    </div>
  );
}
