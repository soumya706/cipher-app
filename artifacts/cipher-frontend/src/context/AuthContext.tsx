import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { apiClient } from "@/services/api";
import { connectSocket, disconnectSocket } from "@/sockets/socket";

export interface User {
  id: string;
  username: string;
  email: string;
  displayName?: string;
  avatar?: string;
  bio?: string;
  provider?: string;
  createdAt?: number;
}

interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
}

interface AuthCtx {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithGoogleCallback: (accessToken: string, refreshToken: string, userInfo: User, needsKeySetup: boolean) => Promise<void>; // ADD THIS
  register: (username: string, email: string, password: string) => Promise<void>;
  registerWithGoogle: () => Promise<void>;
  logout: () => void;
  updateProfile: (patch: Partial<User>) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);
const STORAGE_KEY = "cipher_auth";

async function generateKeyPair(password: string) {
  const kp = await crypto.subtle.generateKey(
    { name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["encrypt", "decrypt"],
  );

  const spki = await crypto.subtle.exportKey("spki", kp.publicKey);
  const publicKey = btoa(String.fromCharCode(...new Uint8Array(spki)));

  const pkcs8 = await crypto.subtle.exportKey("pkcs8", kp.privateKey);
  const pwBytes = new TextEncoder().encode(password);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const baseKey = await crypto.subtle.importKey("raw", pwBytes, "PBKDF2", false, ["deriveKey"]);
  const aesKey = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"],
  );

  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, pkcs8);
  const combined = new Uint8Array(salt.length + new Uint8Array(encrypted).length);
  combined.set(salt);
  combined.set(new Uint8Array(encrypted), salt.length);

  return {
    publicKey,
    encryptedPrivateKey: btoa(String.fromCharCode(...combined)),
    keyIv: btoa(String.fromCharCode(...iv)),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>({ user: null, token: null, refreshToken: null });
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const parsed: AuthState = JSON.parse(stored);
        setAuth(parsed);
        if (parsed.token) {
          connectSocket(parsed.token);
          scheduleTokenRefresh(parsed.refreshToken);
        }
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
  }, []);

  const persist = (state: AuthState) => {
    setAuth(state);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (state.token) connectSocket(state.token);
  };

  const scheduleTokenRefresh = (refreshToken: string | null) => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    if (!refreshToken) return;
    refreshTimer.current = setTimeout(async () => {
      try {
        const data = await apiClient.post("/auth/refresh", { refreshToken });
        setAuth((prev) => {
          const next: AuthState = {
            ...prev,
            token: data.tokens.accessToken,
            refreshToken: data.tokens.refreshToken,
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          connectSocket(data.tokens.accessToken);
          scheduleTokenRefresh(data.tokens.refreshToken);
          return next;
        });
      } catch {
        doLogout();
      }
    }, 10 * 60 * 1000);
  };

  const doLogout = () => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    disconnectSocket();
    localStorage.removeItem(STORAGE_KEY);
    setAuth({ user: null, token: null, refreshToken: null });
  };

  const login = async (email: string, password: string) => {
    const data = await apiClient.post("/auth/login", { username: email, password });
    const user: User = {
      id: data.user.id,
      username: data.user.username,
      email: data.user.email ?? email,
      displayName: data.user.displayName,
      avatar: data.user.avatar,
    };
    const state: AuthState = {
      user,
      token: data.tokens.accessToken,
      refreshToken: data.tokens.refreshToken,
    };
    persist(state);
    scheduleTokenRefresh(state.refreshToken);
  };

  const register = async (username: string, email: string, password: string) => {
    const keys = await generateKeyPair(password);
    const data = await apiClient.post("/auth/register", {
      username,
      email,
      password,
      displayName: username,
      ...keys,
    });
    const user: User = {
      id: data.user.id,
      username: data.user.username,
      email,
      displayName: data.user.displayName ?? username,
    };
    const state: AuthState = {
      user,
      token: data.tokens.accessToken,
      refreshToken: data.tokens.refreshToken,
    };
    persist(state);
    scheduleTokenRefresh(state.refreshToken);
  };

const loginWithGoogle = async () => {
  // Redirect to backend — Google handles the rest
  window.location.href = "https://localhost:5000/api/auth/google";
};

const registerWithGoogle = async () => {
  // Same flow as login — backend creates account if new
  window.location.href = "https://localhost:5000/api/auth/google";
};

// Called by /auth/callback route after Google redirects back
const loginWithGoogleCallback = async (
  accessToken: string,
  refreshToken: string,
  userInfo: User,
  needsKeySetup: boolean,
  password: string = "google-oauth-user"
) => {
  let keys = { publicKey: "", encryptedPrivateKey: "", keyIv: "" };

  if (needsKeySetup) {
    // Google user has no E2EE keys yet — generate them now client-side
    keys = await generateKeyPair(password);
    // Save keys to backend
    await apiClient.put(
      "/users/keys",
      keys,
      accessToken
    );
  }

  const state: AuthState = {
    user: userInfo,
    token: accessToken,
    refreshToken,
  };
  persist(state);
  scheduleTokenRefresh(refreshToken);
};

  const logout = () => {
    const token = auth.token;
    doLogout();
    if (token) {
      apiClient.post("/auth/logout", {}, token).catch(() => {});
    }
  };

  const updateProfile = async (patch: Partial<User>) => {
    if (!auth.token) throw new Error("Not authenticated");
    const data = await apiClient.put("/users/profile", patch, auth.token);
    setAuth((prev) => {
      const next = { ...prev, user: { ...prev.user!, ...(data.user ?? patch) } };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!auth.token) throw new Error("Not authenticated");
    await apiClient.put("/auth/password", { currentPassword, newPassword }, auth.token);
    doLogout();
  };

  return (
    <Ctx.Provider
      value={{
        user: auth.user,
        token: auth.token,
        isAuthenticated: !!auth.user && !!auth.token,
        login,
        loginWithGoogle,
        loginWithGoogleCallback,
        register,
        registerWithGoogle,
        logout,
        updateProfile,
        changePassword,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
