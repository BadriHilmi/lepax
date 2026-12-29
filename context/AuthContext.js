import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { useDialog } from "./DialogContext";
import { logoutConfirmation } from "../utils/confirmations";
import { doc, onSnapshot } from "firebase/firestore";
import { documentState } from "../utils/loadState";
import { auth, db } from "../firebase/config";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { showDialog } = useDialog();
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
        { includeMetadataChanges: true },
        (snap) => {
          if (auth.currentUser?.uid !== account.uid) return;
          const state = documentState(snap.exists(), snap.metadata.fromCache);
          setProfileError(state === "cached");
          setProfile(state === "ready" ? snap.data() : null);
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
  function requestLogout(unsaved) {
    showDialog(logoutConfirmation(() => signOut(auth), unsaved));
  }
  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        profileError,
        retryProfile,
        requestLogout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
