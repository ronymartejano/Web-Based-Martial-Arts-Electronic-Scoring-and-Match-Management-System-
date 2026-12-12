import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./AuthContext";
import Login from "../features/auth/Login";
import Admin from "../features/admin/Admin";
import Scoreboard from "../features/scoreboard/Scoreboard";
import OperatorConsole from "../features/control/OperatorConsole";
import JudgePad from "../features/judge/JudgePad";

function Protected({ children, roles }) {
  const { auth } = useAuth();
  if (!auth?.token) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(auth.user.role)) return <Navigate to="/login" replace />;
  return children;
}

function AppRoutes() {
  const { auth } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/admin/*" element={<Protected roles={["ADMIN"]}><Admin /></Protected>} />
      <Route path="/control/:matchId" element={<Protected roles={["ADMIN", "OPERATOR"]}><OperatorConsole /></Protected>} />
      <Route path="/scoreboard/:matchId" element={<Scoreboard />} />
      <Route path="/judge" element={<Protected roles={["JUDGE"]}><JudgePad /></Protected>} />
      <Route path="*" element={<Navigate to={auth?.token ? (auth.user.role === "JUDGE" ? "/judge" : auth.user.role === "OPERATOR" ? "/control/1" : "/admin") : "/login"} replace />} />
    </Routes>
  );
}

export default function App() {
  return <AuthProvider><BrowserRouter><AppRoutes /></BrowserRouter></AuthProvider>;
}
