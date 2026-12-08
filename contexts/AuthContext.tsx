import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { authenticatedGet, authenticatedPost } from "@/utils/api";

const BEARER_TOKEN_KEY = "portofthefuture_bearer_token";

interface User {
  id: string;
  email: string;
  name: string;
  company?: string | null;
  title?: string | null;
  phone?: string | null;
  registrationType?: string | null;
  image?: string | null;
  role?: string;
  emailVerified?: boolean;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
  fetchUser: () => Promise<void>;
  setUserFromToken: (userData: User, token: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Platform-specific token storage
async function saveToken(token: string) {
  if (Platform.OS === "web") {
    localStorage.setItem(BEARER_TOKEN_KEY, token);
  } else {
    await SecureStore.setItemAsync(BEARER_TOKEN_KEY, token);
  }
}

async function getToken(): Promise<string | null> {
  if (Platform.OS === "web") {
    return localStorage.getItem(BEARER_TOKEN_KEY);
  } else {
    return await SecureStore.getItemAsync(BEARER_TOKEN_KEY);
  }
}

async function clearToken() {
  if (Platform.OS === "web") {
    localStorage.removeItem(BEARER_TOKEN_KEY);
  } else {
    await SecureStore.deleteItemAsync(BEARER_TOKEN_KEY);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUser();
  }, []);

  const fetchUser = async () => {
    try {
      setLoading(true);
      const token = await getToken();
      if (!token?.startsWith('pof27_')) {
        if (token) await clearToken();
        setUser(null);
        return;
      }
      const result = await authenticatedGet<{ user: User }>('/api/conference/session');
      setUser(result.user);
    } catch (error) {
      if (error instanceof Error && error.message.includes('401')) await clearToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    try {
      if (await getToken()) await authenticatedPost('/api/conference/sign-out', {});
    } catch {
      // Local sign-out remains available if the server is unreachable.
    } finally {
      setUser(null);
      await clearToken();
    }
  };

  const setUserFromToken = async (userData: User, token: string) => {
    if (!token.startsWith('pof27_')) throw new Error('Invalid conference session');
    await saveToken(token);
    setUser(userData);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signOut, fetchUser, setUserFromToken }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
