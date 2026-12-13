import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useAuth } from "../../app/AuthContext";

async function api(path, token, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...options.headers },
  });
  if (!response.ok) throw new Error((await response.json()).message || "Request failed");
  return response.status === 204 ? null : response.json();
}

function Shell({ children }) {
  const { auth, save } = useAuth();
  const navigate = useNavigate();
  const links = [
    ["Dashboard", "/admin"], ["Tournaments", "/admin/tournaments"], ["Athletes", "/admin/athletes"],
    ["Judges", "/admin/judges"], ["Matches", "/admin/matches"], ["Rules", "/admin/rules"], ["Reports", "/admin/reports"],
  ];
  return (
    <main className="min-h-dvh bg-[#eef2f5] text-[#17202a]">
      <aside className="fixed inset-y-0 left-0 w-64 bg-arena p-5 text-chalk">
        <h1 className="text-xl font-black">Martial Scoring</h1>
        <nav className="mt-8 space-y-1">
          {links.map(([label, path]) => <Link key={path} to={path} className="block rounded-lg px-3 py-2 hover:bg-white/10">{label}</Link>)}
        </nav>
        <button onClick={() => { save(null); navigate("/login"); }} className="absolute bottom-5 left-5 rounded-lg border border-white/20 px-4 py-2">Sign out</button>
      </aside>
      <section className="ml-64 p-8">{children}</section>
    </main>
  );
}

