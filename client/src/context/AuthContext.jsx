import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getStoredToken, setStoredToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [backendInfo, setBackendInfo] = useState(() => api.getBackendState());

  const refreshUser = useCallback(async () => {
    const info = await api.initBackendMode();
    setBackendInfo(info);

    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    // Clear static token when upgrading to live DB or vice versa
    const isStaticTok = token.startsWith('static-token-');
    if ((info.liveDb && isStaticTok) || (!info.liveDb && !isStaticTok)) {
      setStoredToken('');
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const data = await api.getMe();
      setUser(data.user);
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (username, password) => {
    const data = await api.login({ username, password });
    setBackendInfo(api.getBackendState());
    setStoredToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (formData) => {
    const data = await api.register(formData);
    setBackendInfo(api.getBackendState());
    setStoredToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    setStoredToken('');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, backendInfo, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
