import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import api, { formatApiError, AUTH_TOKEN_KEY } from "@/lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // null = pas encore su, false = session refusee, objet = connecte.
  const [user, setUser] = useState(null);
  // Vrai des que le serveur a repondu une premiere fois, quelle que soit sa
  // reponse. C'est lui, et non `user`, qui autorise l'ecran d'attente : une
  // revalidation ulterieure ne doit plus jamais demonter l'interface.
  const [authChecked, setAuthChecked] = useState(false);
  const [error, setError] = useState("");

  // Revalidation : ne remet JAMAIS `user` a null. L'ecran reste en place
  // pendant l'appel, et seul un refus explicite du serveur (401/403) ferme la
  // session. Une panne reseau laisse l'utilisateur travailler.
  const revalidate = useCallback(async () => {
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
      return true;
    } catch (e) {
      const code = e?.response?.status;
      if (code === 401 || code === 403) {
        setUser(false);
        return false;
      }
      // Pas de reponse, ou erreur serveur : on ne conclut rien.
      return null;
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    revalidate();
  }, [revalidate]);

  const login = async (email, password) => {
    setError("");
    try {
      const { data } = await api.post("/auth/login", { email, password });
      if (data.token) localStorage.setItem(AUTH_TOKEN_KEY, data.token);
      setUser({ id: data.id, email: data.email, name: data.name, role: data.role });
      return true;
    } catch (e) {
      setError(formatApiError(e));
      return false;
    }
  };

  const register = async (email, password, name) => {
    setError("");
    try {
      const { data } = await api.post("/auth/register", { email, password, name });
      if (data.token) localStorage.setItem(AUTH_TOKEN_KEY, data.token);
      setUser({ id: data.id, email: data.email, name: data.name, role: data.role });
      return true;
    } catch (e) {
      setError(formatApiError(e));
      return false;
    }
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // ignore
    }
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setUser(false);
  };

  return (
    <AuthContext.Provider
      value={{ user, authChecked, error, setError, login, register, logout, revalidate }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
