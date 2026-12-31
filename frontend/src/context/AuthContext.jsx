import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';
import { auth, db } from '../firebase/config';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('campus_cafe_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('campus_cafe_token'));
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // 1. Listen to Firebase auth state transitions
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const token = await fbUser.getIdToken();
          setToken(token);
          localStorage.setItem('campus_cafe_token', token);

          // Get existing local cache ONLY if it belongs to the exact same Firebase UID
          let localUser = {};
          try {
            const saved = localStorage.getItem('campus_cafe_user');
            if (saved) {
              const parsed = JSON.parse(saved);
              if (parsed && (parsed.uid === fbUser.uid || parsed.id === fbUser.uid)) {
                localUser = parsed;
              }
            }
          } catch {}

          // Get profile from Firestore
          let fsData = {};
          try {
            const snap = await getDoc(doc(db, 'users', fbUser.uid));
            if (snap.exists()) {
              fsData = snap.data() || {};
            }
          } catch (e) {
            console.warn('Firestore user fetch:', e);
          }

          const role = fsData.role || localUser.role || 'USER';
          const userType = fsData.userType || localUser.userType || 'Student';
          const name = fsData.name || localUser.name || fbUser.displayName || fbUser.email?.split('@')[0];
          const cafeName = fsData.cafeName || localUser.cafeName || null;
          const phone = fsData.phone || localUser.phone || null;
          const department = fsData.department || localUser.department || null;
          const regNumber = fsData.regNumber || localUser.regNumber || null;
          const studentClass = fsData.studentClass || localUser.studentClass || null;
          const collegeId = fsData.collegeId || localUser.collegeId || null;
          const staffType = fsData.staffType || localUser.staffType || null;
          const isFaculty = fsData.isFaculty ?? localUser.isFaculty ?? false;
          const isStaff = fsData.isStaff ?? localUser.isStaff ?? false;
          const isPriorityStaff = fsData.isPriorityStaff ?? localUser.isPriorityStaff ?? false;
          const isProfileComplete = fsData.isProfileComplete ?? localUser.isProfileComplete ?? (
            Boolean(phone && (department || userType?.includes('Non-Teaching')))
          );

          const resolved = {
            id: fbUser.uid,
            uid: fbUser.uid,
            name,
            email: fbUser.email,
            username: fsData.username || localUser.username || fbUser.email,
            role,
            userType,
            cafeName,
            phone,
            department,
            regNumber,
            studentClass,
            collegeId,
            staffType,
            isFaculty,
            isStaff,
            isPriorityStaff,
            isProfileComplete,
            avatar: fbUser.photoURL || fsData.avatar || localUser.avatar || null,
          };
          setUser(resolved);
          localStorage.setItem('campus_cafe_user', JSON.stringify(resolved));
        } catch (err) {
          console.warn('Firebase onAuthStateChanged error:', err);
        }
      }
      setIsLoading(false);
    });

    // 2. Clear loading once initial session is verified
    setIsLoading(false);

    return () => unsubscribe();
  }, []);

  const login = async (identifier, password) => {
    const res = await authService.login(identifier, password);
    setToken(res.access_token);
    setUser(res.user);
    return res.user;
  };

  const register = async (userData) => {
    const res = await authService.register(userData);
    setUser(res);
    return res;
  };

  const loginWithGoogle = async () => {
    const res = await authService.loginWithGoogle();
    setUser(res);
    return res;
  };

  const updateUserProfile = async (updates) => {
    if (!user) return null;
    const updated = await authService.updateUserProfile(user.uid || user.id, updates);
    if (updated) {
      setUser(updated);
    }
    return updated;
  };

  const resetPassword = async (identifier, newPassword) => {
    return await authService.resetPassword(identifier, newPassword);
  };

  const logout = async () => {
    await authService.logout();
    setToken(null);
    setUser(null);
  };

  const deleteAccount = async (password) => {
    if (!user) return false;
    const res = await authService.requestAccountDeletion(user.uid || user.id, password);
    setToken(null);
    setUser(null);
    return res;
  };

  const isAdmin = user?.role === 'ADMIN';
  const isOwner = user?.role === 'OWNER';
  const isUser = user?.role === 'USER' || user?.role === 'STUDENT';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        register,
        loginWithGoogle,
        updateUserProfile,
        resetPassword,
        logout,
        deleteAccount,
        isAdmin,
        isOwner,
        isUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
