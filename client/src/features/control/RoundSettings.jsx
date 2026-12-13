import { useEffect, useState } from "react";

export default function RoundSettings({ matchId, rules, status, token }) {
  const [form, setForm] = useState({
    rounds: rules.rounds,
    roundSeconds: rules.roundSeconds,
    breakSeconds: rules.breakSeconds,
  });
  const [presets, setPresets] = useState([]);
  const [presetId, setPresetId] = useState("");
  const [message, setMessage] = useState("");
  const api = import.meta.env.VITE_API_URL || "";
  const locked = status !== "READY";
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };

  useEffect(() => {
    setForm({
      rounds: rules.rounds,
      roundSeconds: rules.roundSeconds,
      breakSeconds: rules.breakSeconds,
    });
  }, [rules]);

  async function loadPresets() {
    const res = await fetch(`${api}/api/presets`, { headers });
    if (res.ok) setPresets(await res.json());
  }

  useEffect(() => { loadPresets(); }, []);

  function choosePreset(id) {
    setPresetId(id);
    const preset = presets.find((item) => String(item.id) === id);
    if (!preset) return;
    setForm({ ...preset.rules });
  }

  async function save(path, done) {
    const res = await fetch(`${api}/api/${path}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify(form),
    });
    const body = await res.json();
    setMessage(res.ok ? done : body.message);
    if (res.ok) loadPresets();
  }

  const fields = [
    ["rounds", "Rounds per match"],
    ["roundSeconds", "Seconds per round"],
    ["breakSeconds", "Break (seconds)"],
  ];

  return (
    <section className="rounded-xl border border-white/10 p-5">
      <h2 className="font-bold">Round settings</h2>
      <div className="mt-3 grid gap-3">
        <select value={presetId} onChange={(event) => choosePreset(event.target.value)} className="rounded-lg bg-black/30 px-3 py-2">
          <option value="">Choose a preset</option>
          {presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
        </select>
        {fields.map(([key, label]) => (
          <label key={key} className="flex items-center justify-between gap-4">
            {label}
            <input type="number" value={form[key]} disabled={locked} onChange={(event) => setForm({ ...form, [key]: Number(event.target.value) })} className="w-24 rounded border border-white/20 bg-black/30 p-2" />
          </label>
        ))}
        <div className="flex flex-wrap gap-2">
          <button disabled={locked} onClick={() => save(`matches/${matchId}/rules`, "Applied to this match")} className="rounded-lg bg-arena px-4 py-2 font-bold text-chalk disabled:opacity-40">Apply to match</button>
          <button disabled={!presetId} onClick={() => save(`presets/${presetId}`, "Preset saved")} className="rounded-lg border border-white/20 px-4 py-2 disabled:opacity-40">Save preset</button>
        </div>
        <p role="status">{message}</p>
      </div>
    </section>
  );
}
