import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase/config";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let unsubscribe;
    const stop = onAuthStateChanged(auth, (account) => {
      unsubscribe?.();
      setProfile(null);
      setProfileError(false);
      setUser(account);
      setLoading(!!account);
      if (!account) return;

      unsubscribe = onSnapshot(
        doc(db, "users", account.uid),
        (snap) => {
          if (auth.currentUser?.uid !== account.uid) return;
          setProfile(snap.exists() ? snap.data() : null);
          setLoading(false);
        },
        () => {
          if (auth.currentUser?.uid !== account.uid) return;
          setProfileError(true);
          setLoading(false);
        },
      );
    });
    return () => {
      stop();
      unsubscribe?.();
    };
  }, [attempt]);

  const retryProfile = () => setAttempt((n) => n + 1);
  return (
    <AuthContext.Provider
      value={{ user, profile, loading, profileError, retryProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
