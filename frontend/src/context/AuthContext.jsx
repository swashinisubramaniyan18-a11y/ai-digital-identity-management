import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/axios';
import { getLoginContext } from '../utils/deviceInfo';

const AuthContext = createContext(null);

function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('user')) || null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-mode', user?.isOwner ? 'owner' : 'user');
  }, [user]);

  const setSession = useCallback(({ accessToken, refreshToken, user: u }) => {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    localStorage.setItem('user', JSON.stringify(u));
    setUser(u);
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    setUser(null);
  }, []);

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    return data.data;
  };

  const verifyRegistration = async (payload) => {
    const { data } = await api.post('/auth/verify-registration', payload);
    return data.data;
  };

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password, ...getLoginContext() });
    return data.data;
  };

  const verifyPin = async (challengeToken, pin) => {
    const { data } = await api.post('/auth/verify-pin', { challengeToken, pin });
    if (data.data?.accessToken) setSession(data.data);
    return data.data;
  };

  const verifyOtp = async (challengeToken, otp) => {
    const { data } = await api.post('/auth/verify-otp', { challengeToken, otp });
    if (data.data?.accessToken) setSession(data.data);
    return data.data;
  };

  const verifyTotp = async (challengeToken, code) => {
    const { data } = await api.post('/auth/verify-totp', { challengeToken, code });
    if (data.data?.accessToken) setSession(data.data);
    return data.data;
  };

  const verifyBiometric = async (challengeToken) => {
    const { data } = await api.post('/auth/verify-biometric', {
      challengeToken,
      deviceToken: getLoginContext().deviceToken,
    });
    if (data.data?.accessToken) setSession(data.data);
    return data.data;
  };

  const checkStatus = async (challengeToken) => {
    const { data } = await api.post('/auth/check-status', { challengeToken });
    if (data.data?.accessToken) setSession(data.data);
    return data.data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout', {
        refreshToken: localStorage.getItem('refreshToken'),
      });
    } catch (_) {
      /* ignore network errors on logout */
    }
    clearSession();
  };

  const value = {
    user,
    setUser,
    loading,
    setLoading,
    register,
    verifyRegistration,
    login,
    verifyPin,
    verifyOtp,
    verifyTotp,
    verifyBiometric,
    checkStatus,
    logout,
    clearSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export { AuthProvider, useAuth };
