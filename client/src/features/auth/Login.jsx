import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../app/AuthContext";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { save } = useAuth();

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      save(data);
      if (data.user.role === "JUDGE") navigate("/judge");
      else if (data.user.role === "OPERATOR") navigate("/control/1");
      else navigate("/admin");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-arena px-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-8 shadow-2xl">
        <p className="text-sm font-bold uppercase tracking-[0.3em] text-signal">Officials portal</p>
        <h1 className="mt-2 text-3xl font-black text-chalk">Martial Scoring</h1>
        <div className="mt-8 space-y-4">
          <label className="block text-sm text-white/70">Username
            <input className="mt-2 h-12 w-full rounded-lg border border-white/15 bg-black/20 px-4 text-chalk" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </label>
          <label className="block text-sm text-white/70">Password
            <input type="password" className="mt-2 h-12 w-full rounded-lg border border-white/15 bg-black/20 px-4 text-chalk" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
        </div>
        {error && <p className="mt-4 text-sm text-red-300">{error}</p>}
        <button disabled={loading} className="mt-6 h-12 w-full rounded-lg bg-corner-blue font-bold text-chalk disabled:opacity-50">{loading ? "Signing in…" : "Sign in"}</button>
        <p className="mt-5 text-xs text-white/40">Demo accounts use password <b>admin123</b>.</p>
      </form>
    </main>
  );
}
