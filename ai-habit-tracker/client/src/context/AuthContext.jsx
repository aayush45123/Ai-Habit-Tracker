import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import api from "../utils/api";

const AuthContext = createContext(null);

// Access token lifetime in ms (must match server ACCESS_TOKEN_EXPIRY = "15m")
const ACCESS_TOKEN_MS = 15 * 60 * 1000;
// Refresh proactively at 13 minutes — 2 minutes before expiry
const PROACTIVE_REFRESH_MS = 13 * 60 * 1000;

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState(localStorage.getItem("token"));
  const refreshTimerRef = useRef(null);

  // Schedule a silent proactive refresh before the access token expires.
  // This keeps the session alive without the user ever hitting a 401.
  const scheduleProactiveRefresh = (delayMs = PROACTIVE_REFRESH_MS) => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(async () => {
      try {
        const res = await api.post("/auth/refresh", {});
        const newToken = res.data?.token;
        if (newToken) {
          localStorage.setItem("token", newToken);
          localStorage.removeItem("refreshToken");
          api.defaults.headers.common.Authorization = `Bearer ${newToken}`;
          setToken(newToken);
          // Schedule next refresh cycle
          scheduleProactiveRefresh();
        }
      } catch {
        // Silent — the 401 interceptor will handle it if the user makes a request
      }
    }, delayMs);
  };

  const loadUserAndProfile = async () => {
    try {
      setLoading(true);
      // Fetch current user details — if the access token is expired the axios
      // interceptor will silently refresh it via the HttpOnly refreshToken cookie
      // before this call even completes. Do NOT call logout() here on failure.
      const userRes = await api.get("/auth/me");
      setUser(userRes.data);

      // Fetch user profile details
      try {
        const profileRes = await api.get("/profile");
        setProfile(profileRes.data);
      } catch (profileErr) {
        // If profile is not found (404), it means profile is incomplete
        if (profileErr.response?.status === 404) {
          setProfile(null);
        } else {
          console.error("Error loading user profile:", profileErr);
        }
      }

      // Start proactive refresh cycle now that we know the user is logged in
      scheduleProactiveRefresh();
    } catch (err) {
      // /auth/me failed even after the interceptor tried to refresh.
      // The session is genuinely expired — clear state but let the interceptor
      // handle the redirect (it already calls window.location.href = "/login").
      console.error("Session could not be restored:", err);
      setUser(null);
      setProfile(null);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      // Only clear localStorage — don't call logout() which fires another API call
      localStorage.removeItem("token");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("sessionId");
      setToken(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadUserAndProfile();
    } else {
      setUser(null);
      setProfile(null);
      setLoading(false);
    }
    // Cleanup timer on unmount
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, []); // Run once on mount — token from localStorage is the initial signal

  const login = (newToken, newSessionId) => {
    localStorage.setItem("token", newToken);
    localStorage.removeItem("refreshToken");
    if (newSessionId) {
      localStorage.setItem("sessionId", newSessionId);
    }
    api.defaults.headers.common.Authorization = `Bearer ${newToken}`;
    // Set loading synchronously BEFORE updating token/navigating so
    // ProfileRequiredRoute waits for /profile to load instead of redirecting
    // an existing user to /profile.
    setLoading(true);
    setToken(newToken);
    scheduleProactiveRefresh();
    loadUserAndProfile();
  };

  const logout = () => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    const currentSessionId = localStorage.getItem("sessionId");
    const currentToken = localStorage.getItem("token");

    // Call server-side revocation (HttpOnly refreshToken cookie sent automatically)
    try {
      api.post("/auth/logout", {}).catch(() => {});
    } catch {}

    // Use native fetch with keepalive so it fires even during page unload,
    // and bypasses the axios 401 interceptor entirely.
    if (currentSessionId && currentToken) {
      try {
        fetch(`${import.meta.env.VITE_API_URL}/activity/session/logout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${currentToken}`,
            "X-Session-Id": currentSessionId,
          },
          body: JSON.stringify({ sessionId: currentSessionId }),
          keepalive: true,
        }).catch(() => {});
      } catch {
        // Silent — never block logout for analytics
      }
    }

    localStorage.removeItem("token");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("sessionId");
    setToken(null);
    setUser(null);
    setProfile(null);
  };

  const refreshUser = async () => {
    if (!token) return;
    try {
      const userRes = await api.get("/auth/me");
      setUser(userRes.data);
    } catch (err) {
      console.error("Error refreshing user details:", err);
    }
  };

  const refreshProfile = async () => {
    if (!token) return;
    try {
      const profileRes = await api.get("/profile");
      setProfile(profileRes.data);
    } catch (err) {
      if (err.response?.status === 404) {
        setProfile(null);
      } else {
        console.error("Error refreshing profile:", err);
      }
    }
  };

  // Profile is complete if it exists and has all required fields populated
  const isProfileCompleted = !!(
    profile &&
    profile.age &&
    profile.height &&
    profile.weight &&
    profile.gender &&
    profile.activityLevel &&
    profile.goal
  );

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        profile,
        loading,
        isProfileCompleted,
        login,
        logout,
        refreshUser,
        refreshProfile,
        setUser,
        setProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
