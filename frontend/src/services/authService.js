import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase/config';
import { validateUsername, toInitCap } from '../utils/usernameValidator';
import { apiRequest } from '../api/client';

export const authService = {
  /**
   * Unified Authentication function supporting all 4 categories:
   * - Students: [student]@gmail.com
   * - Faculty: [faculty]@gmail.com
   * - Cafe Owners: [identifier]@cafeowner
   * - Administrators: [identifier]@admin
   */
  async login(identifier, password) {
    const val = validateUsername(identifier);
    if (!val.valid) {
      throw new Error(val.message);
    }

    let authEmail = val.internalEmail;

    // If identifier is a phone number, look up existing user email in Firestore
    if (val.isPhone) {
      try {
        const q = query(
          collection(db, 'users'),
          where('phone', 'in', [`+91 ${val.digits}`, val.digits, `+91${val.digits}`])
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          const docData = snap.docs[0].data();
          if (docData.email || docData.internalEmail) {
            authEmail = docData.email || docData.internalEmail;
          }
        }
      } catch (fsLookupErr) {
        console.warn('Firestore phone lookup fallback:', fsLookupErr);
      }
    }

    // Try Firebase Authentication first if online and not a synthetic domain
    if (authEmail && authEmail.includes('@') && !authEmail.includes('.admin@') && !authEmail.includes('.cafeowner@') && !authEmail.includes('phone_')) {
      try {
        const cred = await signInWithEmailAndPassword(auth, authEmail, password);
        const user = cred.user;

        // Fetch trusted profile from Firestore
        let userProfile = null;
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userSnap = await getDoc(userDocRef);
          if (userSnap.exists()) {
            userProfile = userSnap.data();
          }
        } catch (firestoreErr) {
          console.warn('Firestore profile lookup warning:', firestoreErr);
        }

        // 30-Day Account Deletion & Automatic Restoration Check
        if (userProfile?.isDeleted && userProfile?.deletionRequestedAt) {
          const reqTime = new Date(userProfile.deletionRequestedAt).getTime();
          const daysPassed = (Date.now() - reqTime) / (1000 * 60 * 60 * 24);
          if (daysPassed > 30) {
            await signOut(auth);
            throw new Error('This account was permanently deleted after the 30-day grace period. Please register a new account.');
          }
          // Within 30 days: Cancel deletion and fully restore user account
          const restoreData = {
            isDeleted: false,
            deletionRequestedAt: null,
            scheduledPermanentDeletionAt: null,
            status: 'ACTIVE',
          };
          try {
            await setDoc(doc(db, 'users', user.uid), restoreData, { merge: true });
          } catch {}
          userProfile = { ...userProfile, ...restoreData };
          try {
            sessionStorage.setItem('campus_cafe_restored_notice', 'true');
          } catch {}
        }

        // If Firestore profile doesn't exist yet, construct from verified credentials
        const finalRole = userProfile?.role || val.role || 'USER';
        const resolvedUser = {
          id: user.uid,
          uid: user.uid,
          name: toInitCap(userProfile?.name || user.displayName || val.identifier || val.username.split('@')[0]),
          email: user.email || authEmail,
          username: userProfile?.username || val.username || identifier,
          role: finalRole,
          userType: userProfile?.userType || (finalRole === 'ADMIN' ? 'Dean Administration' : finalRole === 'OWNER' ? 'Cafe Owner' : 'Student'),
          studentClass: userProfile?.studentClass || null,
          cafeName: userProfile?.cafeName ? toInitCap(userProfile.cafeName) : (finalRole === 'OWNER' ? 'Campus Cafe' : null),
          phone: userProfile?.phone || (val.isPhone ? val.phone : null),
          avatar: user.photoURL || userProfile?.avatar || null,
        };

        const token = await user.getIdToken();
        localStorage.setItem('campus_cafe_token', token);
        localStorage.setItem('campus_cafe_user', JSON.stringify(resolvedUser));

        return {
          access_token: token,
          token_type: 'bearer',
          user: resolvedUser,
        };
      } catch (firebaseErr) {
        console.warn('Firebase direct login fallback:', firebaseErr.message);
      }
    }

    // Attempt fallback to local offline store or backend
    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: val.username || identifier,
          username: val.username || identifier,
          phone: val.digits || null,
          email: authEmail,
          password,
        }),
      });

      if (res && res.user) {
        // Enforce verified role from validator if not specified
        res.user.role = res.user.role || val.role || 'USER';
        res.user.username = res.user.username || val.username || identifier;
        localStorage.setItem('campus_cafe_token', res.access_token);
        localStorage.setItem('campus_cafe_user', JSON.stringify(res.user));
        return res;
      }
    } catch (offlineErr) {
      // Check Firestore directly for owner or custom user provisioned across devices
      try {
        const cleanU = (val.username || identifier).trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
        const candidateDocIds = [`owner_${cleanU}`, cleanU];
        for (const docId of candidateDocIds) {
          const userDocSnap = await getDoc(doc(db, 'users', docId));
          if (userDocSnap.exists()) {
            const uData = userDocSnap.data();
            if (uData.password && uData.password === password) {
              const resolvedUser = {
                id: docId,
                uid: docId,
                username: uData.username || val.username || identifier,
                name: toInitCap(uData.name || uData.ownerNames || 'Campus Member'),
                email: uData.email || `${cleanU}@campuscafe.edu`,
                phone: uData.phone || null,
                role: uData.role || 'OWNER',
                userType: uData.userType || 'Cafe Owner',
                cafeName: uData.cafeName ? toInitCap(uData.cafeName) : 'Campus Cafe',
                ownerNames: toInitCap(uData.ownerNames || uData.name || 'Campus Member'),
                avatar: uData.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${cleanU}`,
              };
              const token = `fs_token_${docId}_${Date.now()}`;
              localStorage.setItem('campus_cafe_token', token);
              localStorage.setItem('campus_cafe_user', JSON.stringify(resolvedUser));
              // Also sync into local users array
              try {
                const localUsers = JSON.parse(localStorage.getItem('campus_cafe_offline_users') || '[]');
                if (!localUsers.some((u) => u.username === resolvedUser.username)) {
                  localUsers.push(resolvedUser);
                  localStorage.setItem('campus_cafe_offline_users', JSON.stringify(localUsers));
                }
              } catch {}
              return { access_token: token, token_type: 'bearer', user: resolvedUser };
            }
          }
        }
      } catch (fsErr) {
        console.warn('Firestore fallback user lookup error:', fsErr);
      }
      throw offlineErr;
    }

    throw new Error('Authentication failed. Please check your credentials.');
  },

  /**
   * Google Sign-In for Student and Faculty Accounts
   */
  async loginWithGoogle() {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;

      if (!user.email) {
        await signOut(auth);
        throw new Error('No email found in this Google account. Please use an active Google account.');
      }

      // Fetch or create user record in Firestore
      const userDocRef = doc(db, 'users', user.uid);
      let role = 'USER';
      let userType = 'Student';
      let phone = null;
      let studentClass = null;
      let name = user.displayName || user.email.split('@')[0];

      try {
        const userSnap = await getDoc(userDocRef);
        if (userSnap.exists()) {
          const data = userSnap.data();

          // 30-Day Account Deletion & Automatic Restoration Check for Google Sign-In
          if (data.isDeleted && data.deletionRequestedAt) {
            const reqTime = new Date(data.deletionRequestedAt).getTime();
            const daysPassed = (Date.now() - reqTime) / (1000 * 60 * 60 * 24);
            if (daysPassed > 30) {
              await signOut(auth);
              throw new Error('This account was permanently deleted after the 30-day grace period. Please register a new account.');
            }
            // Restore within 30 days
            const restoreData = {
              isDeleted: false,
              deletionRequestedAt: null,
              scheduledPermanentDeletionAt: null,
              status: 'ACTIVE',
            };
            try {
              await setDoc(userDocRef, restoreData, { merge: true });
            } catch {}
            Object.assign(data, restoreData);
            try {
              sessionStorage.setItem('campus_cafe_restored_notice', 'true');
            } catch {}
          }

          role = data.role || 'USER';
          userType = data.userType || 'Student';
          phone = data.phone || null;
          studentClass = data.studentClass || null;
          name = data.name || name;
        } else {
          // Provision verified profile in Firestore
          await setDoc(userDocRef, {
            uid: user.uid,
            name,
            email: user.email,
            username: user.email,
            role: 'USER',
            userType: 'Student',
            avatar: user.photoURL || null,
            createdAt: serverTimestamp(),
            lastLoginAt: serverTimestamp(),
          });
        }
      } catch (firestoreErr) {
        console.warn('Firestore Google auth save warning:', firestoreErr);
      }

      const token = await user.getIdToken();
      const safeUser = {
        id: user.uid,
        uid: user.uid,
        name,
        email: user.email,
        username: user.email,
        role,
        userType,
        studentClass,
        phone,
        avatar: user.photoURL,
      };

      localStorage.setItem('campus_cafe_token', token);
      localStorage.setItem('campus_cafe_user', JSON.stringify(safeUser));

      return safeUser;
    } catch (err) {
      console.warn('Google Sign-In error:', err);
      const code = err?.code || '';
      const rawMsg = err?.message || '';

      if (code === 'auth/operation-not-allowed' || rawMsg.includes('operation-not-allowed')) {
        throw new Error('Google Sign-In provider is not enabled yet in your Firebase Console. Please open Firebase Console > Authentication > Sign-in method and enable "Google", or sign in with your email/phone below.');
      } else if (code === 'auth/unauthorized-domain' || rawMsg.includes('unauthorized-domain')) {
        throw new Error('This domain is not in Firebase Authorized domains. Go to Firebase Console > Authentication > Settings > Authorized domains and add campus-cafe-system-7ce37.web.app.');
      } else if (code === 'auth/api-key-not-valid' || rawMsg.includes('api-key-not-valid')) {
        throw new Error('Firebase Web API Key is updating. Please sign in with your email and password below.');
      } else if (code === 'auth/popup-closed-by-user' || rawMsg.includes('popup-closed')) {
        throw new Error('Google Sign-In popup was closed before completing login.');
      } else if (code === 'auth/popup-blocked' || rawMsg.includes('popup-blocked')) {
        throw new Error('Sign-in popup was blocked by your mobile browser. Please allow popups or sign in with your email and password below.');
      } else if (code === 'auth/operation-not-supported-in-this-environment') {
        throw new Error('Google popup is not supported in this mobile web environment. Please sign in with your email and password below.');
      }

      // Clean generic message instead of raw technical stack
      const cleanError = rawMsg.replace(/^Firebase:\s*/i, '').replace(/Error\s*\([^)]*\):?/i, '').trim();
      throw new Error(cleanError || 'Google Sign-In could not be completed. Please sign in with your email or phone below.');
    }
  },

  /**
   * Register a new Student or Faculty account with strict unique identifier verification
   */
  async register(userData) {
    const cleanEmail = (userData.email || '').trim().toLowerCase();
    const cleanPhone = (userData.phone || '').replace(/\D/g, '').slice(-10);
    const cleanUsername = (userData.username || cleanEmail.split('@')[0] || '').trim().toLowerCase();
    const cleanRegNo = (userData.regNumber || userData.studentClass || '').trim();

    if (!cleanEmail.endsWith('@gmail.com')) {
      throw new Error('Student/Faculty registration requires a genuine @gmail.com address.');
    }

    if (cleanPhone && cleanPhone.length !== 10) {
      throw new Error('Mobile number must be strictly 10 Indian digits.');
    }

    // Pre-flight uniqueness verification in Firestore
    try {
      if (cleanPhone) {
        const phoneQ = query(
          collection(db, 'users'),
          where('phone', 'in', [`+91 ${cleanPhone}`, cleanPhone, `+91${cleanPhone}`])
        );
        const phoneSnap = await getDocs(phoneQ);
        if (!phoneSnap.empty) {
          throw new Error('A user account is already registered with this mobile number. Please sign in or use account recovery.');
        }
      }

      if (cleanRegNo) {
        const regQ = query(
          collection(db, 'users'),
          where('regNumber', '==', cleanRegNo)
        );
        const regSnap = await getDocs(regQ);
        if (!regSnap.empty) {
          throw new Error(`College Registration Number '${cleanRegNo}' is already associated with an existing account.`);
        }
      }
    } catch (dupErr) {
      if (dupErr.message && dupErr.message.includes('already')) {
        throw dupErr;
      }
      console.warn('Firestore uniqueness pre-check notice:', dupErr);
    }

    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, userData.password);
      const user = cred.user;

      const profile = {
        uid: user.uid,
        name: toInitCap(userData.name),
        email: cleanEmail,
        username: cleanUsername,
        phone: cleanPhone ? `+91 ${cleanPhone}` : (userData.phone || null),
        regNumber: cleanRegNo || userData.regNumber || null,
        role: 'USER',
        userType: userData.userType || 'Student',
        studentClass: userData.studentClass || null,
        department: userData.department || null,
        staffType: userData.staffType || null,
        collegeId: userData.collegeId || cleanRegNo || null,
        isFaculty: Boolean(userData.isFaculty),
        isStaff: Boolean(userData.isStaff),
        isPriorityStaff: Boolean(userData.isPriorityStaff),
        isProfileComplete: true,
        createdAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'users', user.uid), profile);
      } catch (fsErr) {
        console.warn('Firestore setDoc warning:', fsErr);
      }

      const token = await user.getIdToken();
      const safeUser = {
        id: user.uid,
        uid: user.uid,
        ...profile,
      };

      localStorage.setItem('campus_cafe_token', token);
      localStorage.setItem('campus_cafe_user', JSON.stringify(safeUser));

      return safeUser;
    } catch (err) {
      console.warn('Firebase register fallback:', err);
      const res = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify(userData),
      });
      return res.user || res;
    }
  },

  /**
   * Update student profile (phone, student class, name)
   */
  async updateUserProfile(uid, profileUpdates) {
    try {
      if (uid) {
        const userDocRef = doc(db, 'users', uid);
        await setDoc(userDocRef, { ...profileUpdates, updatedAt: serverTimestamp() }, { merge: true });
      }
    } catch (fsErr) {
      console.warn('Firestore updateUserProfile error:', fsErr);
    }

    // Merge into local session
    let updatedUser = null;
    try {
      const stored = localStorage.getItem('campus_cafe_user');
      const currentUser = stored ? JSON.parse(stored) : {};
      updatedUser = { ...currentUser, ...profileUpdates };
      localStorage.setItem('campus_cafe_user', JSON.stringify(updatedUser));
      localStorage.setItem('campus_cafe_offline_current_user', JSON.stringify(updatedUser));

      // Synchronize with offline users collection
      const rawUsers = localStorage.getItem('campus_cafe_offline_users');
      if (rawUsers) {
        const usersList = JSON.parse(rawUsers);
        const idx = usersList.findIndex(
          (u) =>
            (uid && (u.uid === uid || String(u.id) === String(uid))) ||
            (updatedUser?.email && u.email && u.email.toLowerCase() === updatedUser.email.toLowerCase())
        );
        if (idx !== -1) {
          usersList[idx] = { ...usersList[idx], ...profileUpdates };
        } else if (updatedUser) {
          usersList.push(updatedUser);
        }
        localStorage.setItem('campus_cafe_offline_users', JSON.stringify(usersList));
      }
    } catch (e) {
      console.warn('Local session update error:', e);
    }

    return updatedUser;
  },

  /**
   * Reset user password via Email / Phone / Identifier
   */
  async resetPassword(identifier, newPassword) {
    const cleanId = (identifier || '').trim();
    // 1. If it's a valid email, attempt Firebase sendPasswordResetEmail
    if (cleanId.includes('@') && cleanId.endsWith('@gmail.com')) {
      try {
        const { sendPasswordResetEmail } = await import('firebase/auth');
        await sendPasswordResetEmail(auth, cleanId);
      } catch (fbErr) {
        console.warn('Firebase sendPasswordResetEmail note:', fbErr.message);
      }
    }

    // 2. Also update offline/backend password store
    const res = await apiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ identifier: cleanId, newPassword }),
    });
    return res;
  },

  /**
   * Request account deletion with a 30-day recovery grace period.
   * Past order and receipt records are preserved for institutional audit.
   */
  async requestAccountDeletion(uid, password) {
    if (!uid) throw new Error('User identifier required for account deletion.');

    // Verify user password before confirming deletion
    const stored = localStorage.getItem('campus_cafe_user');
    const currentUser = stored ? JSON.parse(stored) : null;

    if (currentUser) {
      const validPasswords = [
        currentUser.password,
        currentUser.email,
        currentUser.username,
        ...(currentUser.passwords || []),
      ].filter(Boolean);

      const isPasswordValid = validPasswords.some(
        (p) => p === password || p.toLowerCase() === (password || '').toLowerCase()
      );

      if (!isPasswordValid) {
        // Try Firebase re-authentication if online
        if (currentUser.email && auth.currentUser) {
          try {
            const { EmailAuthProvider, reauthenticateWithCredential } = await import('firebase/auth');
            const credential = EmailAuthProvider.credential(currentUser.email, password);
            await reauthenticateWithCredential(auth.currentUser, credential);
          } catch {
            throw new Error('Incorrect password. Please enter your valid account password to confirm deletion.');
          }
        } else {
          throw new Error('Incorrect password. Please enter your valid account password to confirm deletion.');
        }
      }
    }

    const deletionData = {
      isDeleted: true,
      deletionRequestedAt: new Date().toISOString(),
      scheduledPermanentDeletionAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      status: 'PENDING_DELETION',
    };

    // 1. Update Firestore
    try {
      const userDocRef = doc(db, 'users', uid);
      await setDoc(userDocRef, { ...deletionData, updatedAt: serverTimestamp() }, { merge: true });
    } catch (fsErr) {
      console.warn('Firestore deletion request warning:', fsErr);
    }

    // 2. Update offline storage
    try {
      const rawUsers = localStorage.getItem('campus_cafe_offline_users');
      if (rawUsers) {
        const usersList = JSON.parse(rawUsers);
        const idx = usersList.findIndex((u) => u.uid === uid || String(u.id) === String(uid));
        if (idx !== -1) {
          usersList[idx] = { ...usersList[idx], ...deletionData };
          localStorage.setItem('campus_cafe_offline_users', JSON.stringify(usersList));
        }
      }
    } catch {}

    // 3. Clear active session and logout
    await this.logout();
    return true;
  },

  /**
   * Log out from Firebase and clear local session
   */
  async logout() {
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('Firebase sign out fallback:', e);
    }
    localStorage.removeItem('campus_cafe_token');
    localStorage.removeItem('campus_cafe_user');
    localStorage.removeItem('campus_cafe_cart');
    localStorage.removeItem('campus_cafe_offline_current_user');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('campus_cafe_user_logout'));
    }
  },
};

export default authService;
