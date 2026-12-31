import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyCE381qtFvXhts-qkqkWm5sL2AQBIbIupo",
  authDomain: "campus-cafe-system-7ce37.firebaseapp.com",
  projectId: "campus-cafe-system-7ce37",
  storageBucket: "campus-cafe-system-7ce37.firebasestorage.app",
  messagingSenderId: "745071137021",
  appId: "1:745071137021:web:017c83a0ec9b2de3cdee94",
  measurementId: "G-71Z6S4WCBR",
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export default app;