function PageTitle({ title, action }) {
  return <header className="mb-6 flex items-center justify-between"><h2 className="text-3xl font-black">{title}</h2>{action}</header>;
}
function Table({ columns, rows }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-left">
        <thead className="bg-slate-100 text-sm text-slate-500"><tr>{columns.map((column, index) => <th key={`${column}-${index}`} className="px-4 py-3">{column}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={index} className="border-t border-slate-100">{row.map((cell, cellIndex) => <td key={cellIndex} className="px-4 py-3">{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Dashboard() {
  const { auth } = useAuth();
  const [matches, setMatches] = useState([]);
  useEffect(() => {
    api("/matches", auth.token).then(setMatches).catch(() => {});
  }, [auth.token]);
  const previousMatches = matches
    .filter((match) => match.status === "FINISHED")
    .sort((a, b) => new Date(b.finishedAt || 0) - new Date(a.finishedAt || 0));
  const rankings = Array.from(matches
    .filter((match) => match.status === "FINISHED")
    .reduce((athletes, match) => {
      const red = match.redAthlete;
      const blue = match.blueAthlete;
      if (red) {
        const current = athletes.get(red.id) || { athlete: red, wins: 0, matches: 0, totalScore: 0 };
        current.matches += 1;
        current.totalScore += match.redScore || 0;
        if (match.winnerCorner === "RED") current.wins += 1;
        athletes.set(red.id, current);
      }
      if (blue) {
        const current = athletes.get(blue.id) || { athlete: blue, wins: 0, matches: 0, totalScore: 0 };
        current.matches += 1;
        current.totalScore += match.blueScore || 0;
        if (match.winnerCorner === "BLUE") current.wins += 1;
        athletes.set(blue.id, current);
      }
      return athletes;
    }, new Map())
    .values())
    .map((ranking) => ({
      ...ranking,
      averageScore: ranking.matches ? ranking.totalScore / ranking.matches : 0,
    }))
    .sort((a, b) => b.wins - a.wins || b.averageScore - a.averageScore);
  return <>
    <PageTitle title="Dashboard" action={<Link to="/control/1" className="rounded-lg bg-corner-blue px-4 py-2 text-white">Operator console</Link>} />
    <h3 className="mb-3 text-lg font-black">Previous match results</h3>
    <Table
      columns={["Match", "Red athlete", "Score", "Blue athlete", "Score", "Winner", "Method", "Finished"]}
      rows={previousMatches.map((match) => {
        const winner = match.winnerCorner
          ? match.winnerCorner === "RED"
            ? match.redAthlete?.fullName
            : match.blueAthlete?.fullName
          : "—";
        const finished = match.finishedAt ? new Date(match.finishedAt).toLocaleString() : "—";
        return [
          match.matchNumber,
          match.redAthlete?.fullName || "—",
          match.redScore,
          match.blueAthlete?.fullName || "—",
          match.blueScore,
          winner,
          match.winMethod || "—",
          finished,
        ];
      })}
    />
    {!previousMatches.length && <p className="mt-4 text-sm text-slate-500">No previous match results.</p>}
    <h3 className="mb-3 mt-8 text-lg font-black">Athlete rankings</h3>
    <Table
      columns={["Rank", "Athlete", "Team", "Wins","Losses", "Matches", "Average score"]}
      rows={rankings.map((ranking, index) => [
        index + 1,
        ranking.athlete.fullName,
        ranking.athlete.team || "—",
        ranking.wins,
        ranking.matches - ranking.wins,
        ranking.matches,
        ranking.averageScore.toFixed(2),
      ])}
    />
    {!rankings.length && <p className="mt-4 text-sm text-slate-500">No rankings available.</p>}
  </>;
}

function Tournaments() {
  const { auth } = useAuth();
  const [rows, setRows] = useState([]);
  const [name, setName] = useState("");
  const [venue, setVenue] = useState("");
  const load = () => api("/tournaments", auth.token).then(setRows);
  useEffect(() => {
    load();
  }, [auth.token]);
  async function add(event) {
    event.preventDefault();
    await api("/tournaments", auth.token, { method: "POST", body: JSON.stringify({ name, venue, startDate: new Date().toISOString().slice(0, 10) }) });
    setName(""); setVenue(""); load();
  }
  return <>
    <PageTitle title="Tournaments" />
    <form onSubmit={add} className="mb-5 flex gap-3 rounded-xl bg-white p-4">
      <input required placeholder="Tournament name" value={name} onChange={(e) => setName(e.target.value)} className="h-11 flex-1 rounded border px-3" />
      <input placeholder="Venue" value={venue} onChange={(e) => setVenue(e.target.value)} className="h-11 flex-1 rounded border px-3" />
      <button className="rounded-lg bg-corner-blue px-5 text-white">Add</button>
    </form>
    <Table columns={["Name", "Venue", "Start date"]} rows={rows.map((row) => [row.name, row.venue || "—", row.startDate])} />
  </>;
}

function Athletes() {
  const { auth } = useAuth();
  const [rows, setRows] = useState([]);
  const [name, setName] = useState("");
  const [team, setTeam] = useState("");
  const load = () => api("/athletes", auth.token).then(setRows);
  useEffect(() => {
    load();
  }, [auth.token]);
  async function add(event) {
    event.preventDefault();
    await api("/athletes", auth.token, { method: "POST", body: JSON.stringify({ fullName: name, team }) });
    setName(""); setTeam(""); load();
  }
  return <>
    <PageTitle title="Athletes" />
    <form onSubmit={add} className="mb-5 flex gap-3 rounded-xl bg-white p-4">
      <input required placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} className="h-11 flex-1 rounded border px-3" />
      <input placeholder="Team" value={team} onChange={(e) => setTeam(e.target.value)} className="h-11 flex-1 rounded border px-3" />
      <button className="rounded-lg bg-corner-blue px-5 text-white">Add athlete</button>
    </form>
    <Table columns={["Name", "Team", "Division", "Weight"]} rows={rows.map((row) => [row.fullName, row.team || "—", row.division || "—", row.weightClass || "—"])} />
  </>;
}

function Judges() {
  const { auth } = useAuth();
  const [rows, setRows] = useState([]);
  useEffect(() => {
    api("/users", auth.token).then(setRows);
  }, [auth.token]);
  return <>
    <PageTitle title="Judges and users" />
    <Table columns={["Name", "Username", "Role", "Status"]} rows={rows.map((row) => [row.fullName, row.username, row.role, row.active ? "Active" : "Inactive"])} />
  </>;
}

function Matches() {
  const { auth } = useAuth();
  const [rows, setRows] = useState([]);
  const load = () => api("/matches", auth.token).then(setRows);
  useEffect(() => {
    load();
  }, [auth.token]);
  async function assign(matchId) {
    await api(`/matches/${matchId}/judges`, auth.token, { method: "PUT", body: JSON.stringify({ judgeIds: [3, 4, 5] }) });
    load();
  }
  return <>
    <PageTitle title="Matches and assignments" />
    <Table columns={["Match", "Red", "Blue", "Status", "Judges", "Action"]} rows={rows.map((row) => [
      row.matchNumber, row.redAthlete?.fullName, row.blueAthlete?.fullName, row.status,
      row.judges?.length ? row.judges.map((item) => item.judge?.fullName).join(", ") : "Unassigned",
      <div className="flex gap-2"><button onClick={() => assign(row.id)} className="rounded border px-3 py-1">Assign demo judges</button><Link to={`/control/${row.id}`} className="rounded bg-corner-blue px-3 py-1 text-white">Open</Link></div>,
    ])} />
  </>;
}

function Rules() {
  const { auth } = useAuth();
  const [rules, setRules] = useState(null);
  useEffect(() => {
    api("/rules", auth.token).then((rows) => setRules(rows[0])).catch(() => {});
  }, [auth.token]);
  if (!rules) return null;
  return <>
    <PageTitle title="Scoring presets" />
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-xl bg-white p-5"><h3 className="font-black">{rules.name}</h3><p className="mt-3">Rounds: {rules.rounds}</p><p>Round: {rules.roundSeconds}s</p><p>Break: {rules.breakSeconds}s</p><p>Voting window: {rules.votingWindowMs}ms</p></div>
      <div className="rounded-xl bg-white p-5"><h3 className="font-black">Score actions</h3>{rules.scoreActions.map((action) => <p key={action.code} className="mt-2">{action.label}: +{action.points}</p>)}</div>
    </div>
  </>;
}

function Reports() {
  const { auth } = useAuth();
  const [report, setReport] = useState(null);
  useEffect(() => {
    api("/matches/1/report", auth.token).then(setReport).catch(() => {});
  }, [auth.token]);
  return <>
    <PageTitle title="History and reports" />
    {report ? <div className="rounded-xl bg-white p-5"><p>Match 001 · Red {report.match.red.score} · Blue {report.match.blue.score}</p><p className="mt-3">{report.events.length} scoring events · {report.votes.length} judge votes · {report.ledger.length} ledger rows</p></div> : <p>Loading report…</p>}
  </>;
}

export default function Admin() {
  return <Shell><Routes>
    <Route index element={<Dashboard />} />
    <Route path="tournaments" element={<Tournaments />} />
    <Route path="athletes" element={<Athletes />} />
    <Route path="judges" element={<Judges />} />
    <Route path="matches" element={<Matches />} />
    <Route path="rules" element={<Rules />} />
    <Route path="reports" element={<Reports />} />
  </Routes></Shell>;
}
