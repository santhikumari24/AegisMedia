import React, { createContext, useContext, useEffect, useState } from "react";
import {
  apiRequest,
  clearAuthSession,
  getStoredToken,
  getStoredUser,
  setAuthSession,
} from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(Boolean(getStoredToken()));

  useEffect(() => {
    let cancelled = false;
    async function verifySession() {
      const existing = getStoredToken();
      if (!existing) {
        setLoading(false);
        return;
      }
      try {
        const me = await apiRequest("/auth/me");
        if (!cancelled) {
          setUser(me);
          setToken(existing);
          setAuthSession(existing, me);
        }
      } catch {
        if (!cancelled) {
          clearAuthSession();
          setUser(null);
          setToken(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    verifySession();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (email, password) => {
    const res = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setAuthSession(res.access_token, res.user);
    setToken(res.access_token);
    setUser(res.user);
    return res.user;
  };

  const register = async (fullName, email, password) => {
    const res = await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify({ full_name: fullName, email, password }),
    });
    setAuthSession(res.access_token, res.user);
    setToken(res.access_token);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      if (getStoredToken()) {
        await apiRequest("/auth/logout", { method: "POST" });
      }
    } catch {
      // ignore network error during logout
    } finally {
      clearAuthSession();
      setToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
