import React, { createContext, useCallback, useContext, useState } from 'react';
import { apiFetch, setAuthToken } from '../utils/api';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: 'farmer' | 'admin';
  phone?: string;
  state?: string;
  district?: string;
  village?: string;
  preferredLanguage?: string;
  landArea?: number;
  landAreaUnit?: 'acres' | 'hectares';
  crops?: string[];
  profileImageUrl?: string | null;
  profileComplete?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface AuthResponse {
  token: string;
  isNewUser?: boolean;
  user: UserProfile;
}

interface AuthContextValue {
  token: string | null;
  user: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  isAuthenticated: boolean;
  login: (identifier: string, password: string) => Promise<{ user: UserProfile; isNewUser?: boolean }>;
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    preferredLanguage?: string;
  }) => Promise<UserProfile>;
  adminLogin: (email: string, password: string) => Promise<UserProfile>;
  adminClaim: (payload: { name: string; email: string; password: string }) => Promise<UserProfile>;
  logout: () => void;
  refreshUser: () => Promise<UserProfile | null>;
  updateProfile: (payload: {
    name: string;
    phone: string;
    state: string;
    district: string;
    village: string;
    preferredLanguage: string;
    landArea: number;
    landAreaUnit: 'acres' | 'hectares';
    crops: string[];
  }) => Promise<UserProfile>;
  setUserDirect: (user: UserProfile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(false);

  const applySession = useCallback((nextToken: string, nextUser: UserProfile) => {
    setAuthToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const login = useCallback(
    async (identifier: string, password: string) => {
      setLoading(true);
      try {
        const res = await apiFetch<AuthResponse>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        });
        applySession(res.token, res.user);
        return { user: res.user, isNewUser: res.isNewUser };
      } finally {
        setLoading(false);
      }
    },
    [applySession]
  );

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      phone: string;
      password: string;
      preferredLanguage?: string;
    }) => {
      setLoading(true);
      try {
        const res = await apiFetch<AuthResponse>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        applySession(res.token, res.user);
        return res.user;
      } finally {
        setLoading(false);
      }
    },
    [applySession]
  );

  const adminLogin = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      try {
        const res = await apiFetch<AuthResponse>('/api/auth/admin-login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        applySession(res.token, res.user);
        return res.user;
      } finally {
        setLoading(false);
      }
    },
    [applySession]
  );

  const adminClaim = useCallback(
    async (payload: { name: string; email: string; password: string }) => {
      setLoading(true);
      try {
        const res = await apiFetch<AuthResponse>('/api/auth/admin-claim', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        applySession(res.token, res.user);
        return res.user;
      } finally {
        setLoading(false);
      }
    },
    [applySession]
  );

  const refreshUser = useCallback(async () => {
    if (!token) return null;
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/me');
      setUser(res.user);
      return res.user;
    } catch {
      logout();
      return null;
    }
  }, [token, logout]);

  const updateProfile = useCallback(
    async (payload: {
      name: string;
      phone: string;
      state: string;
      district: string;
      village: string;
      preferredLanguage: string;
      landArea: number;
      landAreaUnit: 'acres' | 'hectares';
      crops: string[];
    }) => {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/profile', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setUser(res.user);
      return res.user;
    },
    []
  );

  const setUserDirect = useCallback((nextUser: UserProfile) => {
    setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        loading,
        isAdmin: user?.role === 'admin',
        isAuthenticated: Boolean(token && user),
        login,
        register,
        adminLogin,
        adminClaim,
        logout,
        refreshUser,
        updateProfile,
        setUserDirect,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
