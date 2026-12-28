import { createContext, useContext, useState, useMemo, useEffect } from "react";
import useFeedbackQueue from "./useFeedbackQueue";
import AppToast from "../components/ui/AppToast";

const ToastContext = createContext(null);
export function ToastProvider({ children }) {
  const { current, push, dismiss } = useFeedbackQueue();
  const [overlays, setOverlays] = useState(0);
  const api = useMemo(
    () => ({
      showToast(message, type = "info", duration = 3000, action) {
        push({ message, type, duration, action });
      },
      setOverlays,
    }),
    [push],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      {current && overlays === 0 && (
        <AppToast key={current.id} item={current} dismiss={dismiss} />
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used within a ToastProvider");
  return api;
}

// A native Modal covers the app root. Pause the toast queue until it closes.
export function usePauseToasts(visible) {
  const { setOverlays } = useToast();
  useEffect(() => {
    if (!visible) return;
    setOverlays((n) => n + 1);
    return () => setOverlays((n) => n - 1);
  }, [visible, setOverlays]);
}
