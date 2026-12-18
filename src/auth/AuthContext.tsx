import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export interface AuraUser {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
  adminRole?: "SUPER_ADMIN" | "REVIEWER" | "FINANCE" | "SUPPORT" | null;
  emailVerified?: boolean;
  createdAt: string;
}

// Access tokens last 15 minutes. The server also sets an httpOnly refresh cookie,
// which this context trades for a new access token before the old one runs out.
const REFRESH_EVERY_MS = 12 * 60 * 1000;

async function refreshSession(): Promise<{ token: string; user: AuraUser } | null> {
  try {
    const response = await fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (!response.ok) return null;
    const data = await response.json();
    return { token: data.data.accessToken, user: data.data.user };
  } catch {
    return null;
  }
}

interface AuthContextType {
  user: AuraUser | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuraUser>;
  register: (
    name: string,
    email: string,
    password: string
  ) => Promise<AuraUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuraUser | null>(null);
  const [token, setToken] = useState<string | null>(
    () => sessionStorage.getItem("aura_token")
  );
  const [loading, setLoading] = useState(true);


  const adopt = useCallback((next: { token: string; user: AuraUser } | null) => {
    if (next) {
      sessionStorage.setItem("aura_token", next.token);
      setToken(next.token);
      setUser(next.user);
    } else {
      sessionStorage.removeItem("aura_token");
      setToken(null);
      setUser(null);
    }
  }, []);

  // On load: use the stored access token if it still works, otherwise try the refresh cookie.
  useEffect(() => {
    const restoreSession = async () => {
      try {
        if (token) {
          const response = await fetch(`${API_URL}/api/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (response.ok) {
            const data = await response.json();
            setUser(data.user);
            return;
          }
        }
        adopt(await refreshSession());
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
    // Only on first load; later token changes come from login, refresh or logout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the access token fresh while signed in.
  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(async () => {
      adopt(await refreshSession());
    }, REFRESH_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [user, adopt]);

  const login = async (email: string, password: string) => {
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Login failed");
    }

    sessionStorage.setItem("aura_token", data.token);
    setToken(data.token);
    setUser(data.user);

    return data.user as AuraUser;
  };

  const register = async (
    name: string,
    email: string,
    password: string
  ) => {
    const response = await fetch(`${API_URL}/api/auth/register`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name, email, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Registration failed");
    }

    sessionStorage.setItem("aura_token", data.token);
    setToken(data.token);
    setUser(data.user);

    return data.user as AuraUser;
  };

  const logout = () => {
    // Ends the refresh session on the server too; the local state clears either way.
    fetch(`${API_URL}/api/v1/auth/logout`, { method: "POST", credentials: "include" }).catch(() => {});
    adopt(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
