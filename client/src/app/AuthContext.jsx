import { createContext, useContext, useMemo, useState } from "react";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("martial-auth")) || null;
    } catch {
      return null;
    }
  });
  const save = (value) => {
    setAuth(value);
    if (value) localStorage.setItem("martial-auth", JSON.stringify(value));
    else localStorage.removeItem("martial-auth");
  };
  const value = useMemo(() => ({ auth, save }), [auth]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
